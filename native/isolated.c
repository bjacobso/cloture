#define _GNU_SOURCE
#include "isolated.h"
#include <errno.h>
#include <spawn.h>
#include <stdatomic.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/wait.h>
#include <unistd.h>

struct message {
    struct message *next;
    uint32_t length;
    uint8_t data[];
};

struct isolated {
    char *path;
    size_t ceiling, used, history;
    struct message *first, *last;
    pid_t pid;
    int fd;
    atomic_int active; // 0 idle/recovering, 1 running, 2 cancellation requested
};

static int transfer(int fd, void *data, size_t size, int writing) {
    uint8_t *p = data;
    while (size) {
        ssize_t n = writing ? send(fd, p, size, MSG_NOSIGNAL) : recv(fd, p, size, 0);
        if (n < 0 && errno == EINTR) continue;
        if (n <= 0) return 0;
        p += n;
        size -= n;
    }
    return 1;
}

static int stop(isolated *s) {
    if (!s->pid) return 0;
    shutdown(s->fd, SHUT_RDWR);
    close(s->fd);
    int status;
    pid_t pid;
    do { pid = waitpid(s->pid, &status, 0); } while (pid < 0 && errno == EINTR);
    s->pid = 0;
    s->used = 0;
    return pid > 0 && WIFEXITED(status) && WEXITSTATUS(status) == 75;
}

// Private, local-machine protocol: signed result length, live mapped bytes,
// and a flag set by the Blood decoder for loads. No C-side JSON parsing.
static int exchange(isolated *s, const uint8_t *input, uint32_t length,
                    uint8_t *output, size_t *size, int *load) {
    int64_t h[3];
    if (length && (!transfer(s->fd, &length, sizeof length, 1) ||
                   !transfer(s->fd, (void *)input, length, 1))) return FORMA_V1_STOPPED;
    for (;;) {
        if (!transfer(s->fd, h, sizeof h, 0)) return FORMA_V1_STOPPED;
        if (h[0] != -2147483647) break;
        uint32_t cancelled = atomic_load(&s->active) == 2;
        if (!transfer(s->fd, &cancelled, sizeof cancelled, 1)) return FORMA_V1_STOPPED;
    }
    if (h[0] < -(int64_t)FORMA_V1_CAPACITY ||
        h[0] > FORMA_V1_CAPACITY || h[1] < 0 || (size_t)h[1] > s->ceiling)
        return FORMA_V1_STOPPED;
    size_t bytes = (size_t)llabs(h[0]);
    if (bytes && (!output || !transfer(s->fd, output, bytes, 0))) return FORMA_V1_STOPPED;
    s->used = (size_t)h[1];
    *load = (int)h[2];
    if (h[0] == -1) return FORMA_V1_TOO_LARGE;
    *size = bytes;
    return h[0] < 0 ? FORMA_V1_DIAGNOSTIC : FORMA_V1_OK;
}

static int start(isolated *s, uint8_t *output) {
    int pair[2];
#ifdef __APPLE__
    if (socketpair(AF_UNIX, SOCK_STREAM, 0, pair)) return 0;
#else
    if (socketpair(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0, pair)) return 0;
#endif
    char limit[32];
    snprintf(limit, sizeof limit, "%zu", s->ceiling);
    char *args[] = {s->path, limit, NULL}, *env[] = {NULL};
    posix_spawn_file_actions_t actions;
    posix_spawnattr_t attr;
    if (posix_spawn_file_actions_init(&actions)) goto failed;
    if (posix_spawnattr_init(&attr)) goto destroy;
    pid_t pid;
    int error =
#ifdef __APPLE__
        posix_spawnattr_setflags(&attr, POSIX_SPAWN_CLOEXEC_DEFAULT) ||
#endif
        posix_spawn_file_actions_adddup2(&actions, pair[1], STDIN_FILENO) ||
        posix_spawn_file_actions_adddup2(&actions, pair[1], STDOUT_FILENO) ||
#ifdef __linux__
        posix_spawn_file_actions_addclosefrom_np(&actions, 3) ||
#endif
        posix_spawn(&pid, s->path, &actions, &attr, args, env);
    posix_spawnattr_destroy(&attr);
    posix_spawn_file_actions_destroy(&actions);
    if (error) goto failed;
    close(pair[1]);
    s->pid = pid;
    s->fd = pair[0];
    size_t size;
    int load;
    if (exchange(s, NULL, 0, NULL, &size, &load) != FORMA_V1_OK) goto stopped;
    for (struct message *m = s->first; m; m = m->next) {
        if (exchange(s, m->data, m->length, output, &size, &load) != FORMA_V1_OK || !load)
            goto stopped;
    }
    return 1;
stopped:
    stop(s);
    return 0;
destroy:
    posix_spawn_file_actions_destroy(&actions);
failed:
    close(pair[0]);
    close(pair[1]);
    return 0;
}

isolated *isolated_open(const char *path, size_t ceiling) {
    if (!path || path[0] != '/' || !ceiling || ceiling > INT64_MAX) return NULL;
    isolated *s = calloc(1, sizeof *s);
    if (!s) return NULL;
    atomic_init(&s->active, 0);
    s->path = strdup(path);
    s->ceiling = ceiling;
    if (s->path && start(s, NULL)) return s;
    isolated_close(s);
    return NULL;
}

size_t isolated_bytes(const isolated *s) { return s->used; }

static void clear_history(isolated *s) {
    while (s->first) {
        struct message *m = s->first;
        s->first = m->next;
        free(m);
    }
    s->last = NULL;
    s->history = 0;
}

void isolated_close(isolated *s) {
    stop(s);
    clear_history(s);
    free(s->path);
    free(s);
}

int isolated_cancel(isolated *s) {
    int running = 1;
    return atomic_compare_exchange_strong(&s->active, &running, 2) || running == 2;
}

int isolated_request(isolated *s, const uint8_t *input, size_t length,
                     uint8_t *output, size_t *size) {
    if (!s->pid) return FORMA_V1_STOPPED;
    int load;
    atomic_store(&s->active, 1);
    int code = exchange(s, input, (uint32_t)length, output, size, &load);
    atomic_store(&s->active, 0);
    if (code == FORMA_V1_STOPPED) {
        if (!stop(s) || !start(s, output)) return FORMA_V1_STOPPED;
        return FORMA_V1_EXHAUSTED;
    }
    if (code != FORMA_V1_OK || !load) return code;
    size_t cost = sizeof(struct message) + length;
    size_t retained = load == 2 ? 0 : s->history;
    struct message *m = cost <= s->ceiling - retained ? malloc(cost) : NULL;
    if (!m) {
        // The worker committed, but the host cannot retain the recovery
        // record. Restore the last acknowledged state before returning.
        *size = 0;
        stop(s);
        return start(s, output) ? FORMA_V1_HISTORY_FULL : FORMA_V1_STOPPED;
    }
    m->length = (uint32_t)length;
    m->next = NULL;
    memcpy(m->data, input, length);
    if (load == 2) clear_history(s);
    if (s->last) s->last->next = m;
    else s->first = m;
    s->last = m;
    s->history += cost;
    return code;
}
