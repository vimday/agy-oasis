/*
 * agy-oasis-hook.c (v1.0.0 — Hook Envelope v2, Zero-Heap, Depth-Safe C11)
 *
 * Ultra-fast (<0.3ms) fail-open Antigravity lifecycle hook probe supporting all
 * 6 official hook events:
 *   SessionStart, PreInvocation, PreToolUse, PostToolUse, PostInvocation, Stop
 *
 * Design guarantees:
 *   - Zero heap allocations (no malloc/calloc/realloc/free).
 *   - Single-pass structural depth-safe JSON extraction: inspects ONLY depth==1
 *     root keys and depth==2 toolCall.{name,id}. Nested tool outputs containing
 *     `"error": ...` or spoofed keys NEVER trigger false alerts.
 *   - Non-blocking transport ladder:
 *       (a) Unix: AF_UNIX SOCK_STREAM (O_NONBLOCK, newline-delimited JSON) ->
 *           $AGY_OASIS_HOME/hooks.sock (native Node `node:net` compatibility),
 *           falling back to AF_UNIX SOCK_DGRAM (MSG_DONTWAIT) on EPROTOTYPE.
 *       (b) Loopback UDP fallback: $AGY_OASIS_UDP_PORT or tiny 1-line
 *           $AGY_OASIS_HOME/udp.port (1024..65535) -> 127.0.0.1:<port>
 *       (c) Windows: non-blocking Named Pipe \\.\pipe\agy-oasis-hooks
 *       (d) Pure-CLI / daemon-closed fallback: lock-free O_APPEND | O_NOFOLLOW
 *           atomic line write (<=4096B) to $AGY_OASIS_HOME/spool.jsonl (0600)
 *   - Always emits strict camelCase protojson "{}\n" to stdout, zero stderr,
 *     and exits 0 (fail-open).
 */

#include "hook-common.h"

#define OASIS_HOOK_VERSION "2.40.1"

static char g_input[MAX_STDIN_BYTES + 1];
static char g_payload[MAX_PAYLOAD_BYTES + 2];

static HookEvent g_event;

/* -------------------------------------------------------------------------- */
/* Platform Primitives (Zero-Heap)                                            */
/* -------------------------------------------------------------------------- */

static int64_t now_epoch_ms(void) {
#ifdef _WIN32
    FILETIME ft;
    GetSystemTimeAsFileTime(&ft);
    uint64_t ticks = ((uint64_t)ft.dwHighDateTime << 32) | (uint64_t)ft.dwLowDateTime;
    const uint64_t epoch_diff = 116444736000000000ULL;
    if (ticks < epoch_diff) return 0;
    return (int64_t)((ticks - epoch_diff) / 10000ULL);
#else
    struct timespec ts;
    if (clock_gettime(CLOCK_REALTIME, &ts) == 0) {
        return (int64_t)ts.tv_sec * 1000LL + (int64_t)(ts.tv_nsec / 1000000L);
    }
    return (int64_t)time(NULL) * 1000LL;
#endif
}

#ifndef _WIN32
int64_t hook_now_monotonic_ms(void) {
    struct timespec ts;
    if (clock_gettime(CLOCK_MONOTONIC, &ts) == 0) {
        return (int64_t)ts.tv_sec * 1000LL + (int64_t)(ts.tv_nsec / 1000000L);
    }
    return now_epoch_ms();
}

void hook_set_fd_nonblock(int fd) {
    int flags = fcntl(fd, F_GETFL, 0);
    (void)fcntl(fd, F_SETFL, flags >= 0 ? (flags | O_NONBLOCK) : O_NONBLOCK);
}

bool hook_wait_pollout_ms(int fd, int64_t deadline_ms) {
    for (int r = 0; r < 16; r++) {
        int64_t rem = deadline_ms - hook_now_monotonic_ms();
        if (rem <= 0) return false;
        struct pollfd pfd = {fd, POLLOUT, 0};
        int rc = poll(&pfd, 1, (int)(rem > 5 ? 5 : rem));
        if (rc < 0 && errno == EINTR) continue;
        if (rc == 0) continue;
        return rc > 0 && !(pfd.revents & (POLLERR | POLLHUP | POLLNVAL)) && (pfd.revents & POLLOUT);
    }
    return false;
}
#endif

