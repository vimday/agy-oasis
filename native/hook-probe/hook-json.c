#include "hook-common.h"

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
void hook_parse_payload(const char *input, HookEvent *ev) {
    memset(ev, 0, sizeof(*ev));
    const char *p = input;

    /* Skip optional UTF-8 BOM */
    if ((unsigned char)p[0] == 0xEF && (unsigned char)p[1] == 0xBB && (unsigned char)p[2] == 0xBF) {
        p += 3;
    }
    p = skip_ws(p);
    if (*p != '{') return;
    p++;

    int step_prio = 0;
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
        } else if (key_equals(k_start, k_len, "transcriptPath") || key_equals(k_start, k_len, "transcript_path")) {
            (void)decode_json_string(p, ev->transcript_path, sizeof(ev->transcript_path));
        } else if (key_equals(k_start, k_len, "artifactDirectoryPath") || key_equals(k_start, k_len, "artifact_directory_path")) {
            (void)decode_json_string(p, ev->artifact_dir_path, sizeof(ev->artifact_dir_path));
        } else if (key_equals(k_start, k_len, "modelName") || key_equals(k_start, k_len, "model_name")) {
            (void)decode_json_string(p, ev->model_name, sizeof(ev->model_name));
        } else if (key_equals(k_start, k_len, "cwd")) {
            (void)decode_json_string(p, ev->cwd, sizeof(ev->cwd));
        } else if (key_equals(k_start, k_len, "toolCall") || key_equals(k_start, k_len, "tool_call")) {
            if (*p == '{') {
                parse_tool_call_object(p, ev);
            }
        } else if ((key_equals(k_start, k_len, "toolName") || key_equals(k_start, k_len, "tool_name"))
                   && ev->tool_name[0] == '\0') {
            (void)decode_json_string(p, ev->tool_name, sizeof(ev->tool_name));
        } else if ((key_equals(k_start, k_len, "toolCallId") || key_equals(k_start, k_len, "tool_call_id"))
                   && ev->tool_id[0] == '\0') {
            (void)decode_json_string(p, ev->tool_id, sizeof(ev->tool_id));
        } else if (key_equals(k_start, k_len, "stepIdx") || key_equals(k_start, k_len, "step_idx")) {
            int64_t tmp = 0;
            if (parse_json_int64(p, &tmp) && tmp >= 0) { ev->step_idx = tmp; ev->has_step_idx = true; step_prio = 3; }
        } else if (key_equals(k_start, k_len, "stepIndex") && step_prio < 2) {
            int64_t tmp = 0;
            if (parse_json_int64(p, &tmp) && tmp >= 0) { ev->step_idx = tmp; ev->has_step_idx = true; step_prio = 2; }
        } else if (key_equals(k_start, k_len, "initialNumSteps") && step_prio < 1) {
            int64_t tmp = 0;
            if (parse_json_int64(p, &tmp) && tmp >= 0) { ev->step_idx = tmp; ev->has_step_idx = true; step_prio = 1; }
        } else if (key_equals(k_start, k_len, "invocationNum") || key_equals(k_start, k_len, "invocation_num")) {
            ev->has_invocation_num = parse_json_int64(p, &ev->invocation_num) && ev->invocation_num >= 0;
        } else if (key_equals(k_start, k_len, "executionNum") || key_equals(k_start, k_len, "execution_num")) {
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

size_t hook_serialize_envelope(const HookEvent *ev, int64_t ts_ms, char *out, size_t max_bytes) {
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
    int is_acp = strstr(ev->transcript_path, "antigravity-acp") != NULL
        || strstr(ev->artifact_dir_path, "antigravity-acp") != NULL;
    if (is_acp) {
        src_product = NULL;
    } else if ((cli_env && strcmp(cli_env, "1") == 0)
        || strstr(ev->transcript_path, "antigravity-cli") != NULL
        || strstr(ev->artifact_dir_path, "antigravity-cli") != NULL) {
        src_product = "cli";
    } else if (strstr(ev->transcript_path, "antigravity-ide") != NULL
               || strstr(ev->artifact_dir_path, "antigravity-ide") != NULL) {
        src_product = "ide";
    } else if (strstr(ev->transcript_path, "antigravity") != NULL
               || strstr(ev->artifact_dir_path, "antigravity") != NULL) {
        src_product = "app";
    }
    if (src_product != NULL) {
        jb_append_opt_str_field(&jb, "source", src_product);
    }

    jb.buf[jb.len++] = '}';
    jb.buf[jb.len] = '\0';
    return jb.len;
}

