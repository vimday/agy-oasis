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

#define OASIS_HOOK_VERSION "2.28.0"
#define OASIS_ENVELOPE_VERSION 2

/* 256 KiB static BSS buffer: zero binary bloat, demand-paged only for read bytes. */
#define MAX_STDIN_BYTES 262144
/* Strictly <= 4095 (+ '\n' <= 4096 = PIPE_BUF) for atomic lock-free O_APPEND. */
#define MAX_PAYLOAD_BYTES 4094

static char g_input[MAX_STDIN_BYTES + 1];
static char g_payload[MAX_PAYLOAD_BYTES + 2];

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
static int64_t now_monotonic_ms(void) {
    struct timespec ts;
    if (clock_gettime(CLOCK_MONOTONIC, &ts) == 0) {
        return (int64_t)ts.tv_sec * 1000LL + (int64_t)(ts.tv_nsec / 1000000L);
    }
    return now_epoch_ms();
}

static void set_fd_nonblock(int fd) {
    int flags = fcntl(fd, F_GETFL, 0);
    (void)fcntl(fd, F_SETFL, flags >= 0 ? (flags | O_NONBLOCK) : O_NONBLOCK);
}

static bool wait_pollout_ms(int fd, int64_t deadline_ms) {
    for (int r = 0; r < 8; r++) {
        int64_t rem = deadline_ms - now_monotonic_ms();
        if (rem <= 0) return false;
        struct pollfd pfd = {fd, POLLOUT, 0};
        int rc = poll(&pfd, 1, (int)(rem > 5 ? 5 : rem));
        if (rc < 0 && errno == EINTR) continue;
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
    while (total < cap) {
        DWORD chunk = 0;
        DWORD want = (DWORD)((cap - total) > 65536 ? 65536 : (cap - total));
        if (!ReadFile(h, buf + total, want, &chunk, NULL) || chunk == 0) break;
        total += (size_t)chunk;
    }
#else
    /* Hard 1500ms wall-clock budget guarantees a leaked/open stdin FD can never hang a hook. */
    int64_t deadline_ms = now_monotonic_ms() + 1500;
    while (total < cap) {
        int64_t rem_ms = deadline_ms - now_monotonic_ms();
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

/* -------------------------------------------------------------------------- */
/* Iterative Depth-Safe JSON Scanner & Extractor                              */
/* -------------------------------------------------------------------------- */

static const char *skip_ws(const char *p) {
    while (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n') {
        p++;
    }
    return p;
}

static bool is_json_delim(char c) {
    return c == '\0' || c == ' ' || c == '\t' || c == '\r' || c == '\n'
        || c == ',' || c == '}' || c == ']';
}

static const char *skip_json_string(const char *p) {
    if (*p != '"') return p;
    p++;
    while (*p) {
        if (*p == '\\') {
            p++;
            if (*p == '\0') return p;
            p++;
            continue;
        }
        if (*p == '"') {
            return p + 1;
        }
        p++;
    }
    return p;
}

/* Iterative O(N) JSON value skipper (zero recursion -> zero stack overflow). */
static const char *skip_json_value(const char *p) {
    p = skip_ws(p);
    if (*p == '\0') return p;
    if (*p == '"') return skip_json_string(p);
    if (*p == '{' || *p == '[') {
        int depth = 0;
        while (*p) {
            char c = *p;
            if (c == '"') {
                p = skip_json_string(p);
                continue;
            }
            if (c == '{' || c == '[') {
                depth++;
            } else if (c == '}' || c == ']') {
                depth--;
                p++;
                if (depth <= 0) return p;
                continue;
            }
            p++;
        }
        return p;
    }
    while (*p && !is_json_delim(*p)) {
        p++;
    }
    return p;
}

static int hex_val(char c) {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return 10 + (c - 'a');
    if (c >= 'A' && c <= 'F') return 10 + (c - 'A');
    return -1;
}

/* Decodes a JSON string literal at `val` into `out` (NUL-terminated). */
static bool decode_json_string(const char *val, char *out, size_t out_sz) {
    if (!val || *val != '"' || out_sz < 2) return false;
    const char *p = val + 1;
    size_t i = 0;

    while (*p && *p != '"' && i + 1 < out_sz) {
        if (*p == '\\') {
            p++;
            if (*p == '\0') break;
            char esc = *p++;
            switch (esc) {
                case '"':  out[i++] = '"';  break;
                case '\\': out[i++] = '\\'; break;
                case '/':  out[i++] = '/';  break;
                case 'n':  out[i++] = ' ';  break;
                case 'r':  out[i++] = ' ';  break;
                case 't':  out[i++] = ' ';  break;
                case 'b':  break;
                case 'f':  break;
                case 'u': {
                    int h0 = p[0] ? hex_val(p[0]) : -1;
                    int h1 = (h0 >= 0 && p[1]) ? hex_val(p[1]) : -1;
                    int h2 = (h1 >= 0 && p[2]) ? hex_val(p[2]) : -1;
                    int h3 = (h2 >= 0 && p[3]) ? hex_val(p[3]) : -1;
                    if (h3 >= 0) {
                        uint32_t cp = (uint32_t)((h0 << 12) | (h1 << 8) | (h2 << 4) | h3);
                        p += 4;
                        if (cp >= 0x20 && cp <= 0x7E) {
                            out[i++] = (char)cp;
                        } else if (cp == 0x09 || cp == 0x0A || cp == 0x0D) {
                            out[i++] = ' ';
                        } else if (cp >= 0x80 && cp <= 0x7FF) {
                            if (i + 2 >= out_sz) goto done_decode;
                            out[i++] = (char)(0xC0 | (cp >> 6));
                            out[i++] = (char)(0x80 | (cp & 0x3F));
                        } else if (cp >= 0xD800 && cp <= 0xDBFF && p[0] == '\\' && p[1] == 'u') {
                            /* UTF-16 surrogate pair -> single 4-byte UTF-8 scalar (e.g. emoji). */
                            int l0 = p[2] ? hex_val(p[2]) : -1;
                            int l1 = (l0 >= 0 && p[3]) ? hex_val(p[3]) : -1;
                            int l2 = (l1 >= 0 && p[4]) ? hex_val(p[4]) : -1;
                            int l3 = (l2 >= 0 && p[5]) ? hex_val(p[5]) : -1;
                            if (l3 >= 0) {
                                uint32_t lo = (uint32_t)((l0 << 12) | (l1 << 8) | (l2 << 4) | l3);
                                if (lo >= 0xDC00 && lo <= 0xDFFF) {
                                    p += 6;
                                    if (i + 4 >= out_sz) goto done_decode;
                                    uint32_t full = 0x10000u + ((cp - 0xD800u) << 10) + (lo - 0xDC00u);
                                    out[i++] = (char)(0xF0 | (full >> 18));
                                    out[i++] = (char)(0x80 | ((full >> 12) & 0x3F));
                                    out[i++] = (char)(0x80 | ((full >> 6) & 0x3F));
                                    out[i++] = (char)(0x80 | (full & 0x3F));
                                }
                            }
                        } else if (cp >= 0x800 && !(cp >= 0xD800 && cp <= 0xDFFF)) {
                            if (i + 3 >= out_sz) goto done_decode;
                            out[i++] = (char)(0xE0 | (cp >> 12));
                            out[i++] = (char)(0x80 | ((cp >> 6) & 0x3F));
                            out[i++] = (char)(0x80 | (cp & 0x3F));
                        }
                    }
                    break;
                }
                default:
                    if ((unsigned char)esc >= 0x20) {
                        out[i++] = esc;
                    }
                    break;
            }
            continue;
        }
        unsigned char c = (unsigned char)*p++;
        if (c >= 0x20) {
            out[i++] = (char)c;
        } else if (c == '\t' || c == '\n' || c == '\r') {
            out[i++] = ' ';
        }
    }
done_decode:
    if (i > 0 && ((unsigned char)out[i - 1] & 0x80u) != 0) {
        size_t s = i - 1;
        while (s > 0 && ((unsigned char)out[s] & 0xC0u) == 0x80u) s--;
        unsigned char b = (unsigned char)out[s];
        size_t need = (b & 0xE0u) == 0xC0u ? 2 : (b & 0xF0u) == 0xE0u ? 3 : (b & 0xF8u) == 0xF0u ? 4 : 0;
        if (need == 0 || (i - s) < need) i = s;
    }
    out[i] = '\0';
    return i > 0;
}

static bool parse_json_int64(const char *val, int64_t *out) {
    if (!val || !out) return false;
    const char *p = val;
    bool neg = (*p == '-');
    if (neg) p++;
    if (*p < '0' || *p > '9') return false;
    uint64_t limit = neg ? ((uint64_t)INT64_MAX + 1ULL) : (uint64_t)INT64_MAX, acc = 0;
    while (*p >= '0' && *p <= '9') {
        uint64_t d = (uint64_t)(*p++ - '0');
        if (acc > (limit - d) / 10ULL) return false;
        acc = acc * 10ULL + d;
    }
    if (*p == '.') { p++; while (*p >= '0' && *p <= '9') p++; }
    if (!is_json_delim(*p)) return false;
    *out = neg ? (acc == (uint64_t)INT64_MAX + 1ULL ? INT64_MIN : -(int64_t)acc) : (int64_t)acc;
    return true;
}

static bool parse_json_bool(const char *val, bool *out) {
    if (!val || !out) return false;
    if (strncmp(val, "true", 4) == 0 && is_json_delim(val[4])) {
        *out = true;
        return true;
    }
    if (strncmp(val, "false", 5) == 0 && is_json_delim(val[5])) {
        *out = false;
        return true;
    }
    return false;
}

static bool key_equals(const char *k, size_t k_len, const char *lit) {
    size_t lit_len = strlen(lit);
    return k_len == lit_len && memcmp(k, lit, lit_len) == 0;
}

/* Extracts depth==2 fields ONLY from top-level `toolCall` object: `name` and `id`. */
static void parse_tool_call_object(const char *obj, HookEvent *ev) {
    const char *p = skip_ws(obj);
    if (*p != '{') return;
    p++;

    while (*p) {
        p = skip_ws(p);
        if (*p == '}' || *p == '\0') break;
        if (*p != '"') break;

        const char *k_start = p + 1;
        const char *after_k = skip_json_string(p);
        if (after_k <= k_start || after_k[-1] != '"') break;
        size_t k_len = (size_t)((after_k - 1) - k_start);

        p = skip_ws(after_k);
        if (*p != ':') break;
        p = skip_ws(p + 1);

        if (key_equals(k_start, k_len, "name")) {
            (void)decode_json_string(p, ev->tool_name, sizeof(ev->tool_name));
        } else if (key_equals(k_start, k_len, "id")) {
            (void)decode_json_string(p, ev->tool_id, sizeof(ev->tool_id));
        }

        p = skip_json_value(p);
        p = skip_ws(p);
        if (*p == ',') {
            p++;
            continue;
        }
        break;
    }
}

/* Extracts top-level `error` value (ignoring null, false, "", and empty {}). */
static void parse_top_level_error(const char *val, HookEvent *ev) {
    if (!val || *val == '\0') return;
    if (strncmp(val, "null", 4) == 0 && is_json_delim(val[4])) return;
    if (strncmp(val, "false", 5) == 0 && is_json_delim(val[5])) return;

    if (*val == '"') {
        if (decode_json_string(val, ev->error_msg, sizeof(ev->error_msg))) {
            /* Ignore whitespace-only error strings. */
            const char *s = skip_ws(ev->error_msg);
            if (*s != '\0') {
                ev->has_error = true;
            } else {
                ev->error_msg[0] = '\0';
            }
        }
        return;
    }

    if (strncmp(val, "true", 4) == 0 && is_json_delim(val[4])) {
        ev->has_error = true;
        memcpy(ev->error_msg, "true", 5);
        return;
    }

    if (*val == '{') {
        const char *p = skip_ws(val + 1);
        if (*p == '}' || *p == '\0') {
            /* Empty `{}` error object is treated as no error. */
            return;
        }
        ev->has_error = true;
        /* Best-effort extract direct `message` or `code` from error object. */
        while (*p) {
            p = skip_ws(p);
            if (*p == '}' || *p == '\0') break;
            if (*p != '"') break;
            const char *k_start = p + 1;
            const char *after_k = skip_json_string(p);
            if (after_k <= k_start || after_k[-1] != '"') break;
            size_t k_len = (size_t)((after_k - 1) - k_start);

            p = skip_ws(after_k);
            if (*p != ':') break;
            p = skip_ws(p + 1);

            if (key_equals(k_start, k_len, "message") && ev->error_msg[0] == '\0') {
                (void)decode_json_string(p, ev->error_msg, sizeof(ev->error_msg));
            } else if (key_equals(k_start, k_len, "error") && ev->error_msg[0] == '\0') {
                (void)decode_json_string(p, ev->error_msg, sizeof(ev->error_msg));
            }

            p = skip_json_value(p);
            p = skip_ws(p);
            if (*p == ',') {
                p++;
                continue;
            }
            break;
        }
        if (ev->error_msg[0] == '\0') {
            memcpy(ev->error_msg, "error", 6);
        }
        return;
    }

    /* Non-empty array or non-zero number */
    if (*val == '[') {
        const char *p = skip_ws(val + 1);
        if (*p != ']' && *p != '\0') {
            ev->has_error = true;
            memcpy(ev->error_msg, "error", 6);
        }
        return;
    }

    int64_t num = 0;
    if (parse_json_int64(val, &num)) {
        if (num != 0) {
            ev->has_error = true;
            (void)snprintf(ev->error_msg, sizeof(ev->error_msg), "%" PRId64, num);
        }
        return;
    }
}

/* Single-pass depth==1 JSON object extractor. */
static void parse_hook_payload(const char *input, HookEvent *ev) {
    memset(ev, 0, sizeof(*ev));
    const char *p = input;

    /* Skip optional UTF-8 BOM */
    if ((unsigned char)p[0] == 0xEF && (unsigned char)p[1] == 0xBB && (unsigned char)p[2] == 0xBF) {
        p += 3;
    }
    p = skip_ws(p);
    if (*p != '{') return;
    p++;

    while (*p) {
        p = skip_ws(p);
        if (*p == '}' || *p == '\0') break;
        if (*p != '"') break;

        const char *k_start = p + 1;
        const char *after_k = skip_json_string(p);
        if (after_k <= k_start || after_k[-1] != '"') break;
        size_t k_len = (size_t)((after_k - 1) - k_start);

        p = skip_ws(after_k);
        if (*p != ':') break;
        p = skip_ws(p + 1);

        if (key_equals(k_start, k_len, "hookEventName") || key_equals(k_start, k_len, "hook_event_name")) {
            (void)decode_json_string(p, ev->hook_event_name, sizeof(ev->hook_event_name));
        } else if (key_equals(k_start, k_len, "conversationId") || key_equals(k_start, k_len, "conversation_id")) {
            (void)decode_json_string(p, ev->conversation_id, sizeof(ev->conversation_id));
        } else if (key_equals(k_start, k_len, "transcriptPath")) {
            (void)decode_json_string(p, ev->transcript_path, sizeof(ev->transcript_path));
        } else if (key_equals(k_start, k_len, "artifactDirectoryPath")) {
            (void)decode_json_string(p, ev->artifact_dir_path, sizeof(ev->artifact_dir_path));
        } else if (key_equals(k_start, k_len, "modelName")) {
            (void)decode_json_string(p, ev->model_name, sizeof(ev->model_name));
        } else if (key_equals(k_start, k_len, "cwd")) {
            (void)decode_json_string(p, ev->cwd, sizeof(ev->cwd));
        } else if (key_equals(k_start, k_len, "toolCall")) {
            if (*p == '{') {
                parse_tool_call_object(p, ev);
            }
        } else if ((key_equals(k_start, k_len, "toolName") || key_equals(k_start, k_len, "tool_name"))
                   && ev->tool_name[0] == '\0') {
            (void)decode_json_string(p, ev->tool_name, sizeof(ev->tool_name));
        } else if ((key_equals(k_start, k_len, "toolCallId") || key_equals(k_start, k_len, "tool_call_id"))
                   && ev->tool_id[0] == '\0') {
            (void)decode_json_string(p, ev->tool_id, sizeof(ev->tool_id));
        } else if (key_equals(k_start, k_len, "stepIdx")) {
            ev->has_step_idx = parse_json_int64(p, &ev->step_idx) && ev->step_idx >= 0;
        } else if (key_equals(k_start, k_len, "invocationNum")) {
            ev->has_invocation_num = parse_json_int64(p, &ev->invocation_num) && ev->invocation_num >= 0;
        } else if (key_equals(k_start, k_len, "executionNum")) {
            ev->has_execution_num = parse_json_int64(p, &ev->execution_num) && ev->execution_num >= 0;
        } else if (key_equals(k_start, k_len, "error")) {
            parse_top_level_error(p, ev);
        } else if (key_equals(k_start, k_len, "terminationReason") || key_equals(k_start, k_len, "termination_reason")) {
            (void)decode_json_string(p, ev->termination_reason, sizeof(ev->termination_reason));
        } else if (key_equals(k_start, k_len, "fullyIdle") || key_equals(k_start, k_len, "fully_idle")) {
            ev->has_fully_idle = parse_json_bool(p, &ev->fully_idle);
        } else if (key_equals(k_start, k_len, "continuationActive") || key_equals(k_start, k_len, "continuation_active")) {
            ev->has_continuation_active = parse_json_bool(p, &ev->continuation_active);
        }

        /* Strictly skip entire value (objects/arrays skipped without inspecting keys). */
        p = skip_json_value(p);
        p = skip_ws(p);
        if (*p == ',') {
            p++;
            continue;
        }
        break;
    }
}

/* -------------------------------------------------------------------------- */
/* Bounds-Checked RFC 8259 JSON Serializer (Zero-Heap)                        */
/* -------------------------------------------------------------------------- */

typedef struct {
    char *buf;
    size_t cap;
    size_t len;
    bool overflow;
} JsonBuf;

static void jb_append_raw(JsonBuf *jb, const char *s, size_t n) {
    if (jb->overflow || n > jb->cap - jb->len) {
        jb->overflow = true;
        return;
    }
    memcpy(jb->buf + jb->len, s, n);
    jb->len += n;
}

static void jb_append_lit(JsonBuf *jb, const char *lit) {
    jb_append_raw(jb, lit, strlen(lit));
}

static void jb_append_escaped_str(JsonBuf *jb, const char *s) {
    static const char hex[] = "0123456789abcdef";
    jb_append_raw(jb, "\"", 1);
    while (*s && !jb->overflow) {
        unsigned char c = (unsigned char)*s++;
        if (c == '"') {
            jb_append_raw(jb, "\\\"", 2);
        } else if (c == '\\') {
            jb_append_raw(jb, "\\\\", 2);
        } else if (c == '\n') {
            jb_append_raw(jb, "\\n", 2);
        } else if (c == '\r') {
            jb_append_raw(jb, "\\r", 2);
        } else if (c == '\t') {
            jb_append_raw(jb, "\\t", 2);
        } else if (c < 0x20) {
            char esc[6] = {'\\', 'u', '0', '0', hex[(c >> 4) & 0x0F], hex[c & 0x0F]};
            jb_append_raw(jb, esc, 6);
        } else {
            char ch = (char)c;
            jb_append_raw(jb, &ch, 1);
        }
    }
    jb_append_raw(jb, "\"", 1);
}

static void jb_append_opt_str_field(JsonBuf *jb, const char *key, const char *val) {
    if (!val || val[0] == '\0') return;
    size_t mark = jb->len;
    jb_append_lit(jb, ",\"");
    jb_append_lit(jb, key);
    jb_append_lit(jb, "\":");
    jb_append_escaped_str(jb, val);
    if (jb->overflow) {
        jb->len = mark;
        jb->overflow = false;
    }
}

static void jb_append_opt_int_field(JsonBuf *jb, const char *key, int64_t val) {
    char num[32];
    int n = snprintf(num, sizeof(num), "%" PRId64, val);
    if (n <= 0 || (size_t)n >= sizeof(num)) return;
    size_t mark = jb->len;
    jb_append_lit(jb, ",\"");
    jb_append_lit(jb, key);
    jb_append_lit(jb, "\":");
    jb_append_raw(jb, num, (size_t)n);
    if (jb->overflow) {
        jb->len = mark;
        jb->overflow = false;
    }
}

static void jb_append_opt_bool_field(JsonBuf *jb, const char *key, bool val) {
    size_t mark = jb->len;
    jb_append_lit(jb, ",\"");
    jb_append_lit(jb, key);
    jb_append_lit(jb, "\":");
    jb_append_lit(jb, val ? "true" : "false");
    if (jb->overflow) {
        jb->len = mark;
        jb->overflow = false;
    }
}

static size_t serialize_envelope(const HookEvent *ev, int64_t ts_ms, char *out, size_t max_bytes) {
    /* Reserve 2 bytes for closing `}` and NUL (caller may append `\n`). */
    if (max_bytes < 64) return 0;
    JsonBuf jb = {out, max_bytes - 2, 0, false};

    char hdr[96];
    int hn = snprintf(hdr, sizeof(hdr), "{\"v\":%d,\"tsMs\":%" PRId64 ",\"hookEventName\":",
                      OASIS_ENVELOPE_VERSION, ts_ms);
    if (hn <= 0 || (size_t)hn >= sizeof(hdr)) return 0;

    jb_append_raw(&jb, hdr, (size_t)hn);
    jb_append_escaped_str(&jb, ev->hook_event_name);
    if (jb.overflow) return 0;

    jb_append_opt_str_field(&jb, "conversationId", ev->conversation_id);
    if (ev->has_error) {
        jb_append_opt_str_field(&jb, "error", ev->error_msg[0] ? ev->error_msg : "error");
    }
    jb_append_opt_str_field(&jb, "terminationReason", ev->termination_reason);
    if (ev->has_fully_idle) {
        jb_append_opt_bool_field(&jb, "fullyIdle", ev->fully_idle);
    }
    if (ev->has_continuation_active) {
        jb_append_opt_bool_field(&jb, "continuationActive", ev->continuation_active);
    }
    jb_append_opt_str_field(&jb, "modelName", ev->model_name);
    jb_append_opt_str_field(&jb, "transcriptPath", ev->transcript_path);
    jb_append_opt_str_field(&jb, "artifactDirectoryPath", ev->artifact_dir_path);
    jb_append_opt_str_field(&jb, "cwd", ev->cwd);

    if (ev->tool_name[0] != '\0' || ev->tool_id[0] != '\0') {
        size_t mark = jb.len;
        bool need_comma = false;
        jb_append_lit(&jb, ",\"toolCall\":{");
        if (ev->tool_name[0] != '\0') {
            jb_append_lit(&jb, "\"name\":");
            jb_append_escaped_str(&jb, ev->tool_name);
            need_comma = true;
        }
        if (ev->tool_id[0] != '\0') {
            if (need_comma) jb_append_raw(&jb, ",", 1);
            jb_append_lit(&jb, "\"id\":");
            jb_append_escaped_str(&jb, ev->tool_id);
        }
        jb_append_raw(&jb, "}", 1);
        if (jb.overflow) {
            jb.len = mark;
            jb.overflow = false;
        }
    }

    if (ev->has_step_idx) {
        jb_append_opt_int_field(&jb, "stepIdx", ev->step_idx);
    }
    if (ev->has_invocation_num) {
        jb_append_opt_int_field(&jb, "invocationNum", ev->invocation_num);
    }
    if (ev->has_execution_num) {
        jb_append_opt_int_field(&jb, "executionNum", ev->execution_num);
    }

    const char *src_product = NULL;
    const char *cli_env = getenv("AGY_CLI_SESSION");
    if ((cli_env && strcmp(cli_env, "1") == 0)
        || strstr(ev->transcript_path, "antigravity-cli") != NULL
        || strstr(ev->artifact_dir_path, "antigravity-cli") != NULL) {
        src_product = "cli";
    } else if (strstr(ev->transcript_path, "antigravity-ide") != NULL
               || strstr(ev->artifact_dir_path, "antigravity-ide") != NULL) {
        src_product = "ide";
    } else if (strstr(ev->transcript_path, "antigravity-acp") == NULL
               && strstr(ev->artifact_dir_path, "antigravity-acp") == NULL
               && (strstr(ev->transcript_path, "antigravity") != NULL
                   || strstr(ev->artifact_dir_path, "antigravity") != NULL)) {
        src_product = "app";
    }
    if (src_product != NULL) {
        jb_append_opt_str_field(&jb, "source", src_product);
    }

    jb.buf[jb.len++] = '}';
    jb.buf[jb.len] = '\0';
    return jb.len;
}

/* -------------------------------------------------------------------------- */
/* Fast Non-Blocking Transport Ladder + Lock-Free Spool Fallback              */
/* -------------------------------------------------------------------------- */

static bool resolve_oasis_home(char *out, size_t out_sz) {
    const char *env_home = getenv("AGY_OASIS_HOME");
    if (env_home && env_home[0] != '\0') {
        size_t n = strlen(env_home);
        while (n > 1 && (env_home[n - 1] == '/' || env_home[n - 1] == '\\')) {
            n--;
        }
        if (n + 1 > out_sz) return false;
        memcpy(out, env_home, n);
        out[n] = '\0';
        return true;
    }

#ifdef _WIN32
    const char *user_home = getenv("USERPROFILE");
    if (!user_home || user_home[0] == '\0') return false;
    int len = snprintf(out, out_sz, "%s\\.gemini\\oasis", user_home);
#else
    const char *user_home = getenv("HOME");
    if (!user_home || user_home[0] == '\0') return false;
    int len = snprintf(out, out_sz, "%s/.gemini/oasis", user_home);
#endif
    return len > 0 && (size_t)len < out_sz;
}

#ifdef _WIN32

static void mkdir_p_win(const char *path) {
    char tmp[1024];
    size_t len = strlen(path);
    if (len == 0 || len >= sizeof(tmp)) return;
    memcpy(tmp, path, len + 1);
    for (size_t i = 1; i < len; i++) {
        if (tmp[i] == '\\' || tmp[i] == '/') {
            if (i == 2 && tmp[1] == ':') continue;
            char saved = tmp[i];
            tmp[i] = '\0';
            (void)CreateDirectoryA(tmp, NULL);
            tmp[i] = saved;
        }
    }
    (void)CreateDirectoryA(tmp, NULL);
}

static bool send_windows_pipe(const char *line, size_t line_len) {
    HANDLE h = CreateFileA(
        OASIS_PIPE_PATH,
        GENERIC_WRITE,
        0,
        NULL,
        OPEN_EXISTING,
        0,
        NULL
    );
    if (h == INVALID_HANDLE_VALUE) return false;

    DWORD mode = PIPE_NOWAIT;
    (void)SetNamedPipeHandleState(h, &mode, NULL, NULL);

    DWORD written = 0;
    BOOL ok = WriteFile(h, line, (DWORD)line_len, &written, NULL);
    CloseHandle(h);
    return ok && written == (DWORD)line_len;
}

static void append_spool_win(const char *oasis_home, const char *line, size_t line_len) {
    char spool_path[1088];
    int n = snprintf(spool_path, sizeof(spool_path), "%s\\spool.jsonl", oasis_home);
    if (n <= 0 || (size_t)n >= sizeof(spool_path)) return;

    HANDLE h = CreateFileA(
        spool_path,
        FILE_APPEND_DATA,
        FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
        NULL,
        OPEN_ALWAYS,
        FILE_ATTRIBUTE_NORMAL,
        NULL
    );
    if (h == INVALID_HANDLE_VALUE) {
        mkdir_p_win(oasis_home);
        h = CreateFileA(
            spool_path,
            FILE_APPEND_DATA,
            FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
            NULL,
            OPEN_ALWAYS,
            FILE_ATTRIBUTE_NORMAL,
            NULL
        );
    }
    if (h != INVALID_HANDLE_VALUE) {
        DWORD written = 0;
        (void)WriteFile(h, line, (DWORD)line_len, &written, NULL);
        CloseHandle(h);
    }
}

static void deliver_payload(char *payload, size_t json_len) {
    payload[json_len] = '\n';
    size_t line_len = json_len + 1;

    if (send_windows_pipe(payload, line_len)) {
        return;
    }

    char oasis_home[1024];
    if (resolve_oasis_home(oasis_home, sizeof(oasis_home))) {
        append_spool_win(oasis_home, payload, line_len);
    }
}

#else /* POSIX */

static void mkdir_p_posix(const char *path) {
    char tmp[1024];
    size_t len = strlen(path);
    if (len == 0 || len >= sizeof(tmp)) return;
    memcpy(tmp, path, len + 1);
    for (size_t i = 1; i < len; i++) {
        if (tmp[i] == '/') {
            tmp[i] = '\0';
            (void)mkdir(tmp, 0700);
            tmp[i] = '/';
        }
    }
    (void)mkdir(tmp, 0700);
}

static bool init_unix_sockaddr(const char *oasis_home, struct sockaddr_un *addr) {
    char sock_path[1088];
    int n = snprintf(sock_path, sizeof(sock_path), "%s/hooks.sock", oasis_home);
    if (n <= 0 || (size_t)n >= sizeof(sock_path)) return false;

    memset(addr, 0, sizeof(*addr));
    addr->sun_family = AF_UNIX;

    if ((size_t)n < sizeof(addr->sun_path)) {
        memcpy(addr->sun_path, sock_path, (size_t)n + 1);
    } else {
        /* Fallback for deeply nested paths exceeding sockaddr_un.sun_path (104B on macOS).
         * Only absolute AGY_OASIS_HOME paths qualify, so the chdir is safe: every other
         * filesystem lookup in this short-lived process (udp.port, spool.jsonl) is absolute. */
        if (oasis_home[0] != '/' || chdir(oasis_home) != 0) {
            return false;
        }
        memcpy(addr->sun_path, "hooks.sock", 11);
    }

#if defined(__APPLE__)
    addr->sun_len = (unsigned char)sizeof(*addr);
#endif
    return true;
}

/* Primary Unix fast path: non-blocking AF_UNIX SOCK_STREAM (Node `node:net`). */
static bool send_unix_stream(
    const char *oasis_home, char *payload, size_t json_len, bool *out_was_eprototype
) {
    *out_was_eprototype = false;
    struct sockaddr_un addr;
    if (!init_unix_sockaddr(oasis_home, &addr)) return false;

    int fd = socket(AF_UNIX, SOCK_STREAM, 0);
    if (fd < 0) return false;
    set_fd_nonblock(fd);
#ifdef SO_NOSIGPIPE
    { int one = 1; (void)setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &one, (socklen_t)sizeof(one)); }
#endif
    { struct timeval tv = {0, 15000}; (void)setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &tv, (socklen_t)sizeof(tv)); }

    /* Strict 15ms wall-clock budget across connect + send guarantees zero spin/hang. */
    int64_t deadline_ms = now_monotonic_ms() + 15;
    if (connect(fd, (const struct sockaddr *)&addr, (socklen_t)sizeof(addr)) < 0) {
        int err = errno;
        if (err == EPROTOTYPE) { *out_was_eprototype = true; close(fd); return false; }
        if ((err != EINPROGRESS && err != EAGAIN && err != EINTR) || !wait_pollout_ms(fd, deadline_ms)) {
            close(fd);
            return false;
        }
        int so_err = 0;
        socklen_t so_len = (socklen_t)sizeof(so_err);
        if (getsockopt(fd, SOL_SOCKET, SO_ERROR, &so_err, &so_len) != 0 || so_err != 0) {
            if (so_err == EPROTOTYPE) *out_was_eprototype = true;
            close(fd);
            return false;
        }
    }

    payload[json_len] = '\n';
    size_t line_len = json_len + 1, total_sent = 0;
    int retries = 0;
    bool ok = true;
    while (total_sent < line_len) {
        ssize_t n = send(fd, payload + total_sent, line_len - total_sent, MSG_DONTWAIT);
        if (n < 0) {
            int err = errno;
            if (++retries > 8 || now_monotonic_ms() >= deadline_ms) { ok = false; break; }
            if (err == EINTR) continue;
            if ((err == EAGAIN || err == EWOULDBLOCK) && wait_pollout_ms(fd, deadline_ms)) continue;
            ok = false;
            break;
        }
        if (n == 0) { ok = false; break; }
        total_sent += (size_t)n;
    }

    payload[json_len] = '\0';
    close(fd);
    return ok && total_sent == line_len;
}

/* Fallback Unix dgram path when hooks.sock is a SOCK_DGRAM listener (EPROTOTYPE). */
static bool send_unix_dgram(const char *oasis_home, const char *json, size_t json_len) {
    struct sockaddr_un addr;
    if (!init_unix_sockaddr(oasis_home, &addr)) return false;

    int fd = socket(AF_UNIX, SOCK_DGRAM, 0);
    if (fd < 0) return false;
    set_fd_nonblock(fd);
    ssize_t sent = -1;
    for (int r = 0; r < 4 && (sent = sendto(fd, json, json_len, MSG_DONTWAIT, (const struct sockaddr *)&addr, (socklen_t)sizeof(addr))) < 0 && errno == EINTR; r++) {}
    close(fd);
    return sent == (ssize_t)json_len;
}

static bool parse_port_str(const char *s, long min_port, long max_port, uint16_t *out_port) {
    if (!s) return false;
    while (*s == ' ' || *s == '\t' || *s == '\r' || *s == '\n') s++;
    if (*s < '0' || *s > '9') return false;
    long val = 0;
    while (*s >= '0' && *s <= '9') {
        val = val * 10 + (*s - '0');
        if (val > max_port) return false;
        s++;
    }
    while (*s == ' ' || *s == '\t' || *s == '\r' || *s == '\n') s++;
    if (*s != '\0' || val < min_port) return false;
    *out_port = (uint16_t)val;
    return true;
}

static bool resolve_udp_port(const char *oasis_home, bool has_home, uint16_t *out_port) {
    const char *port_env = getenv("AGY_OASIS_UDP_PORT");
    if (port_env && port_env[0] != '\0') {
        return parse_port_str(port_env, 1, 65535, out_port);
    }

    if (!has_home) return false;
    char port_path[1088];
    int n = snprintf(port_path, sizeof(port_path), "%s/udp.port", oasis_home);
    if (n <= 0 || (size_t)n >= sizeof(port_path)) return false;

    int flags = O_RDONLY;
#ifdef O_NONBLOCK
    flags |= O_NONBLOCK;
#endif
#ifdef O_NOFOLLOW
    flags |= O_NOFOLLOW;
#endif
#ifdef O_CLOEXEC
    flags |= O_CLOEXEC;
#endif
    int fd = -1;
    for (int r = 0; r < 4 && (fd = open(port_path, flags)) < 0 && errno == EINTR; r++) {}
    if (fd < 0) return false;

    char buf[64];
    ssize_t rd = -1;
    for (int r = 0; r < 4 && (rd = read(fd, buf, sizeof(buf) - 1)) < 0 && errno == EINTR; r++) {}
    close(fd);
    if (rd <= 0) return false;
    buf[rd] = '\0';

    /* Optional second token is daemon PID (`<port> <pid>`); skip stale UDP port if PID is dead. */
    char *p = buf;
    while (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n') p++;
    char *sp = p;
    while (*sp >= '0' && *sp <= '9') sp++;
    if (*sp == ' ' || *sp == '\t') {
        *sp++ = '\0';
        while (*sp == ' ' || *sp == '\t') sp++;
        long pid = 0;
        if (*sp >= '0' && *sp <= '9') {
            while (*sp >= '0' && *sp <= '9') {
                pid = pid * 10 + (*sp - '0');
                if (pid > 2147483647L) { pid = 0; break; }
                sp++;
            }
            if (pid > 1 && kill((pid_t)pid, 0) != 0 && errno == ESRCH) {
                return false;
            }
        }
    }

    return parse_port_str(p, 1024, 65535, out_port);
}

static bool send_loopback_udp(const char *oasis_home, bool has_home, const char *json, size_t json_len) {
    uint16_t port = 0;
    if (!resolve_udp_port(oasis_home, has_home, &port)) return false;

    int fd = socket(AF_INET, SOCK_DGRAM, 0);
    if (fd < 0) return false;
    set_fd_nonblock(fd);

    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_port = htons(port);
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);

    ssize_t sent = -1;
    for (int r = 0; r < 4 && (sent = sendto(fd, json, json_len, MSG_DONTWAIT, (const struct sockaddr *)&addr, (socklen_t)sizeof(addr))) < 0 && errno == EINTR; r++) {}
    close(fd);
    return sent == (ssize_t)json_len;
}

static void append_spool_posix(const char *oasis_home, char *payload, size_t json_len) {
    char spool_path[1088];
    int n = snprintf(spool_path, sizeof(spool_path), "%s/spool.jsonl", oasis_home);
    if (n <= 0 || (size_t)n >= sizeof(spool_path)) return;

    int flags = O_WRONLY | O_CREAT | O_APPEND;
#ifdef O_NOFOLLOW
    flags |= O_NOFOLLOW;
#endif
#ifdef O_CLOEXEC
    flags |= O_CLOEXEC;
#endif

    int fd = -1;
    for (int r = 0; r < 4 && (fd = open(spool_path, flags, 0600)) < 0 && errno == EINTR; r++) {}
    if (fd < 0 && errno == ENOENT) { mkdir_p_posix(oasis_home); for (int r = 0; r < 4 && (fd = open(spool_path, flags, 0600)) < 0 && errno == EINTR; r++) {} }
    if (fd < 0) return;
    (void)fchmod(fd, 0600);
    payload[json_len] = '\n';
    for (size_t line_len = json_len + 1, off = 0, r = 0; off < line_len && r < 8; r++) {
        ssize_t wr = write(fd, payload + off, line_len - off);
        if (wr < 0) { if (errno == EINTR) continue; break; }
        if (wr == 0) break;
        off += (size_t)wr;
    }
    close(fd);
}

static void deliver_payload(char *payload, size_t json_len) {
    char oasis_home[1024];
    bool has_home = resolve_oasis_home(oasis_home, sizeof(oasis_home));

    /* (a1) Primary fast path: non-blocking AF_UNIX SOCK_STREAM -> hooks.sock */
    if (has_home) {
        bool was_eprototype = false;
        if (send_unix_stream(oasis_home, payload, json_len, &was_eprototype)) {
            return;
        }
        /* (a2) If hooks.sock is a SOCK_DGRAM listener (EPROTOTYPE), send datagram */
        if (was_eprototype && send_unix_dgram(oasis_home, payload, json_len)) {
            return;
        }
    }

    /* (b) Loopback UDP fallback via $AGY_OASIS_UDP_PORT or $AGY_OASIS_HOME/udp.port */
    if (send_loopback_udp(oasis_home, has_home, payload, json_len)) {
        return;
    }

    /* (c) Pure-CLI / daemon-closed fallback: atomic O_APPEND to spool.jsonl (0600) */
    if (has_home) {
        append_spool_posix(oasis_home, payload, json_len);
    }
}

#endif /* _WIN32 */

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
        parse_hook_payload(g_input, &g_event);
        if (g_event.hook_event_name[0] != '\0') {
            int64_t ts_ms = now_epoch_ms();
            size_t payload_len = serialize_envelope(&g_event, ts_ms, g_payload, sizeof(g_payload));
            if (payload_len > 0) {
                deliver_payload(g_payload, payload_len);
            }
        }
    }

    static const char ok_out[] = "{}\n";
    write_stdout_literal(ok_out, sizeof(ok_out) - 1);
    return 0;
}
