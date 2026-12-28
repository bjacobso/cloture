// Single-threaded, process-private Blood engine. Only the engine archive's
// allocator references are redirected here, never libc's or the embedder's.
#define _DEFAULT_SOURCE
#include "forma.h"
#include "forma-engine.h"
#include <errno.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <unistd.h>

enum { EXHAUSTED = 75, FAILED = 76 };
static size_t ceiling, used, page;
#ifdef FORMA_PROFILE_MAPPINGS
static int64_t mapped, released, peak, mappings;
#endif

static size_t rounded(size_t n) {
    if (n > SIZE_MAX - (page - 1)) _exit(EXHAUSTED);
    return (n + page - 1) & ~(page - 1);
}

void *bounded_mmap(void *addr, size_t length, int prot, int flags, int fd, off_t offset) {
    size_t bytes = rounded(length);
    if (bytes > ceiling - used) _exit(EXHAUSTED);
    void *p = mmap(addr, length, prot, flags, fd, offset);
    if (p == MAP_FAILED) _exit(EXHAUSTED);
    used += bytes;
#ifdef FORMA_PROFILE_MAPPINGS
    mapped += bytes;
    mappings++;
    if (used > (size_t)peak) peak = (int64_t)used;
#endif
    return p;
}

int bounded_munmap(void *addr, size_t length) {
    size_t bytes = rounded(length);
    if (bytes > used || munmap(addr, length)) _exit(FAILED);
    used -= bytes;
#ifdef FORMA_PROFILE_MAPPINGS
    released += bytes;
#endif
    return 0;
}

// Charge whole live mappings, including alignment, headers and unused page
// tails. Reallocation must fit both blocks until the copy is complete.
struct block { void *base; size_t length, size; };
int bounded_posix_memalign(void **out, size_t align, size_t n) {
    if (!align || (align & (align - 1))) return EINVAL;
    if (align < 16) align = 16;
    if (align > SIZE_MAX - sizeof(struct block) || n > SIZE_MAX - align - sizeof(struct block))
        _exit(EXHAUSTED);
    size_t length = rounded(n + sizeof(struct block) + align - 1);
    void *base = bounded_mmap(NULL, length, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANON, -1, 0);
    uintptr_t start = (uintptr_t)base + sizeof(struct block);
    struct block *p = (struct block *)((start + align - 1) & ~(align - 1));
    p[-1] = (struct block){base, length, n};
    *out = p;
    return 0;
}

void *bounded_malloc(size_t n) {
    void *p;
    bounded_posix_memalign(&p, 16, n);
    return p;
}

void *bounded_calloc(size_t count, size_t size) {
    if (size && count > SIZE_MAX / size) _exit(EXHAUSTED);
    return bounded_malloc(count * size); // anonymous pages are zero-filled
}

void bounded_free(void *p) {
    if (!p) return;
    struct block b = ((struct block *)p)[-1];
    bounded_munmap(b.base, b.length);
}

void *bounded_realloc(void *p, size_t n) {
    if (!p) return bounded_malloc(n);
    size_t old = ((struct block *)p)[-1].size;
    void *next = bounded_malloc(n);
    memcpy(next, p, old < n ? old : n);
    bounded_free(p);
    return next;
}

static void transfer(void *data, size_t length, int writing) {
    uint8_t *p = data;
    while (length) {
        ssize_t n = writing ? write(STDOUT_FILENO, p, length) : read(STDIN_FILENO, p, length);
        if (n < 0 && errno == EINTR) continue;
        if (n <= 0) _exit(n == 0 ? 0 : FAILED);
        p += n;
        length -= n;
    }
}

uint32_t forma_exchange_v1(uint8_t *input, size_t capacity, const uint8_t *output,
                           size_t output_size, int32_t status) {
    static int load;
    if (status == -2147483647) {
#ifdef FORMA_PROFILE_MAPPINGS
        return 0; // The benchmark streams a fixed batch without a live host.
#else
        int64_t poll[] = {status, 0, 0};
        uint32_t cancelled;
        transfer(poll, sizeof poll, 1);
        transfer(&cancelled, sizeof cancelled, 0);
        return cancelled;
#endif
    }
    if (status == -2147483643) return 0; // Debugging requires an in-process session.
    if (status == -2147483646) { load = 1; return 0; }
    if (status == -2147483645) { load = 2; return 0; }
    size_t bytes = status < 0 ? (size_t)-(int64_t)status : (size_t)status;
    if (bytes > output_size) _exit(FAILED);
    int64_t header[] = {status, (int64_t)used, load};
    load = 0;
    transfer(header, sizeof header, 1);
#ifdef FORMA_PROFILE_MAPPINGS
    // Only the standalone benchmark reads this extended worker protocol.
    int64_t counters[] = {mappings, mapped, released, peak};
    transfer(counters, sizeof counters, 1);
    mapped = released = mappings = 0;
    peak = (int64_t)used;
#endif
    transfer((void *)output, bytes, 1);
    uint32_t length;
    transfer(&length, sizeof length, 0);
    if (length > capacity) _exit(FAILED);
    transfer(input, length, 0);
    return length;
}

int main(int argc, char **argv) {
    if (argc != 2) return FAILED;
    page = (size_t)sysconf(_SC_PAGESIZE);
    ceiling = strtoull(argv[1], NULL, 10);
    uint8_t *buffers = bounded_malloc(2 * FORMA_V1_CAPACITY);
    if (blood_thread_enter()) return FAILED;
    forma_session_v1(buffers, FORMA_V1_CAPACITY, buffers + FORMA_V1_CAPACITY, FORMA_V1_CAPACITY);
    return 0;
}
