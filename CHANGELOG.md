# Changelog

## 1.0.0 (2026-12-22)

First stable release of **Oasis (`agy-oasis`)**, bringing Antigravity desktop and `agy` CLI sessions into one workspace. Requires Node.js 22.14.0 or later, including a compatible bundled `agy-node`.

### Stability & Engineering Hardening

- **Instant canceled/stopped task convergence:** Fixed sidebar beam animations and running badges staying stuck after stopping or canceling a task. Reconciled Antigravity's `conversation_summaries.db` terminal/killed flags, normalized all cancel/stop hook `terminationReason` values, hardened the native C hook probe against field truncation and dead-daemon UDP blackholing, added `<a href="/c/<id>">` extraction and sidebar-scoped DOM observers, and ensured detached/idle rows immediately strip beam layers and attributes.
- **Stage UI, Sensory & Bridge resilience:** Preserved `sweep` animation on `accent`/`quota` palettes, wired live `quotaTone` and `orbMode` into composer beams and Living Stage, recovered WebGL border beams on `webglcontextrestored`, fixed auto-polarity detection when host theming is active, prevented modal deadlock on `EditResendModalController.dispose()`, hardened `AutoAllowGuard` against sibling permanent-rule buttons, and isolated CDP hub reload injection without stale-config flashes.
- **Power Services, Proxy & Sync safety:** Hardened local HTML preview sandboxing (`CSP sandbox` + fail-closed empty roots), fixed self-closing XML tag parsing in XLSX/DOCX previews, prevented locked Keychain reads from rotating SSH envelope master keys, fixed SSH remote worker bootstrap cleanup and stderr draining, added idempotent WebDAV `MKCOL` and empty-backup handling, fixed Anthropic/Gemini/OpenAI-Responses tool-call serialization, and preserved direct streaming `AbortSignal` lifetimes.
- **Studio UI & CLI reliability:** Aligned custom API external worker IDs (`api-<id>`), added proxy saved-password clearing and save-failure relaunch guards, localized diagnostics for `th`/`tr`, made CLI `doctor`/`validate`/`install` honor custom plugin/bin paths and resolved `agy` binaries, and made the TUI recover gracefully from transient read errors.

### Everyday use

- **Zen** keeps context and quota visible while silencing sound and hiding progress effects and companions.
- **Studio** opens muted with Vibe Band, the progress orb, generation speed and cache information. New profiles start with *Clair de Lune* selected. An existing sound preference is preserved.
- **Stage** turns on the felt piano and shows keys and a companion. Switching scenes preserves the selected track and volume. Screen mirroring can suppress sound and visuals.
- **Quick Controls** puts the focus timer and automatic quiet mode in Zen, the visualizer picker in Studio, and tracks and free play in Stage. Open Modes for full controls or to restore the current preset.
- **Overview** shows sessions that need attention. A small indicator on other pages counts sessions waiting for input or reporting a subagent error. It clears when telemetry is paused or the workspace disconnects.
- **Appearance** previews palette edits in the theme cards and saves slider changes on release. A failed save restores the last confirmed state.

### Upgrading

- **Versioned releases & in-Antigravity self-update:** Oasis now tracks SemVer releases across the plugin, sidecar, CLI, and native helpers. Check and apply updates with SHA-256 verification and atomic rollback directly from **System Health → Version & Updates** (supporting `Stable` and `Beta` channels, proxy routing, and bilingual release notes) or from the terminal via `agy-oasis update` (`--check`, `--channel stable|beta`, `--json`).
- Installation checks the staged plugin before replacing it. A failed switch restores the prior plugin and CLI launcher. Uninstall keeps settings and packs by default.
- CLI palette export is opt-in. Run `agy-oasis theme cli-sync` to enable it or `agy-oasis theme cli-stop` to pause it. Existing custom files are preserved.
- Antigravity relaunch requires a user action by default. Set `AGY_OASIS_AUTO_RELAUNCH=1` to opt in. `AGY_OASIS_NO_AUTO_RELAUNCH=1` takes precedence.

### Reliability and packaging

- Prevent a macOS sampler crash at zero volume. Muting cancels queued notes while typing continues to advance the visualizer and track.
- Target macOS 13 for both native tools. Check their signatures and reported versions before packaging.
- Read conversation databases on Node.js 22.14 using bounded temporary snapshots when SQLite lacks immutable file URI support. This keeps session totals and waiting states available without writing to the source directory.
- Keep installs and removals under a custom Oasis home from stopping the default desktop instance. Stage upgrades on the plugin volume when personal data lives on another drive.
- Coalesce visual updates during bursts of typing while retaining each beat. Avoid repainting the idle band and preserve long counters on narrow layouts.
- Validate quota fractions and expire 5-hour and weekly windows independently. Correct large token totals, per-session speed and first-token timing.
- Share message keys in the two browser bundles. The test suite compares the compiled strings against all 13 source locales.
- Build a macOS release archive with `npm run package:macos` after the native and strict builds (pass `--rc` for a `-rc` suffix). Packaging checks versions, architecture, file contents and executable permissions, then writes a ZIP and SHA-256 checksum under `dist/`.

See the [English guide](README.md) or [简体中文指南](README.zh-CN.md) for setup, keyboard shortcuts and privacy settings.
