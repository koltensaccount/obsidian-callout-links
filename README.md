# Callout Links

![Highlighting a word in Obsidian, pressing Option+L to link it to a Group definition callout, hovering to preview, and clicking to jump to the source note](assets/demo-link-callout.gif)

Stop agonizing over whether a definition, theorem, quote, or rule deserves its own separate note. Put it in a callout inside your normal lecture or reading notes, and **Callout Links** makes it linkable, searchable, and embeddable anywhere in your vault.

- **No more "should this be its own note?"** Keep writing natural topic, lecture, and textbook notes. Any callout you create immediately behaves like a reusable, linkable building block across your whole vault, and callouts can freely link to other callouts.
- **Build master notes without retyping.** After taking notes across lectures, textbooks, and readings, assemble a single master guide or exam sheet by embedding your canonical callouts (`![[Note#^id]]`). Edit an embedded callout once and every note stays in sync.
- **Choose which callouts count.** Restrict search and linking to specific callout types or folders. Exclude templates and archives to keep them out of the results.
- **Plain Markdown, zero lock-in.** Every link (`[[Note#^id|word]]`) and embed (`![[Note#^id]]`) is standard Obsidian syntax stored offline in your vault. If you ever turn Callout Links off, everything keeps working.

---

## Link any word to a callout (even inside another callout)

Highlight a word or phrase, trigger **Insert callout reference** (e.g. `⌥ L`), and pick a callout:

- Replaces your selection with `[[Source Note#^id|your text]]` and automatically adds a clean, readable block ID (like `^def-group` or `^thm-lagrange`) to the source callout if it doesn't have one yet.
- Works inside regular paragraphs **and** inside other callouts, so definitions can link straight to earlier definitions.
- Hover any callout link for a live preview, or click it to jump directly to the source note without unfolding the callout into raw `> [!callout]` Markdown.

## Synchronized embeds you can edit from anywhere

