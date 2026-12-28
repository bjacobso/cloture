#include "forma.h"

typedef struct isolated isolated;
#pragma GCC visibility push(hidden)
isolated *isolated_open(const char *path, size_t ceiling);
void isolated_close(isolated *s);
size_t isolated_bytes(const isolated *s);
int isolated_cancel(isolated *s);
int isolated_request(isolated *s, const uint8_t *input, size_t length,
                     uint8_t *output, size_t *size);
#pragma GCC visibility pop
