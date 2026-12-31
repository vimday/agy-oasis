#include "hook-common.h"

/* -------------------------------------------------------------------------- */
/* Fast Non-Blocking Transport Ladder + Lock-Free Spool Fallback              */
/* -------------------------------------------------------------------------- */

#ifdef _WIN32

#include <wchar.h>

static bool resolve_oasis_home_win(wchar_t *out, size_t out_cnt) {
    const wchar_t *env_home = _wgetenv(L"AGY_OASIS_HOME");
    if (env_home && env_home[0] != L'\0') {
        size_t n = wcslen(env_home);
        while (n > 1 && (env_home[n - 1] == L'/' || env_home[n - 1] == L'\\')) {
            n--;
        }
        if (n + 1 > out_cnt) return false;
        wmemcpy(out, env_home, n);
        out[n] = L'\0';
        return true;
    }

    const wchar_t *user_home = _wgetenv(L"USERPROFILE");
    if (!user_home || user_home[0] == L'\0') return false;
    int len = swprintf(out, out_cnt, L"%ls\\.gemini\\oasis", user_home);
    return len > 0 && (size_t)len < out_cnt;
}

static void mkdir_p_win(const wchar_t *path) {
    wchar_t tmp[1024];
    size_t len = wcslen(path);
    if (len == 0 || len >= 1024) return;
    wmemcpy(tmp, path, len + 1);
    for (size_t i = 1; i < len; i++) {
        if (tmp[i] == L'\\' || tmp[i] == L'/') {
            if (i == 2 && tmp[1] == L':') continue;
            wchar_t saved = tmp[i];
            tmp[i] = L'\0';
            (void)CreateDirectoryW(tmp, NULL);
            tmp[i] = saved;
        }
    }
    (void)CreateDirectoryW(tmp, NULL);
}

static bool send_windows_pipe(const char *line, size_t line_len) {
    static const wchar_t pipe_name[] = L"\\\\.\\pipe\\agy-oasis-hooks";
    HANDLE h = CreateFileW(
        pipe_name,
        GENERIC_WRITE,
        0,
        NULL,
        OPEN_EXISTING,
        SECURITY_SQOS_PRESENT | SECURITY_IDENTIFICATION,
        NULL
    );
    if (h == INVALID_HANDLE_VALUE && GetLastError() == ERROR_PIPE_BUSY && WaitNamedPipeW(pipe_name, 15)) {
        h = CreateFileW(
            pipe_name,
            GENERIC_WRITE,
            0,
            NULL,
            OPEN_EXISTING,
            SECURITY_SQOS_PRESENT | SECURITY_IDENTIFICATION,
            NULL
        );
    }
    if (h == INVALID_HANDLE_VALUE) return false;

    DWORD mode = PIPE_NOWAIT;
    (void)SetNamedPipeHandleState(h, &mode, NULL, NULL);

    DWORD written = 0;
    BOOL ok = WriteFile(h, line, (DWORD)line_len, &written, NULL);
    CloseHandle(h);
    return ok && written == (DWORD)line_len;
}

static void append_spool_win(const wchar_t *oasis_home, const char *line, size_t line_len) {
    wchar_t spool_path[1088];
    int n = swprintf(spool_path, 1088, L"%ls\\spool.jsonl", oasis_home);
    if (n <= 0 || (size_t)n >= 1088) return;
    DWORD attrs = GetFileAttributesW(spool_path);
    if (attrs != INVALID_FILE_ATTRIBUTES && (attrs & FILE_ATTRIBUTE_REPARSE_POINT) != 0) return;

    HANDLE h = CreateFileW(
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
        h = CreateFileW(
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
        if (!WriteFile(h, line, (DWORD)line_len, &written, NULL)) {
            /* Fail-open: never block hook execution on spool write errors. */
        }
        CloseHandle(h);
    }
}

void hook_deliver_payload(char *payload, size_t json_len) {
    payload[json_len] = '\n';
    size_t line_len = json_len + 1;

    if (send_windows_pipe(payload, line_len)) {
        return;
    }

    wchar_t oasis_home[1024];
    if (resolve_oasis_home_win(oasis_home, 1024)) {
        append_spool_win(oasis_home, payload, line_len);
    }
}

#else /* POSIX */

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

    const char *user_home = getenv("HOME");
    if (!user_home || user_home[0] == '\0') return false;
    int len = snprintf(out, out_sz, "%s/.gemini/oasis", user_home);
    return len > 0 && (size_t)len < out_sz;
}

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
    hook_set_fd_nonblock(fd);
#ifdef SO_NOSIGPIPE
    { int one = 1; (void)setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &one, (socklen_t)sizeof(one)); }
#endif
    { struct timeval tv = {0, 15000}; (void)setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &tv, (socklen_t)sizeof(tv)); }

    /* Strict 15ms wall-clock budget across connect + send guarantees zero spin/hang. */
    int64_t deadline_ms = hook_now_monotonic_ms() + 15;
    if (connect(fd, (const struct sockaddr *)&addr, (socklen_t)sizeof(addr)) < 0) {
        int err = errno;
        if (err == EPROTOTYPE) { *out_was_eprototype = true; close(fd); return false; }
        if ((err != EINPROGRESS && err != EAGAIN && err != EINTR) || !hook_wait_pollout_ms(fd, deadline_ms)) {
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
            if (++retries > 8 || hook_now_monotonic_ms() >= deadline_ms) { ok = false; break; }
            if (err == EINTR) continue;
            if ((err == EAGAIN || err == EWOULDBLOCK) && hook_wait_pollout_ms(fd, deadline_ms)) continue;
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
    hook_set_fd_nonblock(fd);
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
        if (*sp != '\0' && *sp != '\r' && *sp != '\n') {
            long pid = 0;
            if (*sp < '0' || *sp > '9') return false;
            while (*sp >= '0' && *sp <= '9') {
                int digit = *sp - '0';
                if (pid > (2147483647L - digit) / 10) return false;
                pid = pid * 10 + digit;
                sp++;
            }
            while (*sp == ' ' || *sp == '\t' || *sp == '\r' || *sp == '\n') sp++;
            if (*sp != '\0' || pid <= 1) return false;
            if (kill((pid_t)pid, 0) != 0) return false;
        }
    }

    return parse_port_str(p, 1024, 65535, out_port);
}

static bool send_loopback_udp(const char *oasis_home, bool has_home, const char *json, size_t json_len) {
    uint16_t port = 0;
    if (!resolve_udp_port(oasis_home, has_home, &port)) return false;

    int fd = socket(AF_INET, SOCK_DGRAM, 0);
    if (fd < 0) return false;
    hook_set_fd_nonblock(fd);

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

void hook_deliver_payload(char *payload, size_t json_len) {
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

