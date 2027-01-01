#ifndef OASIS_HOOK_COMMON_H
#define OASIS_HOOK_COMMON_H

#if defined(__APPLE__)
#  ifndef _DARWIN_C_SOURCE
#    define _DARWIN_C_SOURCE 1
#  endif
#elif defined(_WIN32)
#  ifndef _CRT_SECURE_NO_WARNINGS
#    define _CRT_SECURE_NO_WARNINGS 1
#  endif
#else
#  ifndef _POSIX_C_SOURCE
#    define _POSIX_C_SOURCE 200809L
#  endif
#  ifndef _DEFAULT_SOURCE
#    define _DEFAULT_SOURCE 1
#  endif
#endif

#include <inttypes.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#ifdef _WIN32
#  ifndef WIN32_LEAN_AND_MEAN
#    define WIN32_LEAN_AND_MEAN
#  endif
#  include <windows.h>
#  include <fcntl.h>
#  include <io.h>
#  define OASIS_PIPE_PREFIX "\\\\.\\pipe\\agy-oasis-hooks-"
#  define OASIS_PIPE_PATH "\\\\.\\pipe\\agy-oasis-hooks"
#else
#  include <arpa/inet.h>
#  include <errno.h>
#  include <fcntl.h>
#  include <netinet/in.h>
#  include <poll.h>
#  include <signal.h>
#  include <sys/socket.h>
#  include <sys/stat.h>
#  include <sys/time.h>
#  include <sys/un.h>
#  include <time.h>
#  include <unistd.h>
#  ifndef MSG_DONTWAIT
#    define MSG_DONTWAIT 0
#  endif
#endif

#define OASIS_ENVELOPE_VERSION 2
/* 256 KiB static BSS buffer: zero binary bloat, demand-paged only for read bytes. */
#define MAX_STDIN_BYTES 262144
/* Strictly <= 4095 (+ '\n' <= 4096 = PIPE_BUF) for atomic lock-free O_APPEND. */
#define MAX_PAYLOAD_BYTES 4094

typedef struct {
    char hook_event_name[64];
    char conversation_id[128];
    char transcript_path[640];
    char artifact_dir_path[640];
    char model_name[128];
    char cwd[640];
    char tool_name[128];
    char tool_id[128];
    char error_msg[256];
    char termination_reason[128];
    int64_t step_idx;
    int64_t invocation_num;
    int64_t execution_num;
    bool has_step_idx;
    bool has_invocation_num;
    bool has_execution_num;
    bool has_error;
    bool has_fully_idle;
    bool fully_idle;
    bool has_continuation_active;
    bool continuation_active;
} HookEvent;

#ifndef _WIN32
int64_t hook_now_monotonic_ms(void);
void hook_set_fd_nonblock(int fd);
bool hook_wait_pollout_ms(int fd, int64_t deadline_ms);
#endif

void hook_parse_payload(const char *input, HookEvent *ev);
size_t hook_serialize_envelope(const HookEvent *ev, int64_t ts_ms, char *out, size_t max_bytes);
void hook_deliver_payload(char *payload, size_t json_len);

#endif /* OASIS_HOOK_COMMON_H */
