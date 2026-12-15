'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');

function createDomNode(tagName = 'div', opts = {}) {
  const classes = new Set(String(opts.cls || '').split(/\s+/).filter(Boolean));
  const attrs = new Map(Object.entries(opts.attr || {}));
  const children = [];

  const node = {
    tagName: tagName.toUpperCase(),
    textContent: opts.text ?? '',
    value: opts.value ?? '',
    parentElement: null,
    children,
    get firstChild() {
      return children[0] || null;
    },
    get className() {
      return [...classes].join(' ');
    },
    set className(val) {
      classes.clear();
      for (const c of String(val || '').split(/\s+/).filter(Boolean)) classes.add(c);
    },
    classList: {
      add: (...c) => c.forEach(x => classes.add(x)),
      remove: (...c) => c.forEach(x => classes.delete(x)),
      contains: c => classes.has(c),
    },
    addClass: (...c) => { c.forEach(x => classes.add(x)); return node; },
    setText: t => { node.textContent = String(t ?? ''); return node; },
    empty: () => { children.length = 0; node.textContent = ''; },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: k => (attrs.has(k) ? attrs.get(k) : null),
    appendChild: child => {
      if (child.parentElement) {
        const idx = child.parentElement.children.indexOf(child);
        if (idx >= 0) child.parentElement.children.splice(idx, 1);
      }
      child.parentElement = node;
      children.push(child);
      return child;
    },
    replaceWith: replacement => {
      const parent = node.parentElement;
      if (!parent) return;
      const idx = parent.children.indexOf(node);
      if (idx >= 0) {
        parent.children[idx] = replacement;
        replacement.parentElement = parent;
      }
      node.parentElement = null;
    },
    createEl: (tag, options = {}) => {
      const child = createDomNode(tag, options);
      child.ownerDocument = node.ownerDocument;
      node.appendChild(child);
      return child;
    },
    createDiv: (options = {}) => node.createEl('div', options),
    createSpan: (options = {}) => node.createEl('span', options),
    addEventListener: () => {},
    closest: selector => {
      const parts = selector.split(',').map(s => s.trim());
      let cur = node;
      while (cur) {
        for (const sel of parts) {
          if (sel.startsWith('.') && cur.classList.contains(sel.slice(1))) return cur;
        }
        cur = cur.parentElement;
      }
      return null;
    },
    querySelector: selector => node.querySelectorAll(selector)[0] || null,
    querySelectorAll: selector => {
      const results = [];
      const walk = cur => {
        for (const ch of cur.children) {
          const hit =
            (selector === '.setting-item' && ch.classList.contains('setting-item')) ||
            (selector === '.internal-embed' && ch.classList.contains('internal-embed')) ||
            (selector === '.callout' && ch.classList.contains('callout')) ||
            (selector === 'a' && ch.tagName === 'A') ||
            (selector.includes('.callout-title-inner') && ch.classList.contains('callout-title-inner')) ||
            (selector === 'a.internal-link' && ch.tagName === 'A' && ch.classList.contains('internal-link'));
          if (hit) results.push(ch);
          walk(ch);
        }
      };
      walk(node);
      return results;
    },
  };
  return node;
}

const fakeDocument = {
  body: createDomNode('body'),
  createElement: tag => {
    const el = createDomNode(tag);
    el.ownerDocument = fakeDocument;
    return el;
  },
  querySelectorAll: () => [],
};

class FakeTFile {
  constructor(filePath) {
    this.path = filePath;
    const base = path.posix.basename(filePath);
    const dot = base.lastIndexOf('.');
    this.extension = dot >= 0 ? base.slice(dot + 1) : '';
    this.basename = dot >= 0 ? base.slice(0, dot) : base;
  }
}

