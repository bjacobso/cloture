#include "forma.h"
#include "forma-engine.h"
#include "isolated.h"
#include <pthread.h>
#include <stdlib.h>
#include <string.h>

// One Blood frame owns the Script for its whole lifetime. Only the worker
// touches the two mutable slices passed to Blood, through exchange below.
enum phase { STARTING, READY, RUNNING, STOPPING, STOPPED };
struct forma_v1_session {
    isolated *process;
    pthread_t worker;
    pthread_mutex_t lock;
    pthread_cond_t changed;
    enum phase phase;
    int cancelled;
    const uint8_t *request;
    size_t length;
    int32_t status;
    size_t paused_size;
    uint8_t reply[FORMA_V1_CAPACITY];
};

static _Thread_local forma_v1_session *current;

// Called synchronously by Blood at startup and after every request.
__attribute__((visibility("hidden")))
uint32_t forma_exchange_v1(uint8_t *input, size_t capacity, const uint8_t *output,
                           size_t output_size, int32_t status) {
    forma_v1_session *s = current;
    if (status == -2147483647) {
        pthread_mutex_lock(&s->lock);
        int cancelled = s->cancelled;
        pthread_mutex_unlock(&s->lock);
        return (uint32_t)cancelled;
    }
    if (status == -2147483646 || status == -2147483645) return 0;
    size_t bytes = status == -2147483643 ? output_size :
        (status < 0 ? (size_t)-(int64_t)status : (size_t)status);
    if (!s || bytes > output_size || bytes > sizeof s->reply) return 0;
    pthread_mutex_lock(&s->lock);
    // Closing at a breakpoint resumes the interpreter with a failed
    // reply. Do not wait for another request as that failure unwinds.
    if (s->phase == STOPPING) {
        pthread_mutex_unlock(&s->lock);
        return 0;
    }
    s->paused_size = status == -2147483643 ? bytes : 0;
    memcpy(s->reply, output, bytes);
    s->status = status;
    s->phase = READY;
    pthread_cond_signal(&s->changed);
    while (s->phase == READY) pthread_cond_wait(&s->changed, &s->lock);
    size_t length = s->phase == RUNNING && s->length <= capacity ? s->length : 0;
    if (length) memcpy(input, s->request, length);
    s->request = NULL;
    pthread_mutex_unlock(&s->lock);
    return (uint32_t)length;
}

static void *run(void *context) {
    forma_v1_session *s = context;
    uint8_t *buffers = calloc(2, FORMA_V1_CAPACITY);
    if (buffers && blood_thread_enter() == 0) {
        current = s;
        forma_session_v1(buffers, FORMA_V1_CAPACITY,
                         buffers + FORMA_V1_CAPACITY, FORMA_V1_CAPACITY);
        current = NULL;
        blood_thread_leave();
    }
    free(buffers);
    // Also wake the caller if the Blood runtime refused the call or trapped.
    pthread_mutex_lock(&s->lock);
    s->phase = STOPPED;
    pthread_cond_signal(&s->changed);
    pthread_mutex_unlock(&s->lock);
    return NULL;
}

forma_v1_session *forma_v1_open(void) {
    forma_v1_session *s = calloc(1, sizeof *s);
    if (!s) return NULL;
    if (pthread_mutex_init(&s->lock, NULL)) goto release;
    if (pthread_cond_init(&s->changed, NULL)) goto mutex;
    pthread_attr_t attr;
    if (pthread_attr_init(&attr)) goto cond;
    // macOS worker stacks default to 512 KiB, smaller than the CLI stack.
    int error = pthread_attr_setstacksize(&attr, 8u * 1024 * 1024);
    if (!error) error = pthread_create(&s->worker, &attr, run, s);
    pthread_attr_destroy(&attr);
    if (error) goto cond;
    pthread_mutex_lock(&s->lock);
    while (s->phase == STARTING) pthread_cond_wait(&s->changed, &s->lock);
    int ready = s->phase == READY;
    pthread_mutex_unlock(&s->lock);
    if (ready) return s;
    pthread_join(s->worker, NULL);
cond:
    pthread_cond_destroy(&s->changed);
mutex:
    pthread_mutex_destroy(&s->lock);
release:
    free(s);
    return NULL;
}

forma_v1_session *forma_v1_open_isolated(const char *path, size_t ceiling) {
    forma_v1_session *s = calloc(1, sizeof *s);
    if (!s) return NULL;
    s->process = isolated_open(path, ceiling);
    if (s->process) return s;
    free(s);
    return NULL;
}

size_t forma_v1_heap_bytes(const forma_v1_session *s) {
    return s && s->process ? isolated_bytes(s->process) : 0;
}

int forma_v1_cancel(forma_v1_session *s) {
    if (!s) return 0;
    if (s->process) return isolated_cancel(s->process);
    pthread_mutex_lock(&s->lock);
    int running = s->phase == RUNNING;
    if (running) s->cancelled = 1;
    pthread_mutex_unlock(&s->lock);
    return running;
}

int32_t forma_v1_request(forma_v1_session *s, const uint8_t *input, size_t length,
                         const uint8_t **reply, size_t *reply_length) {
    if (!reply || !reply_length) return FORMA_V1_INVALID;
    *reply = NULL;
    *reply_length = 0;
    if (!s || !input || !length) return FORMA_V1_INVALID;
    if (length > FORMA_V1_CAPACITY) return FORMA_V1_TOO_LARGE;
    if (s->process) {
        int code = isolated_request(s->process, input, length, s->reply, reply_length);
        if (code == FORMA_V1_OK || code == FORMA_V1_DIAGNOSTIC) *reply = s->reply;
        return code;
    }
    int32_t result = FORMA_V1_STOPPED;
    pthread_mutex_lock(&s->lock);
    if (s->phase == READY) {
        s->request = input;
        s->length = length;
        s->cancelled = 0;
        s->phase = RUNNING;
        pthread_cond_signal(&s->changed);
        while (s->phase == RUNNING) pthread_cond_wait(&s->changed, &s->lock);
        if (s->phase == READY) {
            if (s->paused_size) {
                *reply = s->reply;
                *reply_length = s->paused_size;
                result = FORMA_V1_PAUSED;
            } else if (s->status == -1) {
                result = FORMA_V1_TOO_LARGE;
            } else {
                *reply = s->reply;
                *reply_length = (size_t)abs(s->status);
                result = s->status < 0 ? FORMA_V1_DIAGNOSTIC : FORMA_V1_OK;
            }
        }
    }
    pthread_mutex_unlock(&s->lock);
    return result;
}

void forma_v1_close(forma_v1_session **handle) {
    if (!handle || !*handle) return;
    forma_v1_session *s = *handle;
    *handle = NULL;
    if (s->process) {
        isolated_close(s->process);
        free(s);
        return;
    }
    pthread_mutex_lock(&s->lock);
    if (s->phase == READY) {
        s->phase = STOPPING;
        pthread_cond_signal(&s->changed);
    }
    pthread_mutex_unlock(&s->lock);
    pthread_join(s->worker, NULL);
    pthread_cond_destroy(&s->changed);
    pthread_mutex_destroy(&s->lock);
    free(s);
}
