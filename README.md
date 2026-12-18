# Callout Links

![Highlighting a word in Obsidian, pressing Option+L to link it to a Group definition callout, hovering to preview, and clicking to jump to the source note](assets/demo-link-callout.gif)

Callout Links lets you link to, search, and embed Obsidian callouts across your vault without splitting every definition, theorem, quote, or rule into its own note.

- **Keep callouts inside regular notes.** Write lecture, reading, and topic notes as usual. Every indexed callout becomes a linkable block across your vault, and callouts can link to other callouts.
- **Assemble master notes without retyping.** Embed canonical callouts with `![[Note#^id]]` inside study guides or exam sheets. Edit the embedded callout once and every referencing note updates from the same source.
- **Filter which callouts are indexed.** Limit search and linking to specific callout types or folders. Exclude template and archive folders so they stay out of search results.
- **Store plain Markdown.** Every link uses `[[Note#^id|word]]` and every embed uses `![[Note#^id]]`. Both are standard offline Obsidian syntax, so all links and embeds keep working if you disable Callout Links.

---

## Link any word to a callout

Highlight a word or phrase, run the Insert callout reference command, such as `⌥ L`, and pick a callout:

- Callout Links replaces your selection with `[[Source Note#^id|your text]]` and adds a readable block ID, such as `^def-group` or `^thm-lagrange`, to the source callout if it does not have one.
- Linking works inside regular paragraphs and inside other callouts, so a definition can link directly to an earlier definition.
- Hover a callout link to preview the target callout, or click the link to jump to the source note without expanding the callout into raw `> [!callout]` Markdown.

## Synchronized embeds you can edit from anywhere