class FakeSetting {
  constructor(containerEl) {
    this.settingEl = containerEl.createDiv({ cls: 'setting-item' });
    this.infoEl = this.settingEl.createDiv({ cls: 'setting-item-info' });
    this.nameEl = this.infoEl.createDiv({ cls: 'setting-item-name' });
    this.descEl = this.infoEl.createDiv({ cls: 'setting-item-description' });
    this.controlEl = this.settingEl.createDiv({ cls: 'setting-item-control' });
  }
  setName(name) { this.nameEl.setText(name); return this; }
  setDesc(desc) { this.descEl.setText(desc); return this; }
  setHeading() { this.settingEl.addClass('setting-item-heading'); return this; }
  addToggle(cb) {
    const comp = { setValue: () => comp, onChange: () => comp };
    cb(comp);
    return this;
  }
  addText(cb) {
    const inputEl = this.controlEl.createEl('input');
    const comp = { inputEl, setPlaceholder: () => comp, setValue: () => comp, onChange: () => comp };
    cb(comp);
    return this;
  }
}

const fakeObsidian = {
  Plugin: class {
    constructor(app, manifest) { this.app = app; this.manifest = manifest; }
    registerEvent() {}
    registerDomEvent() {}
    registerMarkdownPostProcessor() {}
    addSettingTab(tab) { this._settingTab = tab; }
    addCommand() {}
  },
  Keymap: { isModEvent: () => false },
  Modal: class {},
  SuggestModal: class {},
  Notice: class {},
  MarkdownView: class {},
  MarkdownRenderer: { render: async () => {} },
  Component: class { load() {} unload() {} },
  Setting: FakeSetting,
  TFile: FakeTFile,
  TFolder: class {},
  AbstractInputSuggest: class { onSelect() {} close() {} },
  setIcon: () => {},
  PluginSettingTab: class {
    constructor(app, plugin) {
      this.app = app;
      this.plugin = plugin;
      this.containerEl = createDomNode('div');
      this.containerEl.ownerDocument = fakeDocument;
    }
  },
  Platform: { isMacOS: true },
};

const prevLoad = Module._load;
const prevDoc = global.document;
global.document = fakeDocument;
Module._load = function (req, parent, isMain) {
  if (req === 'obsidian') return fakeObsidian;
  return prevLoad.call(this, req, parent, isMain);
};

const CalloutLinksPlugin = require('../main.js');

after(() => {
  Module._load = prevLoad;
  global.document = prevDoc;
});

test('Settings tab hides Digital Garden section unless digitalgarden plugin is detected', async () => {
  const makePlugin = hasDg => {
    const app = {
      plugins: hasDg
        ? {
            enabledPlugins: new Set(['digitalgarden']),
            getPlugin: id => (id === 'digitalgarden' ? { settings: { gardenBaseUrl: 'https://garden.example.com' } } : null),
          }
        : { enabledPlugins: new Set(), getPlugin: () => null },
      vault: { getMarkdownFiles: () => [], getAllFolders: () => [], on: () => ({}) },
      workspace: { on: () => ({}), onLayoutReady: () => {}, getLeavesOfType: () => [] },
    };
    const plugin = new CalloutLinksPlugin(app, { id: 'callout-links' });
    plugin.loadData = async () => ({});
    plugin.saveData = async () => {};
    return plugin;
  };

  const withoutDg = makePlugin(false);
  await withoutDg.onload();
  withoutDg._settingTab.display();
  const namesWithout = withoutDg._settingTab.containerEl
    .querySelectorAll('.setting-item')
    .map(i => i.children[0]?.children[0]?.textContent || '');
  assert.equal(namesWithout.includes('Digital Garden'), false);
  withoutDg.onunload();

  const withDg = makePlugin(true);
  await withDg.onload();
  withDg._settingTab.display();
  const namesWith = withDg._settingTab.containerEl
    .querySelectorAll('.setting-item')
    .map(i => i.children[0]?.children[0]?.textContent || '');
  assert.equal(namesWith.includes('Digital Garden'), true);
  assert.equal(namesWith.includes('Clickable Digital Garden links in exported PDFs'), true);
  withDg.onunload();
});

