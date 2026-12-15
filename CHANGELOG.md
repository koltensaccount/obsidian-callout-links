# Changelog

## 1.3.2

- Hide any unique standalone `^block-id` attached to a callout in Live Preview, even after the callout title is renamed, shortened, or uses an older slug. Non-callout block IDs, duplicate IDs, indented/code-fenced blocks, and quoted `> ^id` lines remain visible.
- Fixed PDF export styling for embedded callouts: `processPrintPdfLinks` now also detects `.internal-embed` ancestors when Obsidian renders embedded callouts asynchronously during print export, keeping callout embeds unframed in exported PDFs and preserving Digital Garden title links.

## 1.3.1

- Fixed `"The original callout changed or became ambiguous"` errors on Windows CRLF notes and multi-tab / split-pane edits by normalizing line endings during callout matching and refreshing all open Markdown tabs when opening the picker.
- Fixed fenced code blocks on CRLF files and line-leading inline triple-backtick code spans so they never hide subsequent callouts.
- Fixed same-note callout embeds (`![[#^id]]`) detection for cursor editing and added missing CSS for recovered embeds so Obsidian's fallback `"Unable to find..."` frame stays hidden.
- Refreshed file index after inserting a block ID or recovering from a stale cache entry, and cleaned up in-place edit render components when embeds detach.

## 1.3.0

- Added optional Digital Garden PDF export support: when the Digital Garden plugin is detected in your vault, Callout Links can rewrite callout links and embedded callout titles to your published Digital Garden URLs during Obsidian PDF export. Only notes explicitly marked with `dg-publish: true` are linked; the section stays hidden for vaults without Digital Garden.
- Documented Digital Garden setup and the standalone `garden-plugin-callout-links` companion plugin in the README.

## 1.2.0

- Callout Links now hides matching callout block IDs in Live Preview by default. Move the cursor onto the ID line to reveal it, or turn off **Hide generated block IDs in Live Preview** in Callout Links settings.
- The display change preserves your Markdown, block IDs, links, and embeds. IDs outside the plugin's naming scheme stay visible in Live Preview.

## 1.1.0

- Search and select multiple vault folders to include or exclude. Folder rules apply to subfolders, and exclusions take precedence.
- Callout type suggestions and their heading update when you change the folder scope.
- Existing embeds can still resolve their sources outside the search index. Search now supports exact block IDs such as `^def-group`.
- Indexing batches file reads, ignores superseded results, and shares source reads for repeated embeds.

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
