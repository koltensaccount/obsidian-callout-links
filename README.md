# Callout Links

Keyboard-first linking, vault-wide search, and seamless synchronized embeds for Obsidian callouts.

Turn any callout in your notes (definitions, theorems, quotes, rules, or warnings) into a reusable, linkable block across your entire vault without creating hundreds of tiny atomic files.

![Callout Links: Highlight any word, link it to a callout, hover to preview, and click to jump](assets/demo-link-callout.gif)
*Highlight a term, press `⌥ L` to link it, hover for an instant preview, and click to jump straight to the source note — shown with [Mathematical Typesetting System](https://github.com/koltensaccount/obsidian-mathematical-typesetting-system) (Light).*

![Callout Links: Edit a synchronized callout embed in Treatise](assets/demo-sync-embed.gif)
*Hover a synchronized callout embed to edit its canonical source with live preview — shown with [Treatise](https://github.com/koltensaccount/obsidian-treatise) (Dark).*

![Callout Links: Search all callouts across your vault with Cmd/Ctrl+L](assets/demo-search-callouts.gif)
*Press `⌘ L` to search callouts across your entire vault and jump straight to the rendered block — shown with [Treatise](https://github.com/koltensaccount/obsidian-treatise) (Light).*

## Features

### 1. One-Hotkey Smart Link or Embed
Assign a single shortcut (recommended: `⌥ L` / `Alt+L`) to **`Callout Links: Insert callout reference`**:
- **Text selected:** Highlight a word or phrase (e.g. `group`), trigger the command, and pick a callout to insert `[[Algebra/Groups and Subgroups#^def-group|group]]`. A clean block ID (`^def-group`) is added automatically if the source callout does not have one yet.
- **Nothing selected:** Trigger the same command with no selection to insert a synchronized embed `![[Algebra/Groups and Subgroups#^def-group]]`. Embedded callouts render cleanly without heavy transclusion frames and stay in sync with their source note.

### 2. Navigate and Edit Synchronized Embeds Safely
- **Click to jump to source:** Click the title of any embedded callout to open its source note (`Cmd/Ctrl+Click` opens in a new tab).
- **Edit from anywhere:** Hover over an embedded callout and click the edit pencil, double-click to edit in place, right-click and choose **Edit synchronized callout**, or run **Edit the source of a synchronized callout at cursor**.
- **Structured source editor:** Edit callout type, fold state, title, and body with a live rendered preview and native undo support.

### 3. Theme-Agnostic on Desktop and Mobile
- Ships zero opinionated callout styling, so it works cleanly with default Obsidian and any community theme (including [Mathematical Typesetting System](https://github.com/koltensaccount/obsidian-mathematical-typesetting-system) and [Treatise](https://github.com/koltensaccount/obsidian-treatise)).
- Works across macOS, Windows, Linux, iOS, and iPadOS.

## Settings

Open **Settings -> Callout Links**:
- **Callout types to index:** Leave blank to index all callouts in your vault. If you use callouts heavily for general notes, listing only the specific types you want to link (for example: `definition, theorem, lemma, corollary, quote, rule`) keeps search fast and focused.
- **Clickable titles on embedded callouts:** Toggle source-note navigation when clicking an embedded callout's title.

## Commands

Assign your preferred hotkeys in **Settings -> Hotkeys**:
- **Insert callout reference:** Smart link when text is selected, synchronized embed when nothing is selected.
- **Search callouts:** Jump directly to any indexed callout in your vault.
- **Link selected text to a callout:** Link-only command.
- **Insert a synchronized callout:** Embed-only command.
- **Edit the source of a synchronized callout at cursor:** Open the source editor for an embedded callout.

## Installation

### From Obsidian Community Plugins
1. Open **Settings -> Community plugins -> Browse**.
2. Search for **Callout Links**, click **Install**, then **Enable**.

### Manual Installation
1. Download `main.js`, `manifest.json`, and `styles.css` from the latest GitHub Release.
2. Place them in `<your-vault>/.obsidian/plugins/callout-links/`.
3. Reload Obsidian and enable **Callout Links** in **Settings -> Community plugins**.

## Development

Requires Node.js 22+:

```bash
npm run build        # Build main.js and styles.css from src/
npm run build:check  # Verify generated files are up to date
npm test             # Run automated unit tests
npm run check        # Build and test
```

## License

MIT © 2026 koltensaccount