test('processPrintPdfLinks rewrites only dg-publish: true callout links and embed titles, never private notes', async () => {
  const publicFile = new FakeTFile('Notes/Public.md');
  const privateFile = new FakeTFile('Notes/Private.md');
  const files = new Map([
    [publicFile.path, publicFile],
    [privateFile.path, privateFile],
  ]);
  const contents = new Map([
    [publicFile.path, '> [!quote] Newton\n> Shoulders of giants.\n\n^quote-newton\n'],
    [privateFile.path, '> [!note] Secret\n> Do not leak.\n\n^note-secret\n'],
  ]);
  const frontmatters = new Map([
    [publicFile.path, { 'dg-publish': true }],
    [privateFile.path, { 'dg-publish': false }],
  ]);

  const app = {
    plugins: {
      enabledPlugins: new Set(['digitalgarden']),
      getPlugin: () => ({ settings: { gardenBaseUrl: 'https://garden.example.com', slugifyEnabled: true } }),
    },
    vault: {
      cachedRead: async f => contents.get(f.path) || '',
      getAbstractFileByPath: p => files.get(p) || null,
    },
    metadataCache: {
      getFirstLinkpathDest: linkpath => files.get(`${linkpath}.md`) || files.get(linkpath) || null,
      getFileCache: f => ({ frontmatter: frontmatters.get(f.path) }),
    },
  };

  const plugin = new CalloutLinksPlugin(app, { id: 'callout-links' });
  plugin.loadData = async () => ({});
  await plugin.loadSettings();

  const printRoot = createDomNode('div', { cls: 'print' });
  printRoot.ownerDocument = fakeDocument;

  const publicLink = printRoot.createEl('a', {
    cls: 'internal-link',
    attr: { 'data-href': 'Notes/Public#^quote-newton', href: 'Notes/Public#^quote-newton' },
    text: 'Newton',
  });
  const privateLink = printRoot.createEl('a', {
    cls: 'internal-link',
    attr: { 'data-href': 'Notes/Private#^note-secret', href: 'Notes/Private#^note-secret' },
    text: 'Secret',
  });

  const publicEmbed = printRoot.createDiv({ cls: 'internal-embed', attr: { src: 'Notes/Public#^quote-newton' } });
  const pubCallout = publicEmbed.createDiv({ cls: 'callout', attr: { 'data-callout': 'quote' } });
  const pubTitle = pubCallout.createDiv({ cls: 'callout-title' });
  pubTitle.createDiv({ cls: 'callout-title-inner', text: 'Newton' });

  const privateEmbed = printRoot.createDiv({ cls: 'internal-embed', attr: { src: 'Notes/Private#^note-secret' } });
  const privCallout = privateEmbed.createDiv({ cls: 'callout', attr: { 'data-callout': 'note' } });
  const privTitle = privCallout.createDiv({ cls: 'callout-title' });
  privTitle.createDiv({ cls: 'callout-title-inner', text: 'Secret' });

  // Embedded callout whose title already contains a nested <a> must not produce nested <a><a>
  const nestedEmbed = printRoot.createDiv({ cls: 'internal-embed', attr: { src: 'Notes/Public#^quote-newton' } });
  const nestedCallout = nestedEmbed.createDiv({ cls: 'callout', attr: { 'data-callout': 'quote' } });
  const nestedTitle = nestedCallout.createDiv({ cls: 'callout-title' });
  const nestedInner = nestedTitle.createDiv({ cls: 'callout-title-inner' });
  nestedInner.createEl('a', { attr: { href: 'https://example.com' }, text: 'Nested' });

  await plugin.processPrintPdfLinks(printRoot, { sourcePath: 'Notes/Current.md' });

  // Public inline link rewritten to live Digital Garden URL (no /notes/ prefix)
  assert.equal(publicLink.classList.contains('cl-inline-pdf-link'), true);
  assert.equal(publicLink.classList.contains('internal-link'), false);
  assert.equal(publicLink.getAttribute('href'), 'https://garden.example.com/notes/public/#quote-newton');

  // Private inline link untouched
  assert.equal(privateLink.classList.contains('internal-link'), true);
  assert.equal(privateLink.getAttribute('href'), 'Notes/Private#^note-secret');

  // Public embedded callout title becomes real <a href="...">
  const pubTitleAnchor = pubTitle.children[0];
  assert.equal(pubTitleAnchor.tagName, 'A');
  assert.equal(pubTitleAnchor.getAttribute('href'), 'https://garden.example.com/notes/public/#quote-newton');

  // Private embedded callout stays unframed (.cl-callout-embed) but title stays plain <div>
  assert.equal(privateEmbed.classList.contains('cl-callout-embed'), true);
  assert.equal(privTitle.children[0].tagName, 'DIV');

  // Nested <a> title is NOT wrapped in an outer <a>
  assert.equal(nestedTitle.children[0].tagName, 'DIV');
});