![Hovering a synchronized Lagrange's Theorem callout embed, opening the source editor modal, editing with live preview, and saving](assets/demo-sync-embed.gif)

Run **Insert callout reference** with nothing selected to insert a synchronized callout embed (`![[Source Note#^id]]`) — ideal for pulling definitions and theorems from lecture and textbook notes into one master sheet without duplicating text.

- **Seamless display:** Embedded callouts render cleanly without bulky transclusion boxes.
- **Jump to source:** Click any embedded callout's title to open its original note (`Cmd/Ctrl+Click` opens in a new tab).
- **Edit in place or in a structured modal:** Hover and click the edit pencil (or double-click the embed) to edit the canonical source right where you're reading. Switch to the full modal editor to change callout type, fold state, title, and body with a live preview.
- **Safe against conflicts:** If the source note changed in another tab, Callout Links stops and warns you instead of overwriting newer edits.

## Search every callout in your vault

![Pressing Command+L to search callouts across the vault, filtering to Lagrange's Theorem, and jumping directly to the rendered callout](assets/demo-search-callouts.gif)

Trigger **Search callouts** (e.g. `⌘ L`) from any note to find any indexed callout by title, callout type, folder path, or body text.

- **Readable jumps in Live Preview:** Picking a result opens the note, centers the callout, and flashes a brief theme-matched highlight while keeping the callout rendered and readable instead of exploding it into raw Markdown.
- **Clean previews:** Display math renders inline inside search results and embedded images show tidy text labels so the picker stays fast and scannable.

## Digital Garden compatibility

If you publish your vault with [Obsidian Digital Garden](https://dg-docs.ole.dev/), install the companion site plugin **[garden-plugin-callout-links](https://github.com/koltensaccount/garden-plugin-callout-links)** to keep the same callout link and embed experience online:

- **Seamless whole-callout embeds:** Embedded callouts (`![[Note#^id]]`) keep their native callout styling without bulky transclusion frames or duplicate titles.
- **Clickable source titles & private-note safety:** Embedded callout titles link back to their published source notes, while callouts embedded from unpublished notes stay visible without broken links.
- **Callout hover previews & jump polish:** Hovering a callout link previews the target callout directly, and jumping to a callout adds sticky-header scroll clearance and a subtle target highlight.

When Callout Links detects the Digital Garden plugin in your vault, a **Digital Garden** section also appears in **Settings -> Callout Links** so exported PDFs can link callout references and embedded titles directly to your published site (only for notes marked with `dg-publish: true`).

---

## Settings

Open **Settings -> Callout Links**:

- **Callout types to index:** Leave empty to index every type in the current folder scope, or select specific types. The suggested types update when the folder scope changes.
- **Included folders:** Search for and select any number of vault folders. Each selection includes its subfolders. Leave empty to include the entire vault.
- **Excluded folders:** Search for folders and subfolders to skip. Exclusions take precedence over inclusions.
- **Hide generated block IDs in Live Preview:** Hide standalone callout IDs that match the plugin's type and title naming scheme. Place the cursor on that line to reveal the ID, or switch the toggle off to show every ID.
- **Clickable titles on embedded callouts:** Turn source-note navigation on or off when clicking an embedded callout's title.
- **Show where callouts are referenced:** When hovering a callout that is linked or embedded in other notes, show a subtle floating list of every note that references it so you can jump straight there.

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

### Install from Community plugins

Open **Settings → Community plugins → Browse**, search for **Callout Links**, then select **Install** and **Enable**. You can also [open the Callout Links listing](https://obsidian.md/plugins?id=callout-links).

If BRAT already tracks Callout Links, remove it from BRAT's beta plugin list to switch to stable updates through Community plugins. Your installed copy and settings stay in place.

### Beta testing with BRAT

No beta is currently available. When a beta is published on [GitHub Releases](https://github.com/koltensaccount/obsidian-callout-links/releases), use [BRAT](https://obsidian.md/plugins?id=obsidian42-brat) 1.1.0 or later to add `https://github.com/koltensaccount/obsidian-callout-links` and select the beta version.

### Manual installation
1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest stable GitHub release](https://github.com/koltensaccount/obsidian-callout-links/releases/latest).
2. Copy them into `<your-vault>/.obsidian/plugins/callout-links/`.
3. Reload Obsidian and enable **Callout Links** in **Settings -> Community plugins**.

### Vault access

Callout Links lists Markdown files to find the notes within your folder settings, then reads those notes to build its index within Obsidian. Opening or editing an existing embed can read its source note directly. Creating a reference may add a block ID, and editing a synchronized callout updates the original Markdown file. The plugin has no analytics or remote indexing service.

---

## FAQ

**What happens if I disable or uninstall Callout Links?**
Nothing breaks. Every link (`[[Note#^id|word]]`) and embed (`![[Note#^id]]`) is plain Obsidian Markdown, so your notes stay intact and clickable.

**What happens if I rename or move a note that contains linked callouts?**
Obsidian automatically updates standard wiki-links when you rename or move files. If you move a callout block to a different note while keeping its `^block-id`, Callout Links also locates and recovers the moved callout automatically.

**Does it work with my theme or Callout Manager?**
Yes. Callout Links ships no opinionated callout styling, so it works cleanly with default Obsidian, Callout Manager, and any community theme.

**Does it work on iPad, iPhone, and Android?**
Yes. Callout Links uses no desktop-only APIs and adapts hover controls and touch targets for mobile devices.

## Feedback, ideas, and contributing

Suggestions, workflow ideas, bug reports, and pull requests are very welcome:
- **Ideas & questions:** [GitHub Discussions](https://github.com/koltensaccount/obsidian-callout-links/discussions)
- **Bug reports & feature requests:** [GitHub Issues](https://github.com/koltensaccount/obsidian-callout-links/issues)
- **Contributing:** See [CONTRIBUTING.md](CONTRIBUTING.md) for local setup and PR guidelines.

## Themes shown in the demos

Callout Links is theme-agnostic and works with any Obsidian theme. The demos above use:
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
