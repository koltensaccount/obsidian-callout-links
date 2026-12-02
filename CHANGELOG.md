# Changelog

## 1.0.0 — Initial Release
- One-hotkey **Insert callout reference** command: links selected text (`[[Note#^id|text]]`) or inserts a seamless synchronized embed (`![[Note#^id]]`) when nothing is selected.
- Automatic semantic block ID generation (e.g. `^def-group`, `^thm-lagrange`, `^quote-newton`).
- Vault-wide **Search callouts** picker with inline math previews and clean attachment labels.
- Readable Live Preview navigation: jumping to a callout centers it and flashes a temporary theme-matched accent highlight without unfolding raw Markdown.
- Clickable source titles, hover edit pencil, double-click in-place editing, and a structured source editor modal with live preview and conflict detection.
- **Callout types to index** setting to index all callouts or restrict indexing to specific callout types.
- **Show where callouts are referenced** setting: hover any referenced callout to see a floating list of every note that links or embeds it.
- Current-note callouts prioritized at the top of the **Search callouts** picker.
- Theme-agnostic CSS and full desktop/mobile support (`isDesktopOnly: false`).