test('processPrintPdfLinks marks .cl-callout-embed and links title when post-processor runs inside an async embed', async () => {
  const sourceFile = new FakeTFile('Notes/Algebra.md');
  const files = new Map([[sourceFile.path, sourceFile]]);
  const contents = new Map([
    [sourceFile.path, '> [!definition] Variety\n> Zero locus of an ideal.\n\n^def-variety\n'],
  ]);
  const frontmatters = new Map([[sourceFile.path, { 'dg-publish': true }]]);

  const app = {
    plugins: {
      enabledPlugins: new Set(['digitalgarden']),
      getPlugin: () => ({ settings: { gardenBaseUrl: 'https://garden.example.com', slugifyEnabled: true } }),
    },
    vault: {
      cachedRead: async f => contents.get(f.path) || '',
      getAbstractFileByPath: p => files.get(p) || null,
    },
    metadataCache: {
      getFirstLinkpathDest: linkpath => files.get(`${linkpath}.md`) || files.get(linkpath) || null,
      getFileCache: f => ({ frontmatter: frontmatters.get(f.path) }),
    },
  };

  const plugin = new CalloutLinksPlugin(app, { id: 'callout-links' });
  plugin.loadData = async () => ({});
  await plugin.loadSettings();

  const printRoot = createDomNode('div', { cls: 'print' });
  printRoot.ownerDocument = fakeDocument;

  // Pass 1: outer note renders an empty .internal-embed placeholder before the target note loads
  const embedEl = printRoot.createDiv({ cls: 'internal-embed markdown-embed', attr: { src: 'Notes/Algebra#^def-variety' } });
  await plugin.processPrintPdfLinks(printRoot, { sourcePath: 'Notes/Cheat Sheet.md' });
  assert.equal(embedEl.classList.contains('cl-callout-embed'), false);

  // Pass 2: Obsidian renders the embedded callout inside .internal-embed and invokes the post-processor on the inner container
  const contentEl = embedEl.createDiv({ cls: 'markdown-embed-content' });
  const renderedEl = contentEl.createDiv({ cls: 'markdown-rendered' });
  const sectionEl = renderedEl.createDiv();
  const callout = sectionEl.createDiv({ cls: 'callout', attr: { 'data-callout': 'definition' } });
  const titleEl = callout.createDiv({ cls: 'callout-title' });
  titleEl.createDiv({ cls: 'callout-title-inner', text: 'Variety' });

  await plugin.processPrintPdfLinks(sectionEl, { sourcePath: 'Notes/Algebra.md' });

  // Outer .internal-embed must receive .cl-callout-embed so print CSS strips the embed border/frame
  assert.equal(embedEl.classList.contains('cl-callout-embed'), true);
  // Title link must still be rewritten even though Pass 2 ctx.sourcePath is the embedded file itself
  const titleAnchor = titleEl.children[0];
  assert.equal(titleAnchor.tagName, 'A');
  assert.equal(titleAnchor.getAttribute('href'), 'https://garden.example.com/notes/algebra/#def-variety');
});
