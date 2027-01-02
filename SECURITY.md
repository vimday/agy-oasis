# Security Policy

## Local-First Security Architecture

`agy-oasis` is engineered around a strict zero-host-patching, local-first security model:

- **Zero Host Modification**: Oasis never modifies Antigravity's `app.asar` or `~/.gemini/config/config.json`. All persistent state lives under `~/.gemini/oasis/` (`$AGY_OASIS_HOME`) with `0o700` directory and `0o600` file permissions.
- **Loopback Isolation & Authentication**: The Sidecar HTTP server binds exclusively to `127.0.0.1`, enforces a strict `Host` allowlist unconditionally (DNS rebinding defense), validates `X-Sidecar-Token` via constant-time `crypto.timingSafeEqual`, and restricts query-string tokens to read-only `GET`/`HEAD` requests.
- **SSRF & Transport Hardening**:
  - Outbound proxy and direct `power.proxy.fetch` requests enforce hop-by-hop manual redirect verification, blocking HTTPS→HTTP downgrades, public→private/loopback redirects (including trailing-dot hostnames and IPv6 NAT64/6to4/Teredo/ULA/link-local ranges), hop limits, and cross-origin `Authorization`/`Cookie`/`Proxy-Authorization` leakage.
  - Reactive Rule webhooks require `https://`, pin the validated resolved IP on the TLS socket (`rejectUnauthorized: true`, SNI `servername` for hostnames), block redirects, and enforce total request timeouts.
  - WebDAV sync requires `https://` for all non-loopback endpoints and scans snapshots to refuse accidental secret leakage.
- **OS Credential Vault**: Secrets and multi-account credentials are stored exclusively in the native OS vault (macOS Keychain, Windows/WSL DPAPI via static `-EncodedCommand` + stdin pipe with zero process-environment exposure and atomic file swap, or Linux Secret Service).
- **Verified Self-Updates**: Release bundles are validated via manual GitHub redirect host allowlists, streaming byte caps, archive + per-file SHA-256 verification, path-escape/collision checks, Marketplace-managed install detection, and detached Ed25519 signature verification (fail-closed whenever pinned keys are configured for the artifact scope).
- **Sandboxed Local Previews & Native Probes**: Local office/HTML previews are workspace-jailed with capability tokens and `Content-Security-Policy: sandbox`. The native C11 hook probe runs with zero heap allocations (`0` heap symbols verified in CI), fail-open `{}` output, and 3-layer Windows named pipe isolation (per-home SHA-256 prefix, 128-bit session nonce, reparse-point blocking, stack-only `TokenUser`/`TokenOwner` SID verification, and `SECURITY_SQOS_PRESENT | SECURITY_ANONYMOUS`).

## Supported Versions

Security fixes are released promptly on the latest minor version of `agy-oasis` (`3.x`).

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report vulnerabilities privately via [GitHub Security Advisories](https://github.com/vimday/agy-oasis/security/advisories/new) on `vimday/agy-oasis`, including:
1. Affected version, platform (macOS / Linux / Windows / WSL2), and component.
2. Clear reproduction steps or a minimal proof of concept.
3. Potential impact and any suggested remediation.

We aim to acknowledge reports within 48 hours and ship a verified fix with regression tests as quickly as possible.
