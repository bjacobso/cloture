#ifndef FORMA_V1_H
#define FORMA_V1_H
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define FORMA_V1_CAPACITY 1048576u
typedef struct forma_v1_session forma_v1_session;
enum {
    FORMA_V1_OK = 0,
    FORMA_V1_DIAGNOSTIC = 1,
    FORMA_V1_INVALID = 2,
    FORMA_V1_STOPPED = 3,
    FORMA_V1_TOO_LARGE = 4,
    FORMA_V1_EXHAUSTED = 5,
    FORMA_V1_HISTORY_FULL = 6,
    FORMA_V1_PAUSED = 7
};

/* Returns NULL on startup failure. Use separate sessions concurrently;
 * callers must serialize requests and disposal on each individual handle. */
forma_v1_session *forma_v1_open(void);
/* Absolute path to the trusted forma-worker-v1 executable and a private
 * engine heap ceiling. On exhaustion the host restores committed loads. */
forma_v1_session *forma_v1_open_isolated(const char *worker_path, size_t physical_memory_bytes);
size_t forma_v1_heap_bytes(const forma_v1_session *session);

/* May race a request, never close. Returns 1 when the active request
 * was signalled. Completion can win before the next checkpoint. */
int forma_v1_cancel(forma_v1_session *session);

/* UTF-8 forma-session/v1 JSON in; printed load result, JSON data tokens,
 * or diagnostic out. Slices are length-delimited, without a trailing NUL.
 * The session owns *reply until the next request or close. A debug
 * request may return PAUSED with frame tokens; send ["s","n"] to
 * resume the same worker, or close it. In-process sessions only. */
int32_t forma_v1_request(forma_v1_session *session, const uint8_t *input,
                         size_t length, const uint8_t **reply, size_t *reply_length);

/* Joins the worker, releases all session storage and clears the handle.
 * Passing NULL or an already cleared handle is safe. */
void forma_v1_close(forma_v1_session **session);

#ifdef __cplusplus
}
#endif
#endif
