# Callout Links

![Highlighting a word in Obsidian, pressing Option+L to link it to a Group definition callout, hovering to preview, and clicking to jump to the source note](assets/demo-link-callout.gif)

Link selected text to any callout, search callouts across your vault, and insert synchronized callout embeds you can edit from anywhere. Works with any callout type and any Obsidian theme, on desktop and mobile.

- **Highlight a word, link to any callout.** Select a term, press one shortcut, and pick a callout. Callout Links writes a standard `[[Note#^id|word]]` link and adds a clean block ID to the source callout automatically.
- **Embed once, edit from anywhere.** Run the same command with nothing selected to insert a seamless synchronized embed (`![[Note#^id]]`), then click the pencil or double-click to edit the source note in place.
- **Plain Markdown, zero lock-in.** Everything is stored as standard Obsidian block links and transclusions, offline in your vault. If you ever turn Callout Links off, all of your links and embeds keep working.

---

## Synchronized embeds you can edit in place

![Hovering a synchronized Lagrange's Theorem callout embed, opening the source editor modal, editing with live preview, and saving](assets/demo-sync-embed.gif)

Embedded callouts render cleanly without heavy transclusion frames.

- **Click the title** of an embedded callout to jump straight to its source note (`Cmd/Ctrl+Click` opens in a new tab).
- **Hover and click the pencil** (or double-click the embed) to edit the source callout in place, or open the structured editor with callout type, fold state, title, body, and a live preview.
- **Safe edits:** If the source note changed in another tab, Callout Links refuses to overwrite it and asks you to reopen instead of losing text.

## Search every callout in your vault

![Pressing Command+L to search callouts across the vault, filtering to Lagrange's Theorem, and jumping directly to the rendered callout](assets/demo-search-callouts.gif)

Find any definition, theorem, quote, rule, or note callout across your vault by title, type, folder, or body text.

- **Readable jumps in Live Preview:** Jumping from search, clicking a callout link, or clicking an embed title centers the callout and flashes a soft accent highlight without unfolding it into raw `> [!callout]` Markdown.
- **Compact previews:** Display math renders inline inside search results and embedded attachments show clean labels so results stay fast and scannable.

---

## Settings

Open **Settings -> Callout Links**:

- **Callout types to index:** Leave blank to index all callouts in your vault. If you use callouts heavily for general notes, listing only the specific types you want to link (for example: `definition, theorem, lemma, corollary, quote, rule`) keeps search fast and focused.
- **Clickable titles on embedded callouts:** Turn source-note navigation on or off when clicking an embedded callout's title.

## Commands

Assign shortcuts in **Settings -> Hotkeys** (for example `⌥ L` for insert, `⌘ L` for search, and `⌥ ⇧ E` for edit):

| Command | What it does |
| :--- | :--- |
| **Insert callout reference** | Links selected text to a callout, or inserts a synchronized embed when nothing is selected. |
| **Search callouts** | Searches all indexed callouts across your vault and jumps to the one you pick. |
| **Link selected text to a callout** | Link-only version of the insert command. |
| **Insert a synchronized callout** | Embed-only version of the insert command. |
| **Edit the source of a synchronized callout at cursor** | Opens the source editor for an embedded callout in the current note. |

---

## Installation

### From Obsidian Community Plugins
1. Open **Settings -> Community plugins -> Browse**.
2. Search for **Callout Links**, click **Install**, then **Enable**.

### Manual installation
1. Download `main.js`, `manifest.json`, and `styles.css` from the latest GitHub Release.
2. Copy them into `<your-vault>/.obsidian/plugins/callout-links/`.
3. Reload Obsidian and enable **Callout Links** in **Settings -> Community plugins**.

## Themes shown in the demos

Callout Links is theme-agnostic and ships no callout restyling. The demos above use:
- [Mathematical Typesetting System](https://github.com/koltensaccount/obsidian-mathematical-typesetting-system) (Light)
- [Treatise](https://github.com/koltensaccount/obsidian-treatise) (Light and Dark)

## Development

Requires Node.js 22+ (zero external runtime dependencies):

```bash
npm run build        # Build main.js and styles.css from src/
npm run build:check  # Verify generated files match src/
npm test             # Run automated tests
npm run check        # Build and test
```

## License

MIT © 2026 koltensaccount