![Hovering a synchronized Lagrange's Theorem callout embed, opening the source editor modal, editing with live preview, and saving](assets/demo-sync-embed.gif)

Run Insert callout reference with nothing selected to insert a synchronized `![[Source Note#^id]]` callout embed. Use this to collect definitions and theorems from lecture and textbook notes into one master sheet without duplicating text.

- **Render without transclusion frames.** Embedded callouts display as native callouts without outer transclusion boxes.
- **Jump to the source note.** Click an embedded callout's title to open its original note, or hold Command or Control while clicking to open it in a new tab.
- **Edit in place or in a modal.** Hover and click the edit pencil, or double-click the embed, to edit the source callout without leaving your current note. Switch to the modal editor to change the callout type, fold state, title, and body with a live preview.
- **Prevent conflicting writes.** If the source note changed in another tab, Callout Links stops and warns you instead of overwriting newer edits.

## Search every callout in your vault

![Pressing Command+L to search callouts across the vault, filtering to Lagrange's Theorem, and jumping directly to the rendered callout](assets/demo-search-callouts.gif)

Run Search callouts, such as `⌘ L`, from any note to find any indexed callout by title, callout type, folder path, or body text.

- **Keep Live Preview readable on jump.** Picking a result opens the note, centers the callout, and flashes a brief theme-matched highlight while keeping the callout rendered instead of expanding it into raw Markdown.
- **Scan search results quickly.** Display math renders inline inside search results, and embedded images appear as short text labels.

## Digital Garden compatibility

If you publish your vault with [Obsidian Digital Garden](https://dg-docs.ole.dev/), install the companion site plugin [garden-plugin-callout-links](https://github.com/koltensaccount/garden-plugin-callout-links) to keep the same callout link and embed behavior on your published site:

- **Keep native callout styling.** Embedded `![[Note#^id]]` callouts render with their standard callout styling and without outer transclusion frames or duplicate titles.
- **Link published sources safely.** Embedded callout titles link back to their published source notes, while callouts embedded from unpublished notes remain visible without broken links.
- **Preview and highlight targets.** Hovering a callout link previews the target callout, and jumping to a callout adds scroll clearance below sticky headers plus a brief target highlight.

When Callout Links detects the Digital Garden plugin in your vault, a Digital Garden section appears under Settings, then Callout Links. You can use that section so exported PDFs link callout references and embedded titles to your published site for notes marked with `dg-publish: true`.

---

## Settings

Open Settings, then Callout Links:

- **Callout types to index.** Leave this empty to index every callout type in the current folder scope, or pick specific types. The suggested types update when you change the folder scope.
- **Included folders.** Search for and select vault folders to index. Each folder includes its subfolders. Leave this empty to include the entire vault.
- **Excluded folders.** Search for folders and subfolders to skip. Exclusions take precedence over inclusions.
- **Hide callout block IDs in Live Preview.** Hide standalone block IDs attached to callouts. Place the cursor on that line to show the ID, or switch the toggle off to show every ID.
- **Clickable titles on embedded callouts.** Turn source-note navigation on or off when clicking an embedded callout's title.
- **Show where callouts are referenced.** Hovering a callout that is linked or embedded in other notes displays a floating list of every note that references it so you can jump to those notes.

## Commands

Assign shortcuts under Settings, then Hotkeys, such as `⌥ L` for insert, `⌘ L` for search, and `⌥ ⇧ E` for edit:

| Command | What it does |
| :--- | :--- |
| Insert callout reference | Links selected text to a callout, or inserts a synchronized embed when nothing is selected. |
| Search callouts | Searches all indexed callouts across your vault and jumps to the one you pick. |
| Link selected text to a callout | Links selected text to a callout without inserting embeds. |
| Insert a synchronized callout | Inserts a synchronized embed without linking selected text. |
| Edit the source of a synchronized callout at cursor | Opens the source editor for an embedded callout in the current note. |

---

## Installation

### Install from Community plugins

Open Settings, go to Community plugins, select Browse, search for Callout Links, and select Install and Enable. You can also [open the Callout Links listing](https://obsidian.md/plugins?id=callout-links).

If BRAT already tracks Callout Links, remove it from BRAT's beta plugin list to switch to stable updates through Community plugins. Your installed copy and settings stay in place.

### Beta testing with BRAT

No beta is available right now. When a beta is published on [GitHub Releases](https://github.com/koltensaccount/obsidian-callout-links/releases), use [BRAT](https://obsidian.md/plugins?id=obsidian42-brat) 1.1.0 or later to add `https://github.com/koltensaccount/obsidian-callout-links` and pick the beta version.

### Manual installation

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest stable GitHub release](https://github.com/koltensaccount/obsidian-callout-links/releases/latest).
2. Copy those files into `<your-vault>/.obsidian/plugins/callout-links/`.
3. Reload Obsidian, open Settings, go to Community plugins, and enable Callout Links.

### Vault access

Callout Links lists Markdown files to find the notes within your folder settings, then reads those notes to build its local index inside Obsidian. Opening or editing an existing embed reads its source note directly. Creating a reference may add a block ID, and editing a synchronized callout writes to the original Markdown file. The plugin sends no analytics and uses no remote indexing service.

---

## FAQ

### What happens if I disable or uninstall Callout Links?

Nothing breaks. Every link uses `[[Note#^id|word]]` and every embed uses `![[Note#^id]]`. Both are standard Obsidian Markdown, so your notes stay intact and clickable.

### What happens if I rename or move a note that contains linked callouts?

Obsidian updates standard wiki-links when you rename or move files. If you move a callout block to another note while keeping its `^block-id`, Callout Links locates and recovers the moved callout.

### Does it work with my theme or Callout Manager?

Yes. Callout Links ships no custom callout theme, so it works with default Obsidian, Callout Manager, and community themes.

### Does it work on iPad, iPhone, and Android?

Yes. Callout Links uses no desktop-only APIs and adjusts hover controls and touch targets for mobile devices.

## Feedback, ideas, and contributing

You can report issues or send pull requests through the following links:

- Share ideas and questions in [GitHub Discussions](https://github.com/koltensaccount/obsidian-callout-links/discussions).
- File bug reports and feature requests in [GitHub Issues](https://github.com/koltensaccount/obsidian-callout-links/issues).
- Read [CONTRIBUTING.md](CONTRIBUTING.md) for local setup and pull request guidelines.

## Themes shown in the demos

Callout Links works with any Obsidian theme. The demos above show two themes:

- [Mathematical Typesetting System](https://github.com/koltensaccount/obsidian-mathematical-typesetting-system) in Light mode.
- [Treatise](https://github.com/koltensaccount/obsidian-treatise) in Light and Dark modes.

## Development

Building requires Node.js 22 or newer, with zero external runtime dependencies:

```bash
npm run build        # Build main.js and styles.css from src/
npm run build:check  # Verify generated files match src/
npm test             # Run automated tests
npm run check        # Build and test
```

## License

MIT © 2026 koltensaccount
