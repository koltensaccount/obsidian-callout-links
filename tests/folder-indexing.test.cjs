'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');

function createFakeEl(tagName = 'div', opts = {}) {
  const classes = new Set(String(opts.cls || '').split(/\s+/).filter(Boolean));
  const attrs = new Map(Object.entries(opts.attr || {}));
  const listeners = new Map();
  const children = [];

  const el = {
    tagName: tagName.toUpperCase(),
    value: opts.value ?? '',
    textContent: opts.text ?? '',
    placeholder: opts.placeholder ?? '',
    disabled: false,
    parentElement: null,
    style: {},
    children,
    classList: {
      add: (...c) => c.forEach(x => classes.add(x)),
      remove: (...c) => c.forEach(x => classes.delete(x)),
      contains: c => classes.has(c),
    },
    addClass: (...c) => {
      c.forEach(x => classes.add(x));
      return el;
    },
    removeClass: (...c) => {
      c.forEach(x => classes.delete(x));
      return el;
    },
    hasClass: c => classes.has(c),
    setText: t => {
      el.textContent = String(t ?? '');
      return el;
    },
    empty: () => {
      children.length = 0;
      el.textContent = '';
    },
    setAttribute: (k, v) => {
      attrs.set(k, String(v));
      if (k === 'placeholder') el.placeholder = String(v);
    },
    getAttribute: k => (attrs.has(k) ? attrs.get(k) : null),
    removeAttribute: k => attrs.delete(k),
    createEl: (tag, options = {}) => {
      const child = createFakeEl(tag, options);
      child.parentElement = el;
      children.push(child);
      return child;
    },
    createDiv: (options = {}) => el.createEl('div', options),
    createSpan: (options = {}) => el.createEl('span', options),
    addEventListener: (type, fn) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener: (type, fn) => {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent: event => {
      const ev = {
        target: el,
        preventDefault() {
          this.defaultPrevented = true;
        },
        stopPropagation() {
          this.propagationStopped = true;
        },
        ...event,
      };
      for (const fn of listeners.get(ev.type) || []) fn(ev);
      return !ev.defaultPrevented;
    },
    focus: () => {},
    closest: selector => {
      const parts = selector.split(',').map(s => s.trim());
      let cur = el;
      while (cur) {
        for (const sel of parts) {
          if (sel === 'a.internal-link[data-href*="#^"]' && cur.tagName === 'A' && cur.hasClass('internal-link') && (cur.getAttribute('data-href') || '').includes('#^')) {
            return cur;
          }
          if (sel.startsWith('.') && cur.hasClass(sel.slice(1))) return cur;
        }
        cur = cur.parentElement;
      }
      return null;
    },
    querySelectorAll: selector => {
      const results = [];
      const walk = node => {
        for (const ch of node.children) {
          if (
            (selector === '.setting-item' && ch.hasClass('setting-item')) ||
            (selector === 'textarea' && ch.tagName === 'TEXTAREA') ||
            (selector === 'input' && ch.tagName === 'INPUT') ||
            (selector === 'button' && ch.tagName === 'BUTTON') ||
            (selector === '.cl-folder-text-input' && ch.hasClass('cl-folder-text-input')) ||
            (selector === '.cl-types-suggestions-label' && ch.hasClass('cl-types-suggestions-label')) ||
            (selector === '.cl-type-suggestion' && ch.hasClass('cl-type-suggestion')) ||
            (selector === '.cl-types-suggestions-empty' && ch.hasClass('cl-types-suggestions-empty'))
          ) {
            results.push(ch);
          }
          walk(ch);
        }
      };
      walk(el);
      return results;
    },
  };
  return el;
}

const notices = [];

class FakeTFile {
  constructor(filePath) {
    this.path = filePath;
    const base = path.posix.basename(filePath);
    const dot = base.lastIndexOf('.');
    this.extension = dot >= 0 ? base.slice(dot + 1) : '';
    this.basename = dot >= 0 ? base.slice(0, dot) : base;
    this.name = base;
  }
}

class FakeTFolder {
  constructor(folderPath) {
    this.path = folderPath;
    this.name = path.posix.basename(folderPath);
  }
}

const activeInputSuggests = [];

class FakeAbstractInputSuggest {
  constructor(app, inputEl) {
    this.app = app;
    this.inputEl = inputEl;
    this.limit = 100;
    this.closed = false;
    this._onSelectCb = null;
    activeInputSuggests.push(this);
  }
  setValue(val) {
    this.inputEl.value = val;
  }
  getValue() {
    return this.inputEl.value;
  }
  onSelect(cb) {
    this._onSelectCb = cb;
    return this;
  }
  selectSuggestion(value, evt = {}) {
    if (this._onSelectCb) this._onSelectCb(value, evt);
  }
  close() {
    this.closed = true;
  }
}

class FakeMarkdownView {
  constructor(file, editor) {
    this.file = file;
    this.editor = editor;
    this.containerEl = createFakeEl('div');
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

  setName(name) {
    this.nameEl.setText(name);
    return this;
  }

  setDesc(desc) {
    this.descEl.setText(desc);
    return this;
  }

  setHeading() {
    this.settingEl.addClass('setting-item-heading');
    return this;
  }

  addTextArea(cb) {
    const inputEl = this.controlEl.createEl('textarea');
    const component = {
      inputEl,
      setValue: v => {
        inputEl.value = v ?? '';
        return component;
      },
      setPlaceholder: p => {
        inputEl.setAttribute('placeholder', p);
        return component;
      },
      onChange: handler => {
        inputEl.addEventListener('input', () => handler(inputEl.value));
        return component;
      },
    };
    cb(component);
    return this;
  }

  addToggle(cb) {
    const inputEl = this.controlEl.createEl('input', { attr: { type: 'checkbox' } });
    const component = {
      setValue: () => component,
      onChange: () => component,
    };
    cb(component);
    return this;
  }
}

const fakeObsidian = {
  Plugin: class {
    constructor(app, manifest) {
      this.app = app;
      this.manifest = manifest;
    }
    registerEvent() {}
    registerDomEvent() {}
    registerMarkdownPostProcessor() {}
    addSettingTab(tab) {
      this._settingTab = tab;
    }
    addCommand() {}
    addChild() {}
  },
  Keymap: { isModEvent: () => false },
  Modal: class {
    constructor(app) {
      this.app = app;
    }
  },
  SuggestModal: class {
    constructor(app) {
      this.app = app;
    }
    setPlaceholder() {}
  },
  Notice: class {
    constructor(msg) {
      notices.push(String(msg));
    }
  },
  MarkdownView: FakeMarkdownView,
  MarkdownRenderer: { render: async () => {} },
  Component: class {
    load() {}
    unload() {}
  },
  Setting: FakeSetting,
  TFile: FakeTFile,
  TFolder: FakeTFolder,
  AbstractInputSuggest: FakeAbstractInputSuggest,
  setIcon: () => {},
  PluginSettingTab: class {
    constructor(app, plugin) {
      this.app = app;
      this.plugin = plugin;
      this.containerEl = createFakeEl('div');
    }
    display() {}
    hide() {}
  },
  Platform: { isMacOS: true },
};

const prevHTMLElement = global.HTMLElement;
const prevDocument = global.document;
const prevNode = global.Node;
const prevLoad = Module._load;
global.HTMLElement = function FakeHTMLElement() {};
global.Node = function FakeNode() {};
global.document = {
  body: createFakeEl('body'),
  querySelectorAll: () => [],
};
Module._load = function (request, parent, isMain) {
  if (request === 'obsidian') return fakeObsidian;
  return prevLoad.call(this, request, parent, isMain);
};

const CalloutLinksPlugin = require('../main.js');

after(() => {
  Module._load = prevLoad;
  global.HTMLElement = prevHTMLElement;
  global.document = prevDocument;
  global.Node = prevNode;
});

function createHarness(filesMap, initialData = {}) {
  const files = new Map();
  const contents = new Map();
  for (const [filePath, body] of Object.entries(filesMap)) {
    files.set(filePath, new FakeTFile(filePath));
    contents.set(filePath, body);
  }

  let savedData = { ...initialData };
  let activeFilePath = null;
  let leaves = [];
  let cachedReads = 0;
  let processCalls = 0;

  const getAllFolders = (includeRoot = false) => {
    const folderPaths = new Set();
    for (const filePath of files.keys()) {
      const parts = filePath.split('/');
      parts.pop();
      let acc = '';
      for (const seg of parts) {
        acc = acc ? `${acc}/${seg}` : seg;
        folderPaths.add(acc);
      }
    }
    const folders = [...folderPaths].sort().map(p => new FakeTFolder(p));
    if (includeRoot) folders.unshift(new FakeTFolder('/'));
    return folders;
  };

  const app = {
    vault: {
      getMarkdownFiles: () => [...files.values()],
      getAllFolders,
      getAllLoadedFiles: () => [...files.values(), ...getAllFolders(true)],
      getAbstractFileByPath: p => files.get(p) || null,
      cachedRead: async file => {
        cachedReads++;
        return contents.get(file.path) ?? '';
      },
      process: async (file, updater) => {
        processCalls++;
        const next = updater(contents.get(file.path) ?? '');
        contents.set(file.path, next);
        return next;
      },
      on: () => ({}),
    },
    workspace: {
      getActiveFile: () => (activeFilePath ? files.get(activeFilePath) || null : null),
      getActiveViewOfType: () => leaves.find(l => l.view?.file?.path === activeFilePath)?.view || null,
      getLeavesOfType: () => leaves,
      on: () => ({}),
      onLayoutReady: () => {},
      trigger: () => {},
      getLeaf: () => ({ openFile: async () => {} }),
    },
    metadataCache: {
      getFirstLinkpathDest: linkpath => {
        const clean = String(linkpath || '').replace(/\.md$/i, '');
        return files.get(`${clean}.md`) || files.get(linkpath) || null;
      },
      getFileCache: () => null,
      fileToLinktext: f => f.path.replace(/\.md$/i, ''),
      resolvedLinks: {},
    },
  };

  const plugin = new CalloutLinksPlugin(app, { id: 'callout-links', name: 'Callout Links' });
  plugin.loadData = async () => ({ ...savedData });
  plugin.saveData = async data => {
    savedData = { ...data };
  };
  plugin.environments = new Map();
  plugin.recoveredEmbeds = new Map();
  plugin.embedSources = new WeakMap();
  plugin.embedTitleDetachers = new WeakMap();
  plugin.titleDetachers = new Set();
  plugin.embedCleanups = new Map();
  plugin.indexReady = false;
  plugin._indexGen = 0;
  plugin._reindexTimer = null;

  return {
    app,
    plugin,
    files,
    contents,
    getSavedData: () => savedData,
    getCachedReads: () => cachedReads,
    resetCachedReads: () => {
      cachedReads = 0;
    },
    getProcessCalls: () => processCalls,
    setActiveView: (filePath, editorText = null) => {
      activeFilePath = filePath;
      const file = files.get(filePath);
      const editor = {
        getValue: () => (editorText !== null ? editorText : contents.get(filePath) ?? ''),
      };
      leaves = [{ view: new FakeMarkdownView(file, editor) }];
    },
    addFile: (filePath, body) => {
      const f = new FakeTFile(filePath);
      files.set(filePath, f);
      contents.set(filePath, body);
      return f;
    },
    renameFile: (oldPath, newPath) => {
      const f = files.get(oldPath);
      const body = contents.get(oldPath);
      files.delete(oldPath);
      contents.delete(oldPath);
      const next = new FakeTFile(newPath);
      files.set(newPath, next);
      contents.set(newPath, body);
      return { oldPath, file: next };
    },
  };
}

const sampleVault = {
  'Root.md': '> [!note] Root Note\n> At vault root.\n',
  'Notes/Algebra.md': '> [!definition] Group\n> A set with an associative binary operation.\n\n^def-group\n',
  'Notes/Sub/Topology.md': '> [!theorem] Compactness\n> Closed subsets.\n',
  'Notes-Archive/Old.md': '> [!definition] Legacy\n> Should not collide with Notes.\n\n^def-legacy\n',
  'Templates/Theorem.md': '> [!example] Template Box\n> Boilerplate.\n',
  'Archive/2025/Linear.md': '> [!lemma] Rank Nullity\n> Dim.\n\n^lem-rank\n',
  'Daily Notes/2026-12-03.md': '> [!todo] Review\n> Today.\n',
};

test('folder settings default to empty strings and index the entire vault', async () => {
  const h = createHarness(sampleVault);
  await h.plugin.loadSettings();
  assert.equal(h.plugin.settings.includedFolders, '');
  assert.equal(h.plugin.settings.excludedFolders, '');

  const items = await h.plugin.getEnvironments();
  assert.equal(items.length, 7);
});

test('upgrading settings and saving the ID visibility preference preserves existing settings and notes', async () => {
  const oldSettings = {
    calloutTypes: 'definition',
    includedFolders: 'Notes',
    excludedFolders: 'Notes/Archive',
    enableTitleLinks: false,
    showCalloutReferences: false,
  };
  const h = createHarness(sampleVault, oldSettings);
  await h.plugin.loadSettings();
  assert.deepEqual(h.plugin.settings, {
    ...oldSettings,
    hideGeneratedBlockIds: true,
    enableDigitalGardenPdfLinks: true,
    digitalGardenBaseUrl: '',
  });
  h.plugin.settings.hideGeneratedBlockIds = false;
  await h.plugin.saveSettings();
  await h.plugin.loadSettings();
  assert.deepEqual(h.plugin.settings, {
    ...oldSettings,
    hideGeneratedBlockIds: false,
    enableDigitalGardenPdfLinks: true,
    digitalGardenBaseUrl: '',
  });
  assert.deepEqual(Object.fromEntries(h.contents), sampleVault);
  assert.equal(h.getProcessCalls(), 0);
});

test('includedFolders restricts index without sibling prefix collision and updates discoveredTypes', async () => {
  const h = createHarness(sampleVault, {
    includedFolders: '  /Notes/ \n\n\\Archive\\2025\\',
    excludedFolders: '',
  });
  await h.plugin.loadSettings();
  await h.plugin.buildInitialIndex();

  const indexedPaths = [...h.plugin.environments.keys()].sort();
  assert.deepEqual(indexedPaths, [
    'Archive/2025/Linear.md',
    'Notes/Algebra.md',
    'Notes/Sub/Topology.md',
  ]);
  // Notes-Archive/Old.md, Templates/Theorem.md, Daily Notes, Root.md must not even be read
  assert.equal(h.getCachedReads(), 3);
  assert.deepEqual([...h.plugin.discoveredTypes].sort(), ['definition', 'lemma', 'theorem']);
});

test('excludedFolders skips matching subtrees and always overrides includedFolders', async () => {
  const h = createHarness(sampleVault, {
    includedFolders: 'Notes\nArchive',
    excludedFolders: 'Notes/Sub/\nArchive\nTemplates',
  });
  await h.plugin.loadSettings();
  await h.plugin.buildInitialIndex();

  const indexedPaths = [...h.plugin.environments.keys()].sort();
  assert.deepEqual(indexedPaths, ['Notes/Algebra.md']);
});

test('getEnvironments avoids redundant full scans when filters legitimately match zero notes and skips excluded active files', async () => {
  const h = createHarness(sampleVault, {
    includedFolders: 'NonExistentFolder',
    excludedFolders: '',
  });
  await h.plugin.loadSettings();
  await h.plugin.buildInitialIndex();
  assert.equal(h.plugin.indexReady, true);
  assert.equal(h.plugin.environments.size, 0);

  h.setActiveView('Daily Notes/2026-12-03.md');
  h.resetCachedReads();
  const items = await h.plugin.getEnvironments();
  assert.deepEqual(items, []);
  assert.equal(h.getCachedReads(), 0);
  assert.equal(h.plugin.environments.has('Daily Notes/2026-12-03.md'), false);
});

test('scheduleReindex invalidates stale cache immediately before debounce completes', async () => {
  const h = createHarness(sampleVault);
  await h.plugin.loadSettings();
  await h.plugin.buildInitialIndex();
  assert.equal(h.plugin.environments.has('Templates/Theorem.md'), true);

  h.plugin.settings.excludedFolders = 'Templates\nDaily Notes\nArchive';
  h.plugin.scheduleReindex();
  assert.equal(h.plugin.indexReady, false);

  try {
    // Calling getEnvironments immediately (before 350ms timer) must flush & return filtered results
    const items = await h.plugin.getEnvironments();
    assert.equal(items.some(i => i.filePath.startsWith('Templates/')), false);
    assert.equal(items.some(i => i.filePath.startsWith('Daily Notes/')), false);
    assert.equal(items.some(i => i.filePath.startsWith('Archive/')), false);
    assert.equal(items.some(i => i.filePath === 'Notes/Algebra.md'), true);
  } finally {
    h.plugin.onunload();
  }
});

test('updateFileIndex drops entries moved into excluded folders and indexes files moved into included folders', async () => {
  const h = createHarness(sampleVault, {
    includedFolders: 'Notes',
    excludedFolders: 'Notes/Sub',
  });
  await h.plugin.loadSettings();
  await h.plugin.buildInitialIndex();
  assert.equal(h.plugin.environments.has('Notes/Algebra.md'), true);

  // Move Algebra.md into excluded Notes/Sub
  const movedOut = h.renameFile('Notes/Algebra.md', 'Notes/Sub/Algebra.md');
  h.plugin.environments.delete(movedOut.oldPath);
  await h.plugin.updateFileIndex(movedOut.file);
  assert.equal(h.plugin.environments.has('Notes/Algebra.md'), false);
  assert.equal(h.plugin.environments.has('Notes/Sub/Algebra.md'), false);

  // Move it back into Notes/
  const movedIn = h.renameFile('Notes/Sub/Algebra.md', 'Notes/Algebra.md');
  h.plugin.environments.delete(movedIn.oldPath);
  const restored = await h.plugin.updateFileIndex(movedIn.file);
  assert.equal(restored.length, 1);
  assert.equal(h.plugin.environments.has('Notes/Algebra.md'), true);
});

test('existing links and embeds to excluded files behave gracefully without leaking into search index', async () => {
  notices.length = 0;
  const h = createHarness(sampleVault, {
    includedFolders: '',
    excludedFolders: 'Archive\nNotes-Archive',
  });
  await h.plugin.loadSettings();
  await h.plugin.buildInitialIndex();

  assert.equal(h.plugin.environments.has('Archive/2025/Linear.md'), false);

  // 1. Existing embed pointing to an excluded file can still be resolved for editing on-demand
  const editable = await h.plugin.resolveEditableCallout(
    { path: 'Archive/2025/Linear', id: 'lem-rank' },
    'Notes/Algebra.md'
  );
  assert.ok(editable);
  assert.equal(editable.file.path, 'Archive/2025/Linear.md');
  assert.equal(editable.id, 'lem-rank');
  // Must NOT leak excluded file into the vault search index
  assert.equal(h.plugin.environments.has('Archive/2025/Linear.md'), false);

  // 2. Saving an edit to that existing embed preserves exclusion from search index
  await h.plugin.saveEditedCallout(
    editable.file,
    editable,
    '> [!lemma] Rank Nullity\n> Updated body.'
  );
  assert.equal(h.getProcessCalls(), 1);
  assert.equal(h.plugin.environments.has('Archive/2025/Linear.md'), false);
  assert.match(h.contents.get('Archive/2025/Linear.md'), /Updated body\./);

  // 3. Clicking a Reading View link to an excluded file lets Obsidian handle it natively without preventDefault
  const anchor = createFakeEl('a', {
    cls: 'internal-link',
    attr: { 'data-href': 'Archive/2025/Linear#^lem-rank' },
  });
  Object.setPrototypeOf(anchor, global.HTMLElement.prototype);
  let prevented = false;
  h.plugin.handleCalloutLinkClick({
    button: 0,
    defaultPrevented: false,
    target: anchor,
    preventDefault: () => {
      prevented = true;
    },
    stopPropagation: () => {},
  });
  assert.equal(prevented, false);

  // 4. Missing block ID fails gracefully with a Notice
  const missing = await h.plugin.resolveEditableCallout(
    { path: 'Archive/2025/Linear', id: 'does-not-exist' },
    'Notes/Algebra.md'
  );
  assert.equal(missing, null);
  assert.match(notices.at(-1) || '', /Could not find/);
});

test('Settings tab renders searchable multi-folder pickers and live-updates discovered callout types and copy', async () => {
  activeInputSuggests.length = 0;
  const h = createHarness(sampleVault);
  await h.plugin.loadSettings();
  await h.plugin.onload();
  await h.plugin.buildInitialIndex();
  const tab = h.plugin._settingTab;
  assert.ok(tab, 'Expected plugin.onload() to register CalloutLinksSettingTab');
  tab.display();

  try {
    const items = tab.containerEl.querySelectorAll('.setting-item');
    const names = items.map(item => item.children[0]?.children[0]?.textContent || '');
    assert.equal(names.includes('Indexing'), true);
    assert.equal(names.includes('Behavior'), true);
    assert.equal(names.includes('Included folders'), true);
    assert.equal(names.includes('Excluded folders'), true);

    // Zero em dashes in setting labels or descriptions
    for (const item of items) {
      const text = (item.children[0]?.children[0]?.textContent || '') + ' ' + (item.children[0]?.children[1]?.textContent || '');
      assert.equal(text.includes('\u2014'), false, `Found em dash in setting copy: ${text}`);
    }

    // Before folder filters: label says "In your vault:" and includes template/daily callout types
    const initialLabel = tab.containerEl.querySelectorAll('.cl-types-suggestions-label')[0];
    assert.equal(initialLabel?.textContent, 'In your vault:');
    const initialPills = tab.containerEl.querySelectorAll('.cl-type-suggestion').map(b => b.textContent);
    assert.equal(initialPills.includes('example'), true);
    assert.equal(initialPills.includes('todo'), true);

    // Folder inputs have iPadOS/mobile safe attributes and live FolderInputSuggest attached
    const folderInputs = tab.containerEl.querySelectorAll('.cl-folder-text-input');
    assert.equal(folderInputs.length, 2);
    for (const inp of folderInputs) {
      assert.equal(inp.getAttribute('spellcheck'), 'false');
      assert.equal(inp.getAttribute('autocapitalize'), 'off');
      assert.equal(inp.getAttribute('autocorrect'), 'off');
      assert.equal(inp.getAttribute('autocomplete'), 'off');
    }

    assert.equal(activeInputSuggests.length, 2);
    const includeSuggest = activeInputSuggests[0];
    const excludeSuggest = activeInputSuggests[1];

    // Autocomplete searches vault folders and allows picking multiple folders
    assert.deepEqual(includeSuggest.getSuggestions('sub'), ['Notes/Sub']);
    includeSuggest.selectSuggestion('Notes');
    await Promise.all([h.plugin.ensureIndexReady(), h.plugin._settingsSave]);
    assert.equal(h.getSavedData().includedFolders, 'Notes');

    // Re-rendered include suggest should now exclude already-selected "Notes"
    const nextIncludeSuggest = activeInputSuggests.find(s => !s.closed && s.inputEl.getAttribute('aria-label')?.includes('Included'));
    assert.ok(nextIncludeSuggest);
    assert.equal(nextIncludeSuggest.getSuggestions('Notes').includes('Notes'), false);

    // Live-updated "Callout types to index" description, label, and pills (only definition & theorem in Notes/)
    const typesDesc = items.find(i => i.children[0]?.children[0]?.textContent === 'Callout types to index')?.children[0]?.children[1]?.textContent || '';
    assert.match(typesDesc, /indexed folders/);
    const updatedLabel = tab.containerEl.querySelectorAll('.cl-types-suggestions-label')[0];
    assert.equal(updatedLabel?.textContent, 'In indexed folders:');
    const updatedPills = tab.containerEl.querySelectorAll('.cl-type-suggestion').map(b => b.textContent);
    assert.deepEqual(updatedPills, ['definition', 'theorem']);

    // Also add an excluded subfolder via autocomplete -> theorem disappears live!
    excludeSuggest.selectSuggestion('Notes/Sub');
    await Promise.all([h.plugin.ensureIndexReady(), h.plugin._settingsSave]);
    assert.equal(h.getSavedData().excludedFolders, 'Notes/Sub');
    const pillsAfterExclude = tab.containerEl.querySelectorAll('.cl-type-suggestion').map(b => b.textContent);
    assert.deepEqual(pillsAfterExclude, ['definition']);

    // Custom non-existent folder path can still be added via Enter
    const currentExcludeInput = tab.containerEl.querySelectorAll('.cl-folder-text-input')[1];
    currentExcludeInput.value = '  /Future/Drafts/ ';
    currentExcludeInput.dispatchEvent({ type: 'keydown', key: 'Enter' });
    await Promise.all([h.plugin.ensureIndexReady(), h.plugin._settingsSave]);
    assert.equal(h.getSavedData().excludedFolders, 'Notes/Sub\nFuture/Drafts');

    // Closing Settings closes active suggests cleanly
    tab.hide();
    assert.equal(activeInputSuggests.every(s => s.closed), true);
  } finally {
    h.plugin.onunload();
  }
});

test('resolveCallout and resolveEditableCallout do not hijack excluded files on block ID collisions', async () => {
  notices.length = 0;
  const h = createHarness(
    {
      ...sampleVault,
      'Notes/Collision.md': '> [!definition] Colliding Definition\n> Same block id in an indexed note.\n\n^lem-rank\n',
    },
    {
      calloutTypes: 'definition',
      excludedFolders: 'Archive',
    }
  );
  await h.plugin.loadSettings();
  await h.plugin.buildInitialIndex();
  assert.equal(h.plugin.environments.get('Notes/Collision.md')?.[0]?.id, 'lem-rank');

  // Test both cold cache (null) and populated cache claiming ^lem-rank still lives in Archive/2025/Linear.md
  for (const cacheValue of [null, { blocks: { 'lem-rank': {} } }]) {
    h.app.metadataCache.getFileCache = () => cacheValue;

    // Clicking link to excluded Archive/2025/Linear#^lem-rank must NOT hijack to Notes/Collision.md
    assert.equal(
      h.plugin.resolveCallout({ path: 'Archive/2025/Linear', id: 'lem-rank' }, 'Notes/Algebra.md'),
      null
    );
    const anchor = createFakeEl('a', {
      cls: 'internal-link',
      attr: { 'data-href': 'Archive/2025/Linear#^lem-rank' },
    });
    Object.setPrototypeOf(anchor, global.HTMLElement.prototype);
    let prevented = false;
    h.plugin.handleCalloutLinkClick({
      button: 0,
      defaultPrevented: false,
      target: anchor,
      preventDefault: () => {
        prevented = true;
      },
      stopPropagation: () => {},
    });
    assert.equal(prevented, false);

    // Even when calloutTypes filters out [!lemma] in Archive/2025/Linear.md, editing it must NOT hijack Notes/Collision.md
    const editable = await h.plugin.resolveEditableCallout(
      { path: 'Archive/2025/Linear', id: 'lem-rank' },
      'Notes/Algebra.md'
    );
    assert.equal(editable, null);
  }
});

test('ensureIndexReady retries when an in-flight buildInitialIndex is invalidated mid-scan', async () => {
  const h = createHarness(sampleVault);
  await h.plugin.loadSettings();

  let releaseFirstRead;
  const firstReadGate = new Promise(r => {
    releaseFirstRead = r;
  });
  let pausedOnce = false;
  const origCachedRead = h.app.vault.cachedRead;
  h.app.vault.cachedRead = async file => {
    if (!pausedOnce && file.path === 'Templates/Theorem.md') {
      pausedOnce = true;
      await firstReadGate;
    }
    return origCachedRead(file);
  };

  try {
    const waitingEnvs = h.plugin.getEnvironments();
    await new Promise(r => setTimeout(r, 10));
    h.plugin.settings.excludedFolders = 'Templates';
    h.plugin.invalidateIndex();
    releaseFirstRead();

    const items = await waitingEnvs;
    assert.equal(h.plugin.indexReady, true);
    assert.equal(items.some(i => i.filePath.startsWith('Templates/')), false);
    assert.equal(items.some(i => i.filePath === 'Notes/Algebra.md'), true);
  } finally {
    h.plugin.onunload();
  }
});

test('buildInitialIndex skips files deleted or moved out mid-read', async () => {
  const h = createHarness(sampleVault);
  await h.plugin.loadSettings();

  let releaseRead;
  const gate = new Promise(r => {
    releaseRead = r;
  });
  const origCachedRead = h.app.vault.cachedRead;
  h.app.vault.cachedRead = async file => {
    if (file.path === 'Notes/Algebra.md') {
      await gate;
    }
    return origCachedRead(file);
  };

  const building = h.plugin.buildInitialIndex();
  await new Promise(r => setTimeout(r, 10));
  // Move Notes/Algebra.md into excluded Archive while cachedRead is paused
  h.renameFile('Notes/Algebra.md', 'Archive/MovedAlgebra.md');
  h.plugin.settings.excludedFolders = 'Archive';
  releaseRead();
  await building;

  assert.equal(h.plugin.environments.has('Notes/Algebra.md'), false);
  assert.equal(h.plugin.environments.has('Archive/MovedAlgebra.md'), false);
});

test('an active file refresh cannot return the previous folder scope', async () => {
  const h = createHarness(sampleVault);
  await h.plugin.loadSettings();
  await h.plugin.buildInitialIndex();
  h.setActiveView('Notes/Algebra.md');
  const refresh = h.plugin.updateFileIndex.bind(h.plugin);
  h.plugin.updateFileIndex = file => {
    h.plugin.updateFileIndex = refresh;
    h.plugin.settings.excludedFolders = 'Templates';
    h.plugin.invalidateIndex();
    return refresh(file);
  };

  const items = await h.plugin.getEnvironments();
  assert.equal(items.some(item => item.filePath.startsWith('Templates/')), false);
  assert.equal(items.some(item => item.filePath.startsWith('Notes/')), true);
});

test('a file update during a full scan replaces the staged callouts and discovered types', async () => {
  const h = createHarness(sampleVault, { includedFolders: 'Notes' });
  await h.plugin.loadSettings();
  const originalRead = h.app.vault.cachedRead;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  h.app.vault.cachedRead = async file => {
    const snapshot = await originalRead(file);
    if (file.path === 'Notes/Sub/Topology.md') await gate;
    return snapshot;
  };
  const building = h.plugin.buildInitialIndex();
  h.app.vault.cachedRead = originalRead;
  h.contents.set('Notes/Sub/Topology.md', '> [!proof] Updated proof\n');
  await h.plugin.updateFileIndex(h.files.get('Notes/Sub/Topology.md'));
  release();
  await building;

  assert.deepEqual([...h.plugin.discoveredTypes].sort(), ['definition', 'proof']);
  assert.equal(h.plugin.environments.get('Notes/Sub/Topology.md')[0].title, 'Updated proof');
  h.contents.set('Notes/Sub/Topology.md', 'No callouts here.\n');
  await h.plugin.updateFileIndex(h.files.get('Notes/Sub/Topology.md'));
  assert.deepEqual([...h.plugin.discoveredTypes], ['definition']);
});

test('an incremental read cannot overwrite a newer file update or folder index', async () => {
  const path = 'Notes/Algebra.md';
  const h = createHarness({ [path]: '> [!note] Old text\n' });
  await h.plugin.loadSettings();
  await h.plugin.buildInitialIndex();
  const file = h.files.get(path);
  const originalRead = h.app.vault.cachedRead;

  for (const rebuild of [false, true]) {
    h.contents.set(path, '> [!note] Old text\n');
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    h.app.vault.cachedRead = async fileToRead => {
      const snapshot = await originalRead(fileToRead);
      await gate;
      return snapshot;
    };
    const older = h.plugin.updateFileIndex(file);
    h.app.vault.cachedRead = originalRead;
    h.contents.set(path, '> [!proof] New text\n');

    if (rebuild) {
      h.plugin.settings.includedFolders = 'Notes';
      h.plugin.scheduleReindex(100);
      await h.plugin.ensureIndexReady();
    } else {
      await h.plugin.updateFileIndex(file);
    }
    release();
    await older;

    assert.deepEqual([...h.plugin.discoveredTypes], ['proof']);
    assert.equal(h.plugin.environments.get(path)[0].title, 'New text');
  }
});

test('folder changes coalesce and superseded scans stop at their in-flight reads', async () => {
  const files = Object.fromEntries(Array.from({ length: 80 }, (_, index) => [
    `Folder${index % 2}/Note${index}.md`, '> [!note] Callout\n',
  ]));
  const h = createHarness(files);
  await h.plugin.loadSettings();
  const originalRead = h.app.vault.cachedRead;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  h.app.vault.cachedRead = async file => {
    const snapshot = await originalRead(file);
    await gate;
    return snapshot;
  };

  const obsolete = h.plugin.buildInitialIndex();
  assert.equal(h.getCachedReads(), 8);
  for (const folder of ['Folder1', 'Folder0', 'Folder1']) {
    h.plugin.settings.includedFolders = folder;
    h.plugin.scheduleReindex(100);
  }
  const latest = h.plugin.ensureIndexReady();
  await Promise.resolve();
  assert.equal(h.getCachedReads(), 8);
  release();
  assert.equal(await obsolete, 'superseded');
  assert.equal(await latest, true);
  assert.equal(h.getCachedReads(), 48);
  assert.equal(h.plugin.environments.size, 40);
  assert.ok([...h.plugin.environments.keys()].every(path => path.startsWith('Folder1/')));
});

test('excluded embeds share the source read and schedule one recovery frame', async () => {
  const h = createHarness(sampleVault, { excludedFolders: 'Archive' });
  await h.plugin.loadSettings();
  const file = h.files.get('Archive/2025/Linear.md');
  const previousFrame = global.requestAnimationFrame;
  const frames = [];
  global.requestAnimationFrame = callback => frames.push(callback);
  try {
    const lookups = Array.from({ length: 100 }, () => h.plugin.lookupExcludedEmbed(
      { isConnected: true }, 'Archive/2025/Linear#^lem-rank', file, 'lem-rank'
    ));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(h.getCachedReads(), 1);
    assert.equal(frames.length, 1);
    assert.ok(lookups.every(lookup => lookup.ready && lookup.matches[0].id === 'lem-rank'));
  } finally {
    global.requestAnimationFrame = previousFrame;
  }
});

test('an excluded source without block metadata can recover a moved callout for editing', async () => {
  const h = createHarness({
    'Archive/Old.md': 'No anchors here.\n',
    'Notes/New.md': '> [!proof] Moved proof\n\n^moved-proof\n',
  }, { excludedFolders: 'Archive' });
  h.app.metadataCache.getFileCache = () => ({});
  await h.plugin.loadSettings();

  const target = await h.plugin.resolveEditableCallout({
    path: 'Archive/Old',
    id: 'moved-proof',
  }, 'Notes/New.md');

  assert.equal(target?.file.path, 'Notes/New.md');
  assert.equal(h.plugin.environments.has('Archive/Old.md'), false);
});

test('adding folder chip via Enter when no suggestions match does not collide with pending reindex or type chips', async () => {
  activeInputSuggests.length = 0;
  const h = createHarness(sampleVault);
  await h.plugin.loadSettings();
  await h.plugin.onload();
  await h.plugin.buildInitialIndex();
  const tab = h.plugin._settingTab;
  tab.display();

  try {
    // Enter on a partial query that HAS vault folder matches must NOT commit the raw fragment
    const excludeInput = tab.containerEl.querySelectorAll('.cl-folder-text-input')[1];
    excludeInput.value = 'temp';
    excludeInput.dispatchEvent({ type: 'keydown', key: 'Enter' });
    await Promise.all([h.plugin.ensureIndexReady(), h.plugin._settingsSave]);
    assert.equal(h.getSavedData().excludedFolders || '', '');

    // Picking a folder that yields zero callouts updates the empty-state message live
    const includeInput = tab.containerEl.querySelectorAll('.cl-folder-text-input')[0];
    includeInput.value = 'NonExistentFolder';
    includeInput.dispatchEvent({ type: 'keydown', key: 'Enter' });
    await Promise.all([h.plugin.ensureIndexReady(), h.plugin._settingsSave]);
    assert.equal(h.getSavedData().includedFolders, 'NonExistentFolder');
    const emptyMsg = tab.containerEl.querySelectorAll('.cl-types-suggestions-empty')[0];
    assert.equal(emptyMsg?.textContent, 'No callouts found in indexed folders.');

    // Removing the last chip via Backspace restores "In your vault:" and all vault types
    const nextIncludeInput = tab.containerEl.querySelectorAll('.cl-folder-text-input')[0];
    nextIncludeInput.value = '';
    nextIncludeInput.dispatchEvent({ type: 'keydown', key: 'Backspace' });
    await Promise.all([h.plugin.ensureIndexReady(), h.plugin._settingsSave]);
    assert.equal(h.getSavedData().includedFolders, '');
    assert.equal(tab.containerEl.querySelectorAll('.cl-types-suggestions-label')[0]?.textContent, 'In your vault:');
  } finally {
    h.plugin.onunload();
  }
});

test('getEmptyIndexNotice distinguishes type, folder, combined, and empty vault filters', async () => {
  const h = createHarness({});
  await h.plugin.loadSettings();
  assert.equal(h.plugin.getEmptyIndexNotice(), 'No callouts found in vault.');

  h.plugin.settings.calloutTypes = 'definition';
  assert.equal(h.plugin.getEmptyIndexNotice(), 'No callouts found matching your current callout type filter.');

  h.plugin.settings.calloutTypes = '';
  h.plugin.settings.excludedFolders = 'Templates';
  assert.equal(h.plugin.getEmptyIndexNotice(), 'No callouts found matching your current folder filters.');

  h.plugin.settings.calloutTypes = 'definition';
  assert.equal(h.plugin.getEmptyIndexNotice(), 'No callouts found matching your current type and folder filters.');
});
