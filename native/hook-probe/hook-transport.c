#include "hook-common.h"

/* -------------------------------------------------------------------------- */
/* Fast Non-Blocking Transport Ladder + Lock-Free Spool Fallback              */
/* -------------------------------------------------------------------------- */

#ifdef _WIN32

#include <wchar.h>
#ifdef _MSC_VER
#  pragma comment(lib, "advapi32.lib")
#endif

/* Stack-only, zero-heap SHA-256 producing 16 lowercase hex chars (64-bit home scope). */
static void oasis_sha256_hex16(const uint8_t *data, size_t len, wchar_t out_hex[17]) {
    static const uint32_t k[64] = {
        0x428a2f98u, 0x71374491u, 0xb5c0fbcfu, 0xe9b5dba5u, 0x3956c25bu, 0x59f111f1u, 0x923f82a4u, 0xab1c5ed5u,
        0xd807aa98u, 0x12835b01u, 0x243185beu, 0x550c7dc3u, 0x72be5d74u, 0x80deb1feu, 0x9bdc06a7u, 0xc19bf174u,
        0xe49b69c1u, 0xefbe4786u, 0x0fc19dc6u, 0x240ca1ccu, 0x2de92c6fu, 0x4a7484aau, 0x5cb0a9dcu, 0x76f988dau,
        0x983e5152u, 0xa831c66du, 0xb00327c8u, 0xbf597fc7u, 0xc6e00bf3u, 0xd5a79147u, 0x06ca6351u, 0x14292967u,
        0x27b70a85u, 0x2e1b2138u, 0x4d2c6dfcu, 0x53380d13u, 0x650a7354u, 0x766a0abbu, 0x81c2c92eu, 0x92722c85u,
        0xa2bfe8a1u, 0xa81a664bu, 0xc24b8b70u, 0xc76c51a3u, 0xd192e819u, 0xd6990624u, 0xf40e3585u, 0x106aa070u,
        0x19a4c116u, 0x1e376c08u, 0x2748774cu, 0x34b0bcb5u, 0x391c0cb3u, 0x4ed8aa4au, 0x5b9cca4fu, 0x682e6ff3u,
        0x748f82eeu, 0x78a5636fu, 0x84c87814u, 0x8cc70208u, 0x90befffau, 0xa4506cebu, 0xbef9a3f7u, 0xc67178f2u
    };
    uint32_t h[8] = {
        0x6a09e667u, 0xbb67ae85u, 0x3c6ef372u, 0xa54ff53au,
        0x510e527fu, 0x9b05688cu, 0x1f83d9abu, 0x5be0cd19u
    };
    uint8_t block[64];
    size_t pos = 0;
    uint64_t bit_len = (uint64_t)len * 8u;
    int stage = 0; /* 0: input, 1: append 0x80, 2: length written */

    while (stage < 2) {
        size_t fill = 0;
        if (stage == 0) {
            size_t avail = len - pos;
            if (avail >= 64) {
                memcpy(block, data + pos, 64);
                pos += 64;
                fill = 64;
            } else {
                if (avail > 0) memcpy(block, data + pos, avail);
                pos = len;
                block[avail] = 0x80u;
                fill = avail + 1;
                stage = 1;
            }
        }
        if (stage == 1) {
            if (fill <= 56) {
                memset(block + fill, 0, 56 - fill);
                for (int i = 0; i < 8; i++) block[56 + i] = (uint8_t)(bit_len >> (56 - i * 8));
                stage = 2;
            } else {
                memset(block + fill, 0, 64 - fill);
            }
        }
        uint32_t w[64];
        for (int i = 0; i < 16; i++) {
            w[i] = ((uint32_t)block[i * 4] << 24) | ((uint32_t)block[i * 4 + 1] << 16) |
                   ((uint32_t)block[i * 4 + 2] << 8) | (uint32_t)block[i * 4 + 3];
        }
        for (int i = 16; i < 64; i++) {
            uint32_t s0 = ((w[i - 15] >> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >> 3);
            uint32_t s1 = ((w[i - 2] >> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16] + s0 + w[i - 7] + s1;
        }
        uint32_t a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
        for (int i = 0; i < 64; i++) {
            uint32_t S1 = ((e >> 6) | (e << 26)) ^ ((e >> 11) | (e << 21)) ^ ((e >> 25) | (e << 7));
            uint32_t ch = (e & f) ^ ((~e) & g);
            uint32_t temp1 = hh + S1 + ch + k[i] + w[i];
            uint32_t S0 = ((a >> 2) | (a << 30)) ^ ((a >> 13) | (a << 19)) ^ ((a >> 22) | (a << 10));
            uint32_t maj = (a & b) ^ (a & c) ^ (b & c);
            uint32_t temp2 = S0 + maj;
            hh = g; g = f; f = e; e = d + temp1; d = c; c = b; b = a; a = temp1 + temp2;
        }
        h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
    }

    static const wchar_t hex_digits[] = L"0123456789abcdef";
    for (int i = 0; i < 2; i++) {
        uint32_t word = h[i];
        for (int j = 0; j < 8; j++) {
            out_hex[i * 8 + j] = hex_digits[(word >> (28 - j * 4)) & 0xFu];
        }
    }
    out_hex[16] = L'\0';
}

static bool get_trimmed_env_win(const wchar_t *name, wchar_t *out, size_t out_cnt) {
    wchar_t raw[1024];
    DWORD n = GetEnvironmentVariableW(name, raw, 1024);
    if (n == 0 || n >= 1024) return false;
    size_t start = 0, end = (size_t)n;
    while (start < end && (raw[start] == L' ' || raw[start] == L'\t' || raw[start] == L'\r' || raw[start] == L'\n')) start++;
    while (end > start && (raw[end - 1] == L' ' || raw[end - 1] == L'\t' || raw[end - 1] == L'\r' || raw[end - 1] == L'\n')) end--;
    size_t len = end - start;
    if (len == 0 || len + 1 > out_cnt) return false;
    wmemcpy(out, raw + start, len);
    out[len] = L'\0';
    return true;
}

static bool wstr_join(wchar_t *out, size_t out_cnt, const wchar_t *a, const wchar_t *b) {
    size_t la = wcslen(a), lb = wcslen(b);
    if (la + lb + 1 > out_cnt) return false;
    wmemcpy(out, a, la);
    wmemcpy(out + la, b, lb + 1);
    return true;
}

static bool is_reparse_handle_win(HANDLE h) {
    BY_HANDLE_FILE_INFORMATION info;
    if (!GetFileInformationByHandle(h, &info)) return true;
    return (info.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT) != 0;
}

static bool resolve_oasis_home_win(wchar_t *out, size_t out_cnt) {
    wchar_t raw[1024];
    wchar_t base[1024];
    if (!get_trimmed_env_win(L"AGY_OASIS_HOME", raw, 1024)) {
        if (!get_trimmed_env_win(L"USERPROFILE", base, 1024) && !get_trimmed_env_win(L"HOME", base, 1024)) {
            return false;
        }
        size_t blen = wcslen(base);
        while (blen > 1 && (base[blen - 1] == L'/' || base[blen - 1] == L'\\') && !(blen == 3 && base[1] == L':')) blen--;
        base[blen] = L'\0';
        if (!wstr_join(raw, 1024, base, L"\\.gemini\\oasis")) return false;
    }

    DWORD full_len = GetFullPathNameW(raw, (DWORD)out_cnt, out, NULL);
    if (full_len == 0 || full_len >= (DWORD)out_cnt) {
        size_t n = wcslen(raw);
        if (n + 1 > out_cnt) return false;
        wmemcpy(out, raw, n + 1);
    }
    size_t len = wcslen(out);
    while (len > 1 && (out[len - 1] == L'/' || out[len - 1] == L'\\') && !(len == 3 && out[1] == L':')) {
        len--;
    }
    out[len] = L'\0';
    return len > 0;
}

static bool compute_scoped_pipe_prefix_win(const wchar_t *oasis_home, wchar_t out_prefix[80]) {
    wchar_t norm[1024];
    size_t n = wcslen(oasis_home);
    if (n == 0 || n >= 1024) return false;
    for (size_t i = 0; i < n; i++) {
        wchar_t ch = oasis_home[i];
        if (ch == L'/') ch = L'\\';
        else if (ch >= L'A' && ch <= L'Z') ch = (wchar_t)(ch - L'A' + L'a');
        norm[i] = ch;
    }
    while (n > 1 && norm[n - 1] == L'\\' && !(n == 3 && norm[1] == L':')) n--;
    norm[n] = L'\0';

    char utf8_buf[4096];
    int ulen = WideCharToMultiByte(CP_UTF8, 0, norm, (int)n, utf8_buf, (int)sizeof(utf8_buf), NULL, NULL);
    if (ulen <= 0) return false;

    wchar_t hex16[17];
    oasis_sha256_hex16((const uint8_t *)utf8_buf, (size_t)ulen, hex16);
    return wstr_join(out_prefix, 80, L"\\\\.\\pipe\\agy-oasis-hooks-", hex16);
}

static bool is_lower_hex_char(char c) {
    return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f');
}

static bool read_pipe_endpoint_file_win(const wchar_t *oasis_home, const wchar_t *prefix_pipe, wchar_t out_pipe[160]) {
    wchar_t ep_path[1088];
    if (!wstr_join(ep_path, 1088, oasis_home, L"\\pipe.name")) return false;

    HANDLE h = CreateFileW(
        ep_path,
        GENERIC_READ,
        FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
        NULL,
        OPEN_EXISTING,
        FILE_ATTRIBUTE_NORMAL | FILE_FLAG_OPEN_REPARSE_POINT,
        NULL
    );
    if (h == INVALID_HANDLE_VALUE) return false;
    if (is_reparse_handle_win(h)) {
        CloseHandle(h);
        return false;
    }
    char buf[192];
    DWORD rd = 0;
    BOOL ok = ReadFile(h, buf, (DWORD)(sizeof(buf) - 1), &rd, NULL);
    CloseHandle(h);
    if (!ok || rd == 0) return false;
    buf[rd] = '\0';

    char *p = buf;
    while (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n') p++;
    char *end = p;
    while (*end && *end != ' ' && *end != '\t' && *end != '\r' && *end != '\n') end++;
    size_t tok_len = (size_t)(end - p);
    size_t pref_len = wcslen(prefix_pipe);
    /* Expect exact `<prefix_pipe>-<32 lowercase hex nonce>` */
    if (tok_len != pref_len + 1 + 32 || tok_len >= 160) return false;
    for (size_t i = 0; i < pref_len; i++) {
        if ((wchar_t)(unsigned char)p[i] != prefix_pipe[i]) return false;
    }
    if (p[pref_len] != '-') return false;
    for (size_t i = pref_len + 1; i < tok_len; i++) {
        if (!is_lower_hex_char(p[i])) return false;
    }
    for (size_t i = 0; i < tok_len; i++) out_pipe[i] = (wchar_t)(unsigned char)p[i];
    out_pipe[tok_len] = L'\0';
    return true;
}

/* Zero-heap owner SID verification: checks both TokenUser and TokenOwner (handles UAC elevation). */
static bool verify_pipe_owner_win(HANDLE pipe_handle) {
    union { SECURITY_DESCRIPTOR sd; BYTE raw[512]; } sd_u;
    DWORD sd_needed = 0;
    if (!GetKernelObjectSecurity(pipe_handle, OWNER_SECURITY_INFORMATION, &sd_u.sd, (DWORD)sizeof(sd_u.raw), &sd_needed)) {
        return false;
    }
    PSID owner_sid = NULL;
    BOOL owner_defaulted = FALSE;
    if (!GetSecurityDescriptorOwner(&sd_u.sd, &owner_sid, &owner_defaulted) || owner_sid == NULL) {
        return false;
    }
    HANDLE tok = NULL;
    if (!OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &tok)) return false;
    union { TOKEN_USER user; BYTE raw[256]; } user_u;
    union { TOKEN_OWNER owner; BYTE raw[256]; } owner_u;
    DWORD user_needed = 0, owner_needed = 0;
    BOOL got_user = GetTokenInformation(tok, TokenUser, &user_u.user, (DWORD)sizeof(user_u.raw), &user_needed);
    BOOL got_owner = GetTokenInformation(tok, TokenOwner, &owner_u.owner, (DWORD)sizeof(owner_u.raw), &owner_needed);
    CloseHandle(tok);
    if (got_user && EqualSid(owner_sid, user_u.user.User.Sid) != FALSE) return true;
    if (got_owner && owner_u.owner.Owner != NULL && EqualSid(owner_sid, owner_u.owner.Owner) != FALSE) return true;
    return false;
}

static bool write_verified_pipe_win(const wchar_t *pipe_name, const char *line, size_t line_len) {
    DWORD flags = SECURITY_SQOS_PRESENT | SECURITY_ANONYMOUS | FILE_FLAG_OVERLAPPED;
    HANDLE h = CreateFileW(pipe_name, GENERIC_WRITE | READ_CONTROL, 0, NULL, OPEN_EXISTING, flags, NULL);
    if (h == INVALID_HANDLE_VALUE && GetLastError() == ERROR_PIPE_BUSY && WaitNamedPipeW(pipe_name, 15)) {
        h = CreateFileW(pipe_name, GENERIC_WRITE | READ_CONTROL, 0, NULL, OPEN_EXISTING, flags, NULL);
    }
    if (h == INVALID_HANDLE_VALUE) return false;

    if (!verify_pipe_owner_win(h)) {
        CloseHandle(h);
        return false;
    }

    HANDLE ev = CreateEventW(NULL, TRUE, FALSE, NULL);
    if (ev == NULL) {
        CloseHandle(h);
        return false;
    }
    OVERLAPPED ov;
    memset(&ov, 0, sizeof(ov));
    ov.hEvent = ev;
    DWORD written = 0;
    BOOL ok = WriteFile(h, line, (DWORD)line_len, &written, &ov);
    if (!ok) {
        if (GetLastError() == ERROR_IO_PENDING) {
            if (WaitForSingleObject(ev, 25) == WAIT_OBJECT_0) {
                ok = GetOverlappedResult(h, &ov, &written, FALSE);
            } else {
                (void)CancelIoEx(h, &ov);
                (void)GetOverlappedResult(h, &ov, &written, TRUE);
                ok = FALSE;
            }
        }
    }
    CloseHandle(ev);
    CloseHandle(h);
    return ok && written == (DWORD)line_len;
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

static bool send_windows_pipe(const wchar_t *oasis_home, bool has_home, const char *line, size_t line_len) {
    if (!has_home) return false;
    wchar_t prefix_pipe[80];
    if (!compute_scoped_pipe_prefix_win(oasis_home, prefix_pipe)) return false;

    wchar_t nonce_pipe[160];
    if (read_pipe_endpoint_file_win(oasis_home, prefix_pipe, nonce_pipe)) {
        if (write_verified_pipe_win(nonce_pipe, line, line_len)) return true;
    }
    return write_verified_pipe_win(prefix_pipe, line, line_len);
}

static void append_spool_win(const wchar_t *oasis_home, const char *line, size_t line_len) {
    wchar_t spool_path[1088];
    if (!wstr_join(spool_path, 1088, oasis_home, L"\\spool.jsonl")) return;

    DWORD flags = FILE_ATTRIBUTE_NORMAL | FILE_FLAG_OPEN_REPARSE_POINT;
    HANDLE h = CreateFileW(
        spool_path,
        FILE_APPEND_DATA | FILE_READ_ATTRIBUTES,
        FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
        NULL,
        OPEN_ALWAYS,
        flags,
        NULL
    );
    if (h == INVALID_HANDLE_VALUE) {
        mkdir_p_win(oasis_home);
        h = CreateFileW(
            spool_path,
            FILE_APPEND_DATA | FILE_READ_ATTRIBUTES,
            FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
            NULL,
            OPEN_ALWAYS,
            flags,
            NULL
        );
    }
    if (h != INVALID_HANDLE_VALUE) {
        if (!is_reparse_handle_win(h)) {
            DWORD written = 0;
            if (!WriteFile(h, line, (DWORD)line_len, &written, NULL)) {
                /* Fail-open: never block hook execution on spool write errors. */
            }
        }
        CloseHandle(h);
    }
}

void hook_deliver_payload(char *payload, size_t json_len) {
    payload[json_len] = '\n';
    size_t line_len = json_len + 1;

    wchar_t oasis_home[1024];
    bool has_home = resolve_oasis_home_win(oasis_home, 1024);

    if (send_windows_pipe(oasis_home, has_home, payload, line_len)) {
        return;
    }

    if (has_home) {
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

