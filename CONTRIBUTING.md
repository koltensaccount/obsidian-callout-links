# Contributing to Callout Links

Ideas, bug reports, theme compatibility notes, and pull requests are all welcome.

## Sharing Ideas or Reporting Bugs
- **Ideas & workflow questions:** Open a [GitHub Discussion](https://github.com/koltensaccount/obsidian-callout-links/discussions) or a [Feature Request](https://github.com/koltensaccount/obsidian-callout-links/issues/new?template=feature_request.md).
- **Bugs or theme quirks:** Open a [Bug Report](https://github.com/koltensaccount/obsidian-callout-links/issues/new?template=bug_report.md) with your Obsidian version, OS (desktop or mobile), active theme, and a small Markdown snippet that reproduces the issue.

## Local Development

Requires Node.js 22+ (no external npm packages to install):

```bash
git clone https://github.com/koltensaccount/obsidian-callout-links.git
cd obsidian-callout-links

# Build main.js and styles.css from src/
npm run build

# Run the automated test suite
npm test

# Verify built artifacts match src/
npm run build:check
```

## Pull Request Guidelines
- Keep PRs focused on one clear fix or improvement.
- Add or update unit tests in `tests/` when changing parsing, linking, embedding, or navigation behavior.
- Keep `main.js` mobile-safe (`isDesktopOnly: false` — no Node.js or Electron-only APIs) and theme-agnostic (use Obsidian CSS variables instead of hardcoded chrome colors).
- Run `npm run check && npm run build:check` before opening your PR.