static void write_stdout_literal(const char *s, size_t len) {
#ifdef _WIN32
    DWORD written = 0;
    HANDLE h = GetStdHandle(STD_OUTPUT_HANDLE);
    if (h != INVALID_HANDLE_VALUE && h != NULL) {
        (void)WriteFile(h, s, (DWORD)len, &written, NULL);
    } else {
        (void)fwrite(s, 1, len, stdout);
        (void)fflush(stdout);
    }
#else
    size_t off = 0;
    for (int retries = 0; off < len; ) {
        ssize_t n = write(STDOUT_FILENO, s + off, len - off);
        if (n < 0) {
            if (errno == EINTR && ++retries <= 8) continue;
            break;
        }
        if (n == 0) break;
        off += (size_t)n;
    }
#endif
}

static size_t read_all_stdin(char *buf, size_t cap) {
    size_t total = 0;
#ifdef _WIN32
    HANDLE h = GetStdHandle(STD_INPUT_HANDLE);
    if (h == INVALID_HANDLE_VALUE || h == NULL) return 0;
    DWORD ftype = GetFileType(h);
    if (ftype == FILE_TYPE_CHAR) return 0;
    ULONGLONG deadline = GetTickCount64() + 1500;
    while (total < cap) {
        if (ftype == FILE_TYPE_PIPE) {
            DWORD avail = 0;
            if (!PeekNamedPipe(h, NULL, 0, NULL, &avail, NULL)) break;
            if (avail == 0) {
                if (GetTickCount64() >= deadline) break;
                Sleep(5);
                continue;
            }
        }
        DWORD chunk = 0;
        DWORD want = (DWORD)((cap - total) > 65536 ? 65536 : (cap - total));
        if (!ReadFile(h, buf + total, want, &chunk, NULL) || chunk == 0) break;
        total += (size_t)chunk;
    }
#else
    /* Hard 1500ms wall-clock budget guarantees a leaked/open stdin FD can never hang a hook. */
    int64_t deadline_ms = hook_now_monotonic_ms() + 1500;
    while (total < cap) {
        int64_t rem_ms = deadline_ms - hook_now_monotonic_ms();
        if (rem_ms <= 0) break;
        struct pollfd pfd = {STDIN_FILENO, POLLIN, 0};
        int pr = poll(&pfd, 1, (int)(rem_ms > 250 ? 250 : rem_ms));
        if (pr < 0) { if (errno == EINTR) continue; break; }
        if (pr == 0) continue;
        if ((pfd.revents & POLLNVAL) != 0 || (pfd.revents & (POLLIN | POLLHUP | POLLERR)) == 0) break;
        ssize_t n = read(STDIN_FILENO, buf + total, cap - total);
        if (n < 0) {
            if (errno == EINTR || errno == EAGAIN || errno == EWOULDBLOCK) continue;
            break;
        }
        if (n == 0) break;
        total += (size_t)n;
    }
#endif
    buf[total] = '\0';
    return total;
}

int main(int argc, char **argv) {
#ifndef _WIN32
    (void)signal(SIGPIPE, SIG_IGN);
#endif

    if (argc >= 2 && strcmp(argv[1], "--probe") == 0) {
        static const char probe_out[] = "{\"ok\":true,\"version\":\"" OASIS_HOOK_VERSION "\"}\n";
        write_stdout_literal(probe_out, sizeof(probe_out) - 1);
        return 0;
    }

    size_t read_bytes = read_all_stdin(g_input, MAX_STDIN_BYTES);
    if (read_bytes > 0) {
        hook_parse_payload(g_input, &g_event);
        if (g_event.hook_event_name[0] != '\0') {
            int64_t ts_ms = now_epoch_ms();
            size_t payload_len = hook_serialize_envelope(&g_event, ts_ms, g_payload, sizeof(g_payload));
            if (payload_len > 0) {
                hook_deliver_payload(g_payload, payload_len);
            }
        }
    }

    static const char ok_out[] = "{}\n";
    write_stdout_literal(ok_out, sizeof(ok_out) - 1);
    return 0;
}
