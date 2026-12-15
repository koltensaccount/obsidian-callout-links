'use strict';

const {
  Plugin,
  Keymap,
  Modal,
  SuggestModal,
  Notice,
  MarkdownView,
  MarkdownRenderer,
  Component,
  Setting,
  TFile,
  TFolder,
  AbstractInputSuggest,
  editorLivePreviewField,
  setIcon,
  PluginSettingTab,
  Platform,
} = require('obsidian');

class EnvironmentPicker extends SuggestModal {
  constructor(app, items, choose, placeholder = 'Search callouts…', activeFilePath = '') {
    super(app);
    this.items = items;
    this.choose = choose;
    this.activeFilePath = activeFilePath || '';
    this.previewComponent = new Component();
    this.previewComponent.load();
    this.setPlaceholder(placeholder);
    this.limit = 100;
  }

  getSuggestions(query) {
    const pieces = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    if (!pieces.length) {
      if (!this.activeFilePath) return this.items.slice(0, 100);
      const currentNote = [];
      const otherNotes = [];
      for (const item of this.items) {
        if (item.filePath === this.activeFilePath) currentNote.push(item);
        else otherNotes.push(item);
      }
      return [...currentNote, ...otherNotes].slice(0, 100);
    }
    const results = this.items.filter(item => {
      const idToken = item.id ? `${item.id} ^${item.id}` : '';
      const haystack = `${item.title} ${item.type} ${item.filePath} ${idToken} ${item.body || ''}`.toLowerCase();
      return pieces.every(p => haystack.includes(p));
    });

    const needle = query.toLowerCase().trim();
    return results.sort((a, b) => {
      const aTitle = a.title.toLowerCase();
      const bTitle = b.title.toLowerCase();
      const aRank = aTitle === needle ? 0 : aTitle.startsWith(needle) ? 1 : 2;
      const bRank = bTitle === needle ? 0 : bTitle.startsWith(needle) ? 1 : 2;
      if (aRank !== bRank) return aRank - bRank;
      const aLocal = this.activeFilePath && a.filePath === this.activeFilePath ? 0 : 1;
      const bLocal = this.activeFilePath && b.filePath === this.activeFilePath ? 0 : 1;
      if (aLocal !== bLocal) return aLocal - bLocal;
      const titleCmp = aTitle.localeCompare(bTitle);
      if (titleCmp !== 0) return titleCmp;
      return a.filePath.localeCompare(b.filePath);
    }).slice(0, 100);
  }

  renderSuggestion(item, el) {
    el.empty();
    el.addClass('cl-suggestion-item');

    const topRow = el.createDiv({ cls: 'cl-suggestion-header' });
    const titleEl = topRow.createSpan({ cls: 'cl-suggestion-title' });
    void MarkdownRenderer.render(this.app, item.title, titleEl, item.filePath, this.previewComponent);

    const formattedType = item.type ? (item.type.charAt(0).toUpperCase() + item.type.slice(1).toLowerCase()) : '';
    if (formattedType) {
      topRow.createSpan({ text: formattedType, cls: `cl-type-badge cl-badge-${item.type.toLowerCase()}` });
    }

    const metaRow = el.createDiv({ cls: 'cl-suggestion-meta' });
    metaRow.createSpan({ text: item.filePath, cls: 'cl-suggestion-path' });

    if (item.body?.trim()) {
      const compactPreview = item.body
        .trim()
        // Replace embedded images/files with a clean text label instead of rendering huge raw images in the picker
        .replace(/!\[\[([^\]|]+?)(?:\|([^\]]+))?\]\]/g, (_, target, alias) => {
          const clean = (alias || target.split('/').pop() || 'Attachment').replace(/\.[^.]+$/, '').trim();
          return `[${clean || 'Image'}]`;
        })
        .replace(/!\[([^\]]*)\]\([^)]+\)/g, (_, alt) => `[${(alt || 'Image').trim()}]`)
        // Convert display math blocks into compact inline math so formulas stay left-aligned and never slice vertically
        .replace(/\$\$\s*([\s\S]*?)\s*\$\$/g, (_, eq) => `$${eq.trim().replace(/\s*\n\s*/g, ' ')}$`)
        // Collapse blank lines and line breaks into a single calm preview paragraph
        .replace(/\s*\n\s*/g, ' ')
        .trim();
      if (compactPreview) {
        const previewEl = el.createDiv({ cls: 'cl-suggestion-preview' });
        void MarkdownRenderer.render(this.app, compactPreview, previewEl, item.filePath, this.previewComponent);
      }
    }
  }

  onClose() {
    this.previewComponent.unload();
  }

  onChooseSuggestion(item) {
    void this.choose(item);
  }
}

// EmbedSelectionModal: used when hotkey is triggered on a page with multiple embeds
class EmbedSelectionModal extends SuggestModal {
  constructor(app, embeds, choose) {
    super(app);
    this.embeds = embeds;
    this.choose = choose;
    this.setPlaceholder('Select an embedded callout to edit…');
  }

  getSuggestions(query) {
    const q = (query || '').toLowerCase().trim();
    if (!q) return this.embeds;
    return this.embeds.filter(e =>
      (e.id || '').toLowerCase().includes(q) ||
      (e.path || '').toLowerCase().includes(q)
    );
  }

  renderSuggestion(item, el) {
    el.empty();
    el.addClass('cl-suggestion-item');
    el.createDiv({ text: item.title || `^${item.id}`, cls: 'cl-suggestion-title' });
    el.createDiv({
      text: `${item.path || 'Current note'} · line ${item.line + 1}`,
      cls: 'cl-suggestion-path',
    });
  }

  onChooseSuggestion(item) {
    void this.choose(item);
  }
}

// EditCalloutModal: Safe two-way editing modal targeting canonical source
class EditCalloutModal extends Modal {
  constructor(app, plugin, file, original) {
    super(app);
    this.plugin = plugin;
    this.file = file;
    this.original = original;
    this.previewComponent = new Component();

    // Parse existing callout structure
    const parsed = core.parseCalloutBody(original.snippet);
    this.currentType = (parsed ? parsed.type : original.type) || 'definition';
    this.currentFold = parsed ? parsed.fold : original.fold;
    this.currentTitle = (parsed ? parsed.title : original.rawTitle) || '';
    this.currentBody = parsed ? parsed.body : original.body || '';
    this.isRawMode = false;
    this.rawContent = original.snippet.trimEnd();
  }

  onOpen() {
    const root = this.contentEl;
    root.empty();
    root.addClass('cl-edit-modal');

    this.setTitle(`Edit ${this.original.type}: ${this.original.title}`);

    const headerEl = root.createDiv({ cls: 'cl-edit-header' });
    const metaRow = headerEl.createDiv({ cls: 'cl-edit-meta-row' });
    const sourceLink = metaRow.createEl('a', {
      text: `Source: ${this.file.path}`,
      cls: 'cl-source-link',
      href: '#',
    });
    sourceLink.addEventListener('click', e => {
      e.preventDefault();
      void this.app.workspace.openLinkText(this.file.path, '', true);
    });

    // Controls Row: Type selector, Fold selector, Raw/Formatted mode toggle
    const controlsRow = root.createDiv({ cls: 'cl-edit-controls-row' });

    // Type selector (includes standard Obsidian callouts, math types, configured types, and current type)
    const typeGroup = controlsRow.createDiv({ cls: 'cl-control-group' });
    typeGroup.createEl('label', { text: 'Type', cls: 'cl-control-label', attr: { for: 'cl-edit-type' } });
    const typeSelect = typeGroup.createEl('select', { cls: 'cl-type-select dropdown', attr: { id: 'cl-edit-type', 'aria-label': 'Callout type' } });
    const typeChoices = new Set([
      ...core.TYPES.keys(),
      'note', 'abstract', 'info', 'todo', 'tip', 'success', 'question', 'warning', 'failure', 'danger', 'bug', 'example', 'quote',
    ]);
    const configuredTypes = this.plugin.getAllowedTypes();
    if (configuredTypes) {
      for (const ct of configuredTypes) typeChoices.add(ct);
    }
    if (this.currentType) typeChoices.add(this.currentType.toLowerCase());
    for (const t of typeChoices) {
      const opt = typeSelect.createEl('option', { value: t, text: t.charAt(0).toUpperCase() + t.slice(1) });
      if (t === this.currentType.toLowerCase()) opt.selected = true;
    }
    typeSelect.addEventListener('change', () => {
      this.currentType = typeSelect.value;
      this.setTitle(`Edit ${this.currentType}: ${this.currentTitle || this.currentType}`);
      this.updatePreview();
    });

    // Fold selector
    const foldGroup = controlsRow.createDiv({ cls: 'cl-control-group' });
    foldGroup.createEl('label', { text: 'Fold', cls: 'cl-control-label', attr: { for: 'cl-edit-fold' } });
    const foldSelect = foldGroup.createEl('select', { cls: 'cl-fold-select dropdown', attr: { id: 'cl-edit-fold', 'aria-label': 'Callout fold state' } });
    const folds = [
      { value: '', label: 'None (default)' },
      { value: '+', label: 'Expanded (+)' },
      { value: '-', label: 'Collapsed (-)' },
    ];
    for (const f of folds) {
      const opt = foldSelect.createEl('option', { value: f.value, text: f.label });
      if (f.value === (this.currentFold || '')) opt.selected = true;
    }
    foldSelect.addEventListener('change', () => {
      this.currentFold = foldSelect.value || null;
      this.updatePreview();
    });

    // Mode toggle button
    const modeBtn = controlsRow.createEl('button', {
      text: 'Raw Markdown',
      cls: 'cl-mode-btn',
      attr: { type: 'button' },
    });
    modeBtn.addEventListener('click', () => {
      this.isRawMode = !this.isRawMode;
      modeBtn.setText(this.isRawMode ? 'Structured editor' : 'Raw Markdown');
      if (this.isRawMode) {
        this.rawContent = this.buildCurrentMarkdown();
        rawArea.value = this.rawContent;
        formattedContainer.style.display = 'none';
        rawContainer.style.display = 'block';
        rawArea.focus();
      } else {
        const parsedAgain = core.parseCalloutBody(rawArea.value);
        if (parsedAgain) {
          this.currentType = parsedAgain.type;
          if (![...typeSelect.options].some(opt => opt.value === this.currentType)) {
            const label = this.currentType.charAt(0).toUpperCase() + this.currentType.slice(1);
            typeSelect.createEl('option', { value: this.currentType, text: label });
          }
          typeSelect.value = this.currentType;
          this.currentFold = parsedAgain.fold;
          foldSelect.value = this.currentFold || '';
          this.currentTitle = parsedAgain.title;
          titleInput.value = this.currentTitle;
          this.currentBody = parsedAgain.body;
          bodyArea.value = this.currentBody;
        }
        rawContainer.style.display = 'none';
        formattedContainer.style.display = 'block';
        bodyArea.focus();
      }
      this.updatePreview();
    });

    // Formatted Editor Container
    const formattedContainer = root.createDiv({ cls: 'cl-formatted-container' });

    // Title input
    const titleGroup = formattedContainer.createDiv({ cls: 'cl-form-group' });
    titleGroup.createEl('label', { text: 'Title', cls: 'cl-input-label', attr: { for: 'cl-edit-title' } });
    const titleInput = titleGroup.createEl('input', {
      type: 'text',
      cls: 'cl-title-input',
      value: this.currentTitle,
      placeholder: 'Callout title',
      attr: { id: 'cl-edit-title', 'aria-label': 'Callout title' },
    });
    titleInput.addEventListener('input', () => {
      this.currentTitle = titleInput.value;
      this.setTitle(`Edit ${this.currentType}: ${this.currentTitle || this.currentType}`);
      this.updatePreview();
    });

    // Body textarea
    const bodyGroup = formattedContainer.createDiv({ cls: 'cl-form-group' });
    bodyGroup.createEl('label', {
      text: 'Content',
      cls: 'cl-input-label',
      attr: { for: 'cl-edit-body' },
    });
    const bodyArea = bodyGroup.createEl('textarea', { cls: 'cl-body-textarea', attr: { id: 'cl-edit-body' } });
    bodyArea.value = this.currentBody;
    bodyArea.setAttribute('aria-label', 'Callout body content');
    bodyArea.addEventListener('input', () => {
      this.currentBody = bodyArea.value;
      this.updatePreview();
    });

    // Raw Editor Container (hidden by default)
    const rawContainer = root.createDiv({ cls: 'cl-raw-container' });
    rawContainer.style.display = 'none';
    rawContainer.createEl('label', {
      text: 'Raw Markdown',
      cls: 'cl-input-label',
      attr: { for: 'cl-edit-raw' },
    });
    const rawArea = rawContainer.createEl('textarea', { cls: 'cl-source-textarea', attr: { id: 'cl-edit-raw' } });
    rawArea.value = this.rawContent;
    rawArea.setAttribute('aria-label', 'Raw callout markdown');
    rawArea.addEventListener('input', () => {
      this.rawContent = rawArea.value;
      this.updatePreview();
    });

    // Live Preview Container
    const previewHeader = root.createDiv({ cls: 'cl-preview-header' });
    previewHeader.createSpan({ text: 'Live preview', cls: 'cl-preview-label' });
    this.previewBox = root.createDiv({ cls: 'cl-preview-box' });

    // Error message display
    const errorEl = root.createDiv({ cls: 'cl-edit-error' });
    errorEl.style.display = 'none';

    // Action buttons & shortcuts info
    const actionsRow = root.createDiv({ cls: 'cl-edit-actions' });
    const shortcutInfo = actionsRow.createSpan({
      text: `${Platform?.isMacOS ? '⌘' : 'Ctrl+'}Enter to save · Esc to cancel`,
      cls: 'cl-shortcut-hint',
    });

    const buttons = actionsRow.createDiv({ cls: 'cl-button-group' });
    const cancelBtn = buttons.createEl('button', { text: 'Cancel', attr: { type: 'button' } });
    cancelBtn.addEventListener('click', () => this.close());

    const saveBtn = buttons.createEl('button', {
      text: 'Save changes',
      cls: 'mod-cta',
      attr: { type: 'button' },
    });

    const doSave = async () => {
      errorEl.style.display = 'none';
      saveBtn.disabled = true;
      try {
        const replacement = this.isRawMode ? rawArea.value : this.buildCurrentMarkdown();
        await this.plugin.saveEditedCallout(this.file, this.original, replacement);
        new Notice(`Updated ${this.original.type} in ${this.file.basename}.`);
        this.close();
      } catch (err) {
        errorEl.setText(err instanceof Error ? err.message : String(err));
        errorEl.style.display = 'block';
        saveBtn.disabled = false;
      }
    };

    saveBtn.addEventListener('click', () => void doSave());

    // Keyboard shortcuts
    root.addEventListener('keydown', e => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        void doSave();
      }
    });

    // Render initial preview
    this.updatePreview();

    // Auto-focus body or title
    setTimeout(() => {
      if (!this.currentTitle) titleInput.focus();
      else bodyArea.focus();
    }, 50);
  }

  buildCurrentMarkdown() {
    const formatted = core.formatCallout({
      type: this.currentType,
      fold: this.currentFold,
      title: this.currentTitle,
      body: this.currentBody,
    });
    if (this.original.id && !formatted.includes('^' + this.original.id)) {
      return formatted.trimEnd() + '\n> ^' + this.original.id + '\n';
    }
    return formatted;
  }

  updatePreview() {
    if (!this.previewBox) return;
    this.previewComponent.unload();
    this.previewComponent.load();
    this.previewBox.empty();
    const markdown = this.isRawMode ? this.rawContent : this.buildCurrentMarkdown();
    void MarkdownRenderer.render(
      this.app,
      markdown,
      this.previewBox,
      this.file.path,
      this.previewComponent
    );
  }

  onClose() {
    this.previewComponent.unload();
    this.contentEl.empty();
  }
}

const DEFAULT_SETTINGS = {
  calloutTypes: '',
  includedFolders: '',
  excludedFolders: '',
  enableTitleLinks: true,
  showCalloutReferences: true,
  hideGeneratedBlockIds: true,
  enableDigitalGardenPdfLinks: true,
  digitalGardenBaseUrl: '',
};

const FolderSuggestBase = typeof AbstractInputSuggest === 'function' ? AbstractInputSuggest : class {};

class FolderInputSuggest extends FolderSuggestBase {
  constructor(app, inputEl, { getFolders, getSelected, onPick }) {
    super(app, inputEl);
    this._inputEl = inputEl;
    this._getFolders = getFolders;
    this._getSelected = getSelected;
    this._onPick = onPick;
    this.limit = 25;
    if (typeof this.onSelect === 'function') {
      this.onSelect(folder => {
        if (typeof this.setValue === 'function') this.setValue('');
        else this._inputEl.value = '';
        if (typeof this.close === 'function') this.close();
        this._onPick(folder);
      });
    }
  }

  getSuggestions(query) {
    return core.filterFolderSuggestions(
      this._getFolders(),
      query,
      this._getSelected(),
      this.limit
    );
  }

  renderSuggestion(folder, el) {
    el.empty();
    el.addClass('cl-folder-suggestion');
    const slash = folder.lastIndexOf('/');
    const name = slash >= 0 ? folder.slice(slash + 1) : folder;
    const parent = slash >= 0 ? folder.slice(0, slash) : '';
    el.createDiv({ text: name, cls: 'cl-folder-suggestion-name' });
    if (parent) {
      el.createDiv({ text: parent, cls: 'cl-folder-suggestion-parent' });
    }
  }
}

class CalloutLinksSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
    this._isOpen = false;
    this._activeSuggests = new Set();
    this._refreshTypesSection = null;
  }

  closeSuggests() {
    for (const suggest of this._activeSuggests) {
      suggest?.close?.();
    }
    this._activeSuggests.clear();
  }

  refreshDiscoveredTypes() {
    if (!this._isOpen || typeof this._refreshTypesSection !== 'function') return;
    this._refreshTypesSection();
  }

  hide() {
    this._isOpen = false;
    this._refreshTypesSection = null;
    this.closeSuggests();
  }

  getVaultFolders() {
    if (typeof this.app.vault.getAllFolders === 'function') {
      return this.app.vault
        .getAllFolders(false)
        .map(folder => core.normalizeFolderPath(folder.path))
        .filter(Boolean);
    }
    const loaded = this.app.vault.getAllLoadedFiles?.() || [];
    return loaded
      .filter(item => item instanceof TFolder && item.path && item.path !== '/')
      .map(folder => core.normalizeFolderPath(folder.path))
      .filter(Boolean);
  }

  hasActiveFolderFilters() {
    const filter = this.plugin.getFolderFilter();
    return filter.included.length > 0 || filter.excluded.length > 0;
  }

  display() {
    this.closeSuggests();
    this._isOpen = true;
    const { containerEl } = this;
    containerEl.empty();
    containerEl.addClass('cl-settings');

    new Setting(containerEl).setName('Indexing').setHeading();

    // 1. Callout types to index (full-width tag picker + live-updating vault/folder chips)
    const typesSetting = new Setting(containerEl).setName('Callout types to index');
    typesSetting.settingEl.addClass('cl-setting-stacked');

    const updateTypesDescription = () => {
      typesSetting.setDesc(
        this.hasActiveFolderFilters()
          ? 'Leave empty to index every callout in your indexed folders, or pick specific types to keep search and linking focused.'
          : 'Leave empty to index every callout in your vault, or pick specific types to keep search and linking focused.'
      );
    };
    updateTypesDescription();

    const controlWrap = typesSetting.controlEl.createDiv({ cls: 'cl-types-control' });
    const typesInputMount = controlWrap.createDiv({ cls: 'cl-types-input-mount' });
    const typesStatus = controlWrap.createDiv({
      cls: 'cl-types-suggestions-empty',
      attr: { role: 'status' },
    });
    const typesSuggestionsMount = controlWrap.createDiv({ cls: 'cl-types-suggestions-mount' });

    const parseTypes = raw => {
      const set = core.parseAllowedTypes(raw);
      return set ? [...set] : [];
    };

    const persistSettings = () => {
      void this.plugin.saveSettings().catch(error => {
        console.error('Callout Links: could not save settings', error);
        new Notice('Callout Links could not save your settings.');
      });
    };

    const saveTypes = (list, { refocus = false } = {}) => {
      const clean = [...new Set(list.map(t => t.trim().toLowerCase()).filter(Boolean))];
      this.plugin.settings.calloutTypes = clean.join(', ');
      this.plugin.scheduleReindex();
      renderTypesUI({ refocus });
      persistSettings();
    };

    const renderDiscoveredTypes = () => {
      updateTypesDescription();
      typesSuggestionsMount.empty();
      if (!this.plugin.indexReady) {
        typesStatus.setText('Updating callout types…');
        return;
      }
      const selected = parseTypes(this.plugin.settings.calloutTypes);
      const selectedSet = new Set(selected);
      const hasFolderFilter = this.hasActiveFolderFilters();
      const discovered = [...(this.plugin.discoveredTypes || [])].sort((a, b) => a.localeCompare(b));

      if (discovered.length === 0) {
        typesStatus.setText(hasFolderFilter ? 'No callouts found in indexed folders.' : '');
        return;
      }

      typesStatus.setText('');
      const suggestionsWrap = typesSuggestionsMount.createDiv({ cls: 'cl-types-suggestions' });
      suggestionsWrap.createSpan({
        cls: 'cl-types-suggestions-label',
        text: hasFolderFilter ? 'In indexed folders:' : 'In your vault:',
      });
      const listEl = suggestionsWrap.createDiv({ cls: 'cl-types-suggestions-list' });
      for (const type of discovered.slice(0, 18)) {
        const isActive = selectedSet.has(type);
        const pill = listEl.createEl('button', {
          cls: `cl-type-suggestion${isActive ? ' is-active' : ''}`,
          text: type,
          attr: {
            type: 'button',
            'aria-pressed': isActive ? 'true' : 'false',
          },
        });
        pill.addEventListener('mousedown', e => e.preventDefault());
        pill.addEventListener('click', () => {
          if (isActive) {
            void saveTypes(selected.filter(t => t !== type));
          } else {
            void saveTypes([...selected, type]);
          }
        });
      }
    };

    const renderTypesUI = ({ refocus = false } = {}) => {
      typesInputMount.empty();
      const selected = parseTypes(this.plugin.settings.calloutTypes);

      const inputRow = typesInputMount.createDiv({ cls: 'cl-types-input-wrap' });

      if (selected.length === 0) {
        inputRow.createSpan({
          cls: 'cl-types-all-badge',
          text: 'All callouts',
        });
      } else {
        for (const type of selected) {
          const chip = inputRow.createSpan({ cls: 'cl-type-chip is-selected' });
          chip.createSpan({ text: type });
          const removeBtn = chip.createEl('button', {
            cls: 'cl-type-chip-remove',
            text: '×',
            attr: { type: 'button', 'aria-label': `Remove ${type}` },
          });
          removeBtn.addEventListener('mousedown', e => e.preventDefault());
          removeBtn.addEventListener('click', () => {
            void saveTypes(selected.filter(t => t !== type));
          });
        }
      }

      const input = inputRow.createEl('input', {
        cls: 'cl-types-text-input',
        attr: {
          type: 'text',
          placeholder: selected.length
            ? 'Add another type…'
            : 'Type a callout name (e.g. definition) and press Enter…',
          'aria-label': 'Add callout type to index',
        },
      });

      const commitInput = ({ refocusAfter = false } = {}) => {
        const raw = input.value.trim();
        if (!raw) return;
        const additions = raw
          .split(/[\s,]+/)
          .map(s => s.replace(/^\[!|\]$/g, '').trim().toLowerCase())
          .filter(Boolean);
        if (additions.length) {
          input.value = '';
          void saveTypes([...selected, ...additions], { refocus: refocusAfter });
        }
      };

      input.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ',') {
          e.preventDefault();
          commitInput({ refocusAfter: true });
        } else if (e.key === 'Backspace' && !input.value && selected.length) {
          e.preventDefault();
          void saveTypes(selected.slice(0, -1), { refocus: true });
        }
      });
      input.addEventListener('blur', () => {
        if (input.value.trim()) commitInput({ refocusAfter: false });
      });

      inputRow.addEventListener('click', e => {
        if (e.target === inputRow) input.focus();
      });

      if (selected.length > 0) {
        const clearBtn = inputRow.createEl('button', {
          cls: 'cl-types-clear-btn',
          text: 'Reset to all',
          attr: { type: 'button' },
        });
        clearBtn.addEventListener('mousedown', e => e.preventDefault());
        clearBtn.addEventListener('click', () => {
          void saveTypes([]);
        });
      }

      renderDiscoveredTypes();
      if (refocus) input.focus();
    };

    this._refreshTypesSection = renderDiscoveredTypes;
    renderTypesUI();

    // 2. Folder restrictions (searchable multi-folder pickers with live autocomplete)
    const folderSettings = [
      {
        key: 'includedFolders',
        name: 'Included folders',
        desc: 'Choose folders and their subfolders to index. Leave empty to include all folders. To save a path that has no match, press Enter.',
        emptyBadge: 'Entire vault',
        emptyPlaceholder: 'Search folders to include…',
        addPlaceholder: 'Add another folder…',
        clearLabel: 'Reset to all',
        ariaLabel: 'Included folders, search or type a folder path',
      },
      {
        key: 'excludedFolders',
        name: 'Excluded folders',
        desc: 'Always skip these folders and their subfolders, including within an included folder.',
        emptyBadge: null,
        emptyPlaceholder: 'Search folders to exclude (e.g. Templates, Archive)…',
        addPlaceholder: 'Add another folder…',
        clearLabel: 'Clear all',
        ariaLabel: 'Excluded folders, search or type a folder path',
      },
    ];

    for (const cfg of folderSettings) {
      const folderSetting = new Setting(containerEl)
        .setName(cfg.name)
        .setDesc(cfg.desc);
      folderSetting.settingEl.addClass('cl-setting-stacked');

      const folderControlWrap = folderSetting.controlEl.createDiv({ cls: 'cl-types-control' });
      let currentSuggest = null;

      const saveFolders = (list, { refocus = false } = {}) => {
        const clean = core.parseFolderList(list);
        const value = clean.join('\n');
        if (value === this.plugin.settings[cfg.key]) return;
        this.plugin.settings[cfg.key] = value;
        this.plugin.scheduleReindex(100);
        renderDiscoveredTypes();
        renderFolderUI({ refocus });
        persistSettings();
      };

      const renderFolderUI = ({ refocus = false } = {}) => {
        if (currentSuggest) {
          currentSuggest.close?.();
          this._activeSuggests.delete(currentSuggest);
          currentSuggest = null;
        }
        folderControlWrap.empty();

        const selected = core.parseFolderList(this.plugin.settings[cfg.key]);
        const inputRow = folderControlWrap.createDiv({ cls: 'cl-types-input-wrap' });

        if (selected.length === 0 && cfg.emptyBadge) {
          inputRow.createSpan({
            cls: 'cl-types-all-badge',
            text: cfg.emptyBadge,
          });
        } else {
          for (const folder of selected) {
            const chip = inputRow.createSpan({ cls: 'cl-type-chip cl-folder-chip is-selected' });
            chip.createSpan({ cls: 'cl-folder-chip-label', text: folder, attr: { title: folder } });
            const removeBtn = chip.createEl('button', {
              cls: 'cl-type-chip-remove',
              text: '×',
              attr: { type: 'button', 'aria-label': `Remove ${folder}` },
            });
            removeBtn.addEventListener('mousedown', e => e.preventDefault());
            removeBtn.addEventListener('click', () => {
              saveFolders(selected.filter(item => item !== folder), { refocus: true });
            });
          }
        }

        const input = inputRow.createEl('input', {
          cls: 'cl-types-text-input cl-folder-text-input',
          attr: {
            type: 'text',
            placeholder: selected.length ? cfg.addPlaceholder : cfg.emptyPlaceholder,
            spellcheck: 'false',
            autocapitalize: 'off',
            autocorrect: 'off',
            autocomplete: 'off',
            'aria-label': cfg.ariaLabel,
          },
        });

        // Keep focus for successive additions without opening an empty popover during reindex.
        if (refocus) input.focus();
        currentSuggest = new FolderInputSuggest(this.app, input, {
          getFolders: () => this.getVaultFolders(),
          getSelected: () => core.parseFolderList(this.plugin.settings[cfg.key]),
          onPick: folder => {
            void saveFolders([...core.parseFolderList(this.plugin.settings[cfg.key]), folder], { refocus: true });
          },
        });
        this._activeSuggests.add(currentSuggest);

        input.addEventListener('keydown', e => {
          if (e.isComposing || e.keyCode === 229) return;
          if (e.key === 'Enter') {
            if (e.defaultPrevented) return;
            const raw = input.value.trim();
            if (!raw) return;
            const matches = currentSuggest ? currentSuggest.getSuggestions(raw) : [];
            if (matches.length > 0) return;
            e.preventDefault();
            const additions = core.parseFolderList(raw);
            if (additions.length) {
              input.value = '';
              currentSuggest?.close?.();
              void saveFolders([...selected, ...additions], { refocus: true });
            }
          } else if (e.key === 'Backspace' && !input.value && selected.length) {
            e.preventDefault();
            currentSuggest?.close?.();
            void saveFolders(selected.slice(0, -1), { refocus: true });
          }
        });

        input.addEventListener('paste', e => {
          const text = e.clipboardData?.getData?.('text') || '';
          if (!/[\r\n]/.test(text)) return;
          e.preventDefault();
          const additions = core.parseFolderList(text);
          if (additions.length) {
            input.value = '';
            currentSuggest?.close?.();
            void saveFolders([...selected, ...additions], { refocus: true });
          }
        });

        inputRow.addEventListener('click', e => {
          if (e.target === inputRow) input.focus();
        });

        if (selected.length > 0) {
          const clearBtn = inputRow.createEl('button', {
            cls: 'cl-types-clear-btn',
            text: cfg.clearLabel,
            attr: { type: 'button' },
          });
          clearBtn.addEventListener('mousedown', e => e.preventDefault());
          clearBtn.addEventListener('click', () => {
            saveFolders([], { refocus: true });
          });
        }

      };

      renderFolderUI();
    }

    // 3. Behavior toggles
    new Setting(containerEl).setName('Behavior').setHeading();

    new Setting(containerEl)
      .setName('Hide callout block IDs in Live Preview')
      .setDesc('Hide standalone block IDs attached to callouts. Move the cursor onto an ID line to reveal it.')
      .addToggle(toggle =>
        toggle.setValue(this.plugin.settings.hideGeneratedBlockIds).onChange(value => {
          this.plugin.settings.hideGeneratedBlockIds = value;
          this.plugin.refreshBlockIdViews();
          persistSettings();
        })
      );

    new Setting(containerEl)
      .setName('Clickable titles on embedded callouts')
      .setDesc(
        'Click an embedded callout title to open its source note. Hold Cmd or Ctrl while clicking to open in a new tab.'
      )
      .addToggle(toggle =>
        toggle.setValue(this.plugin.settings.enableTitleLinks).onChange(async value => {
          this.plugin.settings.enableTitleLinks = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName('Show where callouts are referenced')
      .setDesc(
        'When hovering a callout that is linked or embedded elsewhere, show a subtle hover list of every note that references it.'
      )
      .addToggle(toggle =>
        toggle.setValue(this.plugin.settings.showCalloutReferences).onChange(async value => {
          this.plugin.settings.showCalloutReferences = value;
          await this.plugin.saveSettings();
        })
      );

    // 3. Digital Garden PDF Export (shown only when Digital Garden is detected or configured)
    if (this.plugin.isDigitalGardenDetected()) {
      new Setting(containerEl).setName('Digital Garden').setHeading();

      const detectedUrl = this.plugin.getDigitalGardenPluginUrl();
      let urlInputEl = null;
      const syncUrlInputState = enabled => {
        if (!urlInputEl) return;
        urlInputEl.disabled = !enabled;
      };

      new Setting(containerEl)
        .setName('Clickable Digital Garden links in exported PDFs')
        .setDesc(
          'During Obsidian PDF export, link callout references and embedded callout titles to your published Digital Garden pages. Only notes marked with dg-publish: true are linked.'
        )
        .addToggle(toggle =>
          toggle.setValue(this.plugin.settings.enableDigitalGardenPdfLinks !== false).onChange(async value => {
            this.plugin.settings.enableDigitalGardenPdfLinks = value;
            syncUrlInputState(value);
            await this.plugin.saveSettings();
          })
        );

      new Setting(containerEl)
        .setName('Digital Garden site URL')
        .setDesc(
          detectedUrl
            ? `Optional override. Automatically using ${detectedUrl} from Digital Garden settings when left empty.`
            : 'Base URL of your published Digital Garden site (for example https://notes.example.com).'
        )
        .addText(text => {
          text
            .setPlaceholder(detectedUrl || 'https://notes.example.com')
            .setValue(this.plugin.settings.digitalGardenBaseUrl || '')
            .onChange(value => {
              this.plugin.settings.digitalGardenBaseUrl = value.trim();
            });
          urlInputEl = text.inputEl;
          urlInputEl.type = 'url';
          urlInputEl.setAttribute('inputmode', 'url');
          urlInputEl.setAttribute('spellcheck', 'false');
          urlInputEl.setAttribute('autocapitalize', 'off');
          urlInputEl.setAttribute('autocorrect', 'off');
          urlInputEl.setAttribute('autocomplete', 'off');
          urlInputEl.addEventListener('blur', () => {
            this.plugin.settings.digitalGardenBaseUrl = (urlInputEl.value || '').trim();
            void this.plugin.saveSettings();
          });
          urlInputEl.addEventListener('change', () => {
            this.plugin.settings.digitalGardenBaseUrl = (urlInputEl.value || '').trim();
            void this.plugin.saveSettings();
          });
          syncUrlInputState(this.plugin.settings.enableDigitalGardenPdfLinks !== false);
        });
    }

    // 4. Feedback & Support footer (each button styled with a distinct swatch from the signature palette)
    const footer = containerEl.createDiv({ cls: 'cl-settings-footer' });
    footer.createDiv({ cls: 'cl-settings-footer-title', text: 'Feedback & support' });
    footer.createDiv({
      cls: 'cl-settings-footer-desc',
      text: 'Have a workflow idea, ran into an issue, or want to support development?',
    });

    const actionsRow = footer.createDiv({ cls: 'cl-action-row' });
    const actions = [
      {
        label: 'Feedback & ideas',
        icon: 'message-square',
        href: 'https://github.com/koltensaccount/obsidian-callout-links/discussions',
        cls: 'cl-action-feedback',
      },
      {
        label: 'Report a bug',
        icon: 'bug',
        href: 'https://github.com/koltensaccount/obsidian-callout-links/issues/new/choose',
        cls: 'cl-action-bug',
      },
      {
        label: 'Sponsor',
        icon: 'heart',
        href: 'https://github.com/sponsors/koltensaccount',
        cls: 'cl-action-sponsor',
      },
    ];

    for (const action of actions) {
      const link = actionsRow.createEl('a', {
        cls: `cl-action-btn ${action.cls}`,
        attr: {
          href: action.href,
          target: '_blank',
          rel: 'noopener noreferrer',
        },
      });
      const iconSpan = link.createSpan({ cls: 'cl-action-icon' });
      setIcon(iconSpan, action.icon);
      link.createSpan({ cls: 'cl-action-label', text: action.label });
    }
  }
}

// Main Callout Links Plugin Class
module.exports = class CalloutLinksPlugin extends Plugin {
  discoveredTypesByPath = new Map();
  excludedEmbedLookups = new WeakMap();
  excludedSourceReads = new WeakMap();
  fileIndexRequests = new WeakMap();
  blockIdViews = new Set();

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  refreshBlockIdViews() {
    if (this._blockIdRefreshPending) return;
    this._blockIdRefreshPending = true;
    queueMicrotask(() => {
      this._blockIdRefreshPending = false;
      if (this._unloaded) return;
      for (const view of this.blockIdViews) view.dispatch({});
    });
  }

  getAllowedTypes() {
    return core.parseAllowedTypes(this.settings?.calloutTypes);
  }

  getFolderFilter() {
    return core.createFolderFilter({
      includedFolders: this.settings?.includedFolders,
      excludedFolders: this.settings?.excludedFolders,
    });
  }

  isPathIndexed(filePath) {
    return core.isPathAllowed(filePath, this.getFolderFilter());
  }

  getDigitalGardenPluginSettings() {
    const plugins = this.app?.plugins;
    const dgPlugin = plugins?.getPlugin?.('digitalgarden') || plugins?.plugins?.digitalgarden || null;
    return dgPlugin?.settings || null;
  }

  isDigitalGardenDetected() {
    const plugins = this.app?.plugins;
    if (plugins?.enabledPlugins?.has?.('digitalgarden')) return true;
    if (plugins?.getPlugin?.('digitalgarden') || plugins?.plugins?.digitalgarden) return true;
    return Boolean(core.normalizeDigitalGardenBaseUrl(this.settings?.digitalGardenBaseUrl));
  }

  getDigitalGardenPluginUrl() {
    const dgSettings = this.getDigitalGardenPluginSettings();
    const candidates = [
      dgSettings?.gardenBaseUrl,
      dgSettings?.siteSettingsBaseline?.SITE_BASE_URL,
    ];
    for (const candidate of candidates) {
      const clean = core.normalizeDigitalGardenBaseUrl(candidate);
      if (clean) return clean;
    }
    return '';
  }

  getDigitalGardenBaseUrl() {
    return (
      core.normalizeDigitalGardenBaseUrl(this.settings?.digitalGardenBaseUrl) ||
      this.getDigitalGardenPluginUrl()
    );
  }

  async resolvePublishedPdfCalloutUrl(targetFile, blockId, calloutsByFile) {
    if (!(targetFile instanceof TFile) || targetFile.extension !== 'md') return null;
    const baseUrl = this.getDigitalGardenBaseUrl();
    if (!baseUrl) return null;

    const frontmatter = this.app.metadataCache?.getFileCache?.(targetFile)?.frontmatter;
    if (!core.isDigitalGardenNotePublic(frontmatter)) return null;

    if (!calloutsByFile.has(targetFile)) {
      const allowed = this.getAllowedTypes();
      calloutsByFile.set(
        targetFile,
        this.app.vault.cachedRead(targetFile).then(
          text => new Set(core.scanEnvironments(text, targetFile.path, allowed).map(item => item.id).filter(Boolean)),
          () => new Set()
        )
      );
    }
    const ids = await calloutsByFile.get(targetFile);
    if (!ids.has(blockId)) return null;

    const dgSettings = this.getDigitalGardenPluginSettings();
    return core.resolveDigitalGardenCalloutUrl({
      baseUrl,
      filePath: targetFile.path,
      frontmatter,
      blockId,
      slugifyEnabled: dgSettings?.slugifyEnabled !== false,
      pathRewriteRules: typeof dgSettings?.pathRewriteRules === 'string' ? dgSettings.pathRewriteRules : '',
    });
  }

  async processPrintPdfLinks(el, ctx) {
    const sourcePath = ctx?.sourcePath || '';
    const allowed = this.getAllowedTypes();
    const canRewriteGarden =
      this.settings?.enableDigitalGardenPdfLinks !== false && Boolean(this.getDigitalGardenBaseUrl());
    const calloutsByFile = new Map();

    // 1. Mark whole-callout embeds cleanly for unframed print styling and optionally link published titles
    const ancestorEmbed = el.closest?.('.internal-embed') || null;
    const embeds = new Set();
    if (ancestorEmbed) embeds.add(ancestorEmbed);
    if (el.classList?.contains('internal-embed')) embeds.add(el);
    if (el.querySelectorAll) {
      for (const node of el.querySelectorAll('.internal-embed')) embeds.add(node);
    }

    await Promise.all(
      [...embeds].map(async embedEl => {
        const parsedSrc = embedNavigation.parseEmbedSrc(embedEl.getAttribute?.('src'));
        if (!parsedSrc) return;
        const callout = [...(embedEl.querySelectorAll?.('.callout') || [])].find(
          node => node.closest?.('.internal-embed, .cl-recovered-embed') === embedEl
        );
        if (!callout) return;
        const calloutType = (callout.getAttribute?.('data-callout') || '').toLowerCase();
        if (!calloutType || (allowed && !allowed.has(calloutType))) return;

        embedEl.classList?.add('cl-callout-embed');

        if (!canRewriteGarden || !this.settings?.enableTitleLinks) return;
        if (!parsedSrc.path) return;
        const targetFile = this.app.metadataCache?.getFirstLinkpathDest?.(parsedSrc.path, sourcePath);
        const isAncestorEmbed = embedEl === ancestorEmbed && !el.classList?.contains('internal-embed');
        if (!(targetFile instanceof TFile) || (!isAncestorEmbed && targetFile.path === sourcePath)) return;

        const url = await this.resolvePublishedPdfCalloutUrl(targetFile, parsedSrc.id, calloutsByFile);
        if (!url) return;

        const titleInner =
          callout.querySelector?.(':scope > .callout-title > .callout-title-inner') ||
          callout.querySelector?.('.callout-title-inner');
        if (!titleInner || titleInner.tagName === 'A' || titleInner.querySelector?.('a')) return;

        const doc = titleInner.ownerDocument || document;
        const anchor = doc.createElement('a');
        anchor.className = `${titleInner.className || 'callout-title-inner'} cl-source-title-link`.trim();
        anchor.setAttribute('href', url);
        anchor.setAttribute('data-callout-source', url);
        while (titleInner.firstChild) anchor.appendChild(titleInner.firstChild);
        titleInner.replaceWith(anchor);
      })
    );

    // 2. Rewrite inline callout links (a.internal-link with #^id) to published Digital Garden URLs
    if (!canRewriteGarden || !el.querySelectorAll) return;
    const links = [...el.querySelectorAll('a.internal-link')].filter(
      link => link.closest?.('.internal-embed') === el.closest?.('.internal-embed')
    );

    await Promise.all(
      links.map(async link => {
        const rawHref = link.getAttribute?.('data-href') || link.getAttribute?.('href') || '';
        const match = /^(.*?)#\^([a-zA-Z0-9-]+)$/.exec(rawHref);
        if (!match) return;
        const [, linkPath, id] = match;
        const targetFile = linkPath
          ? this.app.metadataCache?.getFirstLinkpathDest?.(linkPath, sourcePath)
          : this.app.vault?.getAbstractFileByPath?.(sourcePath);
        if (!(targetFile instanceof TFile)) return;

        const url = await this.resolvePublishedPdfCalloutUrl(targetFile, id, calloutsByFile);
        if (!url) return;

        // Replace internal-link so Obsidian does not strip href after print post-processing
        link.classList.remove('internal-link');
        link.classList.add('cl-inline-pdf-link');
        link.setAttribute('href', url);
      })
    );
  }

  invalidateIndex() {
    this.indexReady = false;
    this._indexGen++;
    this._indexChanges = null;
    if (this._reindexTimer) {
      clearTimeout(this._reindexTimer);
      this._reindexTimer = null;
    }
  }

  scheduleReindex(delay = 350) {
    if (this._unloaded) return;
    this.invalidateIndex();
    this._reindexTimer = setTimeout(() => {
      this._reindexTimer = null;
      void this.ensureIndexReady({ flushScheduled: false });
    }, delay);
  }

  async saveSettings() {
    const settings = { ...this.settings };
    const previous = this._settingsSave || Promise.resolve();
    const save = previous.catch(() => {}).then(() => this.saveData(settings));
    this._settingsSave = save;
    try {
      await save;
      if (this._settingsSave === save && !this._unloaded) this.applySettings();
    } finally {
      if (this._settingsSave === save) this._settingsSave = null;
    }
  }

  applySettings() {
    if (!this.settings.showCalloutReferences) {
      this.hideCalloutRefPopover();
    }
    if (!this.settings.enableTitleLinks) {
      for (const detach of this.titleDetachers || []) detach();
      this.titleDetachers?.clear?.();
      this.embedTitleDetachers = new WeakMap();
    } else {
      const embeds = document.querySelectorAll('.internal-embed');
      for (let i = 0; i < embeds.length; i++) {
        if (embeds[i].querySelector('.callout')) {
          this.attachButtonToEmbed(embeds[i]);
        }
      }
    }
  }

  async onload() {
    await this.loadSettings();
    this.recoveredEmbeds = new Map();
    this.embedSources = new WeakMap();
    this.embedTitleDetachers = new WeakMap();
    this.environments = new Map(); // filePath -> Environment[]
    this.indexReady = false;
    this.titleDetachers = new Set();
    this.embedCleanups = new Map(); // HTMLElement -> Set<Function>
    this._indexGen = 0;
    this._indexPromise = null;
    this._reindexTimer = null;
    this._unloaded = false;

    this._settingTab = new CalloutLinksSettingTab(this.app, this);
    this.addSettingTab(this._settingTab);
    if (editorLivePreviewField) {
      this.registerEditorExtension(blockIdVisibility.editorExtension(
        this, editorLivePreviewField, core.generatedBlockIdRanges
      ));
    }

    // Primary Unified Command:
    // If text is highlighted -> creates a link to the callout (preserving wording).
    // If nothing is highlighted -> inserts the complete callout as a synchronized embed.
    this.addCommand({
      id: 'insert-callout-reference',
      name: 'Insert callout reference',
      editorCallback: (editor, view) => {
        void this.handleUnifiedCommand(editor, view);
      },
    });

    this.addCommand({
      id: 'search-callouts',
      name: 'Search callouts',
      callback: () => {
        void this.searchCallouts();
      },
    });

    // Secondary / specific commands (for users who prefer separate shortcuts)
    this.addCommand({
      id: 'link-to-callout',
      name: 'Link selected text to a callout',
      editorCallback: (editor, view) => {
        void this.pickAndInsert(editor, view, 'link');
      },
    });

    this.addCommand({
      id: 'embed-callout',
      name: 'Insert a synchronized callout',
      editorCallback: (editor, view) => {
        void this.pickAndInsert(editor, view, 'embed');
      },
    });

    this.addCommand({
      id: 'edit-embedded-callout',
      name: 'Edit the source of a synchronized callout at cursor',
      editorCallback: (editor, view) => {
        void this.editAtCursor(editor, view);
      },
    });

    // Context Menu for embeds
    this.registerEvent(
      this.app.workspace.on('editor-menu', (menu, editor, view) => {
        if (!view.file) return;
        const cursor = editor.getCursor();
        const line = editor.getLine(cursor.line);
        const embed = core.findEmbedAtLine(line, cursor.ch);
        if (embed) {
          menu.addItem(item => {
            item
              .setTitle('Edit synchronized callout')
              .setIcon('lucide-pencil')
              .onClick(() => {
                void this.editEmbedTarget(embed, view.file);
              });
          });
        }
      })
    );

    // Register hover link source with defaultMod: false so modifier key is not required
    if (this.registerHoverLinkSource) {
      this.registerHoverLinkSource('callout-links', {
        display: 'Callout Links',
        defaultMod: false,
      });
    } else if (this.app.workspace?.registerHoverLinkSource) {
      this.app.workspace.registerHoverLinkSource('callout-links', {
        display: 'Callout Links',
        defaultMod: false,
      });
    }

    // Register DOM mouseover listener for Live Preview hover previews & callout reference popovers
    this.registerDomEvent(document.body, 'mouseover', event => {
      this.handleEditorLinkHover(event);
      this.handleCalloutReferenceHover(event);
    });

    // Hide any floating reference popover when scrolling outside it, pressing Escape, or switching notes
    this.registerDomEvent(
      document,
      'scroll',
      event => {
        if (this._refPopover && !(event.target instanceof Node && this._refPopover.contains(event.target))) {
          this.hideCalloutRefPopover();
        }
      },
      { capture: true, passive: true }
    );
    this.registerDomEvent(document, 'keydown', event => {
      if (event.key === 'Escape' && this._refPopover) {
        this.hideCalloutRefPopover();
      }
    });
    this.registerEvent(
      this.app.workspace.on('active-leaf-change', () => {
        if (this._refPopover) this.hideCalloutRefPopover();
      })
    );

    // Intercept clicks on callout links so Live Preview stays rendered instead of unfolding into raw Markdown
    this.registerDomEvent(
      document.body,
      'click',
      event => {
        this.handleCalloutLinkClick(event);
      },
      true
    );

    // MarkdownPostProcessor: synchronized embed controls, source-title navigation, and PDF export links
    this.registerMarkdownPostProcessor((el, ctx) => {
      if (el.closest && el.closest('.print')) {
        return this.processPrintPdfLinks(el, ctx);
      }
      this.attachEditButtonsToEmbeds(el, ctx);
    });

    // Vault events for incremental indexing
    this.registerEvent(
      this.app.vault.on('create', file => {
        if (file instanceof TFile && file.extension === 'md') void this.updateFileIndex(file);
      })
    );
    this.registerEvent(
      this.app.vault.on('modify', file => {
        if (file instanceof TFile && file.extension === 'md') {
          void this.updateFileIndex(file);
        }
      })
    );
    this.registerEvent(
      this.app.vault.on('delete', file => {
        if (file instanceof TFile) {
          this.writeIndexEntry(file.path);
          this.recoverVisibleEmbeds();
        }
      })
    );
    this.registerEvent(
      this.app.vault.on('rename', (file, oldPath) => {
        const hadOld = this.environments.has(oldPath);
        this.writeIndexEntry(oldPath);
        if (file instanceof TFile && file.extension === 'md') {
          void this.updateFileIndex(file).then(items => {
            if (hadOld && !items.length && this.indexReady) this.recoverVisibleEmbeds();
          });
        } else if (hadOld && this.indexReady) {
          this.recoverVisibleEmbeds();
        }
      })
    );

    // Initial background index scan and DOM observer after layout is ready
    this.app.workspace.onLayoutReady(() => {
      void this.buildInitialIndex().then(() => this.recoverVisibleEmbeds());

      const workspaceEl = this.app.workspace.containerEl || document.body;

      const dirtyRoots = new Set();
      this._domFlushFrame = null;
      const flushDomUpdates = () => {
        this._domFlushFrame = null;
        if (!dirtyRoots.size) return;
        const roots = [...dirtyRoots];
        dirtyRoots.clear();



        this.recoverVisibleEmbeds();
        const embeds = workspaceEl.querySelectorAll('.internal-embed');
        for (let i = 0; i < embeds.length; i++) {
          const embedEl = embeds[i];
          if (embedEl.querySelector('.callout') && !embedEl.querySelector('.cl-embed-edit-btn')) {
            this.attachButtonToEmbed(embedEl);
          }
        }
      };

      const widgets = '.internal-embed, .callout';
      this.domObserver = new MutationObserver(mutations => {
        for (const { target, addedNodes, removedNodes } of mutations) {
          const element = target.nodeType === 1 ? target : target.parentElement;
          if (!element) continue;
          if (!element.closest('.cm-content') || element.closest(widgets)) {
            dirtyRoots.add(element.closest(widgets) || element);
            continue;
          }
          for (const node of addedNodes) {
            if (node.nodeType === 1 && (node.matches(widgets) || node.querySelector(widgets))) {
              dirtyRoots.add(node);
            }
          }
          for (const node of removedNodes) {
            if (node.nodeType === 1 && (node.matches(widgets) || node.querySelector(widgets))) {
              dirtyRoots.add(element);
            }
          }
        }
        if (dirtyRoots.size && this._domFlushFrame === null) {
          this._domFlushFrame = requestAnimationFrame(flushDomUpdates);
        }
      });
      this.domObserver.observe(workspaceEl, { childList: true, subtree: true, characterData: true });
    });
  }

  onunload() {
    this._unloaded = true;
    this._settingTab?.hide();
    if (this._reindexTimer) { clearTimeout(this._reindexTimer); this._reindexTimer = null; }
    this._indexPromise = null;
    this._indexChanges = null;
    this._indexGen++;
    this.hideCalloutRefPopover();
    if (this.embedCleanups) {
      for (const fns of this.embedCleanups.values()) {
        for (const fn of fns) fn();
      }
      this.embedCleanups.clear();
    }
    if (this._domFlushFrame !== null && this._domFlushFrame !== undefined) {
      cancelAnimationFrame(this._domFlushFrame);
      this._domFlushFrame = null;
    }
    if (this._embedRecoveryFrame !== null && this._embedRecoveryFrame !== undefined) {
      cancelAnimationFrame(this._embedRecoveryFrame);
      this._embedRecoveryFrame = null;
    }
    if (this.domObserver) {
      this.domObserver.disconnect();
      this.domObserver = null;
    }
    if (this._hoverTimeout) {
      clearTimeout(this._hoverTimeout);
      this._hoverTimeout = null;
    }
    if (this.app.workspace?.unregisterHoverLinkSource) {
      this.app.workspace.unregisterHoverLinkSource('callout-links');
    }
    for (const detach of this.titleDetachers || []) detach();
    this.titleDetachers?.clear?.();
    for (const [embed, record] of this.recoveredEmbeds) this.removeRecoveredEmbed(embed, record);
    this.environments.clear();
    this.discoveredTypesByPath.clear();
  }

  handleEditorLinkHover(event) {
    const target = event.target;
    if (!target || !(target instanceof HTMLElement)) return;

    // Check if target is inside an internal link element in Live Preview or Source Mode
    const linkEl = target.closest('.cm-hmd-internal-link, .cm-link, .cm-underline, .internal-link');
    // Rendered embeds already dispatch native link hovers in their source note's context.
    // CodeMirror maps links inside the widget to the outer embed's Markdown instead.
    if (!linkEl || linkEl.closest('.internal-embed')) {
      if (this._hoverTimeout) {
        clearTimeout(this._hoverTimeout);
        this._hoverTimeout = null;
      }
      this._hoveredLinkEl = null;
      return;
    }

    // Only handle editing mode (Live Preview / Source Mode). Reading View is natively handled by Obsidian.
    const sourceView = linkEl.closest('.markdown-source-view');
    if (!sourceView) return;

    // Canonical link element
    const canonicalLinkEl = linkEl.closest('.cm-hmd-internal-link, .cm-link') || linkEl;
    if (this._hoveredLinkEl === canonicalLinkEl) return;
    this._hoveredLinkEl = canonicalLinkEl;

    if (this._hoverTimeout) {
      clearTimeout(this._hoverTimeout);
    }

    this._hoverTimeout = setTimeout(() => {
      this._hoverTimeout = null;
      if (!document.body.contains(canonicalLinkEl)) return;

      const view = this.getActiveOrTargetMarkdownView(canonicalLinkEl);
      if (!view || !view.editor || !view.file) return;

      const linktext = this.resolveLinktextAtElement(view, canonicalLinkEl, event);
      if (!linktext) return;

      // Only trigger for mathematical callout references (#^)
      if (!linktext.includes('#^')) return;

      this.app.workspace.trigger('hover-link', {
        event,
        source: 'callout-links',
        hoverParent: view,
        targetEl: canonicalLinkEl,
        linktext,
        sourcePath: view.file.path,
      });
    }, 100);

    canonicalLinkEl.addEventListener(
      'mouseleave',
      () => {
        if (this._hoverTimeout) {
          clearTimeout(this._hoverTimeout);
          this._hoverTimeout = null;
        }
        if (this._hoveredLinkEl === canonicalLinkEl) {
          this._hoveredLinkEl = null;
        }
      },
      { once: true }
    );
  }

  getActiveOrTargetMarkdownView(el) {
    const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (activeView && activeView.containerEl && activeView.containerEl.contains(el)) {
      return activeView;
    }
    const leaves = this.app.workspace.getLeavesOfType('markdown');
    for (const leaf of leaves) {
      if (leaf.view instanceof MarkdownView && leaf.view.containerEl && leaf.view.containerEl.contains(el)) {
        return leaf.view;
      }
    }
    return activeView || null;
  }

  resolveLinktextAtElement(view, linkEl, event) {
    const editor = view.editor;
    if (!editor) return null;

    // 1. Try CodeMirror 6 posAtDOM or posAtCoords
    const cm = editor.cm;
    let pos = null;
    if (cm) {
      if (typeof cm.posAtDOM === 'function') {
        try {
          pos = cm.posAtDOM(linkEl);
        } catch (e) {}
      }
      if (pos === null && typeof cm.posAtCoords === 'function' && event) {
        try {
          const coordsPos = cm.posAtCoords({ x: event.clientX, y: event.clientY });
          if (typeof coordsPos === 'number') pos = coordsPos;
          else if (coordsPos && typeof coordsPos.pos === 'number') pos = coordsPos.pos;
        } catch (e) {}
      }
    }

    // 2. Map position to token or line
    if (typeof pos === 'number' && typeof editor.offsetToPos === 'function') {
      const cursor = editor.offsetToPos(pos);
      if (typeof editor.getClickableTokenAt === 'function') {
        try {
          const token = editor.getClickableTokenAt(cursor);
          if (token && token.type === 'internal-link' && token.text) {
            return token.text;
          }
        } catch (e) {}
      }

      if (typeof editor.getLine === 'function') {
        try {
          const line = editor.getLine(cursor.line);
          const link = core.findWikiLinkAt(line, cursor.ch);
          if (link && link.linktext) {
            return link.linktext;
          }
        } catch (e) {}
      }
    }

    // 3. Fallback: check DOM attributes
    const href = linkEl.getAttribute('data-href') || linkEl.getAttribute('href');
    if (href) return href;

    // 4. Fallback: check cursor position line
    if (typeof editor.getCursor === 'function' && typeof editor.getLine === 'function') {
      try {
        const cur = editor.getCursor();
        const line = editor.getLine(cur.line);
        const link = core.findWikiLinkAt(line, cur.ch);
        if (link && link.linktext) {
          return link.linktext;
        }
      } catch (e) {}
    }

    return null;
  }

  get discoveredTypes() {
    const types = new Set();
    for (const fileTypes of this.discoveredTypesByPath.values()) {
      for (const type of fileTypes) types.add(type);
    }
    return types;
  }

  scanDiscoveredTypes(text) {
    const types = new Set();
    const re = /^\s*>\s*\[!([A-Za-z0-9_-]+)\]/gm;
    let m;
    while ((m = re.exec(text)) !== null) {
      types.add(m[1].toLowerCase());
    }
    return types;
  }

  writeIndexEntry(path, items = null, types = new Set()) {
    this._indexChanges?.add(path);
    if (items) this.environments.set(path, items);
    else this.environments.delete(path);
    const previous = this.discoveredTypesByPath.get(path);
    if (types.size) this.discoveredTypesByPath.set(path, types);
    else this.discoveredTypesByPath.delete(path);
    if ((previous?.size || 0) !== types.size || [...types].some(type => !previous?.has(type))) {
      if (this.indexReady) this._settingTab?.refreshDiscoveredTypes();
    }
  }

  async buildInitialIndex() {
    if (this._indexPromise) return this._indexPromise;
    if (this._unloaded) return 'superseded';
    const gen = ++this._indexGen;
    const changedPaths = new Set();
    this._indexChanges = changedPaths;
    const promise = (async () => {
      try {
        const files = this.app.vault.getMarkdownFiles();
        const nextMap = new Map();
        const nextTypes = new Map();
        const allowed = this.getAllowedTypes();
        const folderFilter = this.getFolderFilter();
        const pendingFiles = files.values();
        const scanFiles = async () => {
          while (gen === this._indexGen) {
            const { value: file, done } = pendingFiles.next();
            if (done) break;
            try {
              const path = file.path;
              if (!core.isPathAllowed(path, folderFilter)) continue;
              const openEditor = this.activeEditorFor(file);
              const text = openEditor ? openEditor.getValue() : await this.app.vault.cachedRead(file);
              if (gen !== this._indexGen || file.path !== path || this.app.vault.getAbstractFileByPath(path) !== file) continue;
              const types = this.scanDiscoveredTypes(text);
              if (types.size) nextTypes.set(path, types);
              const items = core.scanEnvironments(text, path, allowed).map(entry => ({ ...entry, file }));
              nextMap.set(path, items);
            } catch (_) {}
          }
        };
        const concurrentReads = Math.min(files.length, 8);
        await Promise.all(Array.from({ length: concurrentReads }, scanFiles));
        if (gen !== this._indexGen) return 'superseded';
        for (const path of changedPaths) {
          const items = this.environments.get(path);
          const types = this.discoveredTypesByPath.get(path);
          if (items) nextMap.set(path, items);
          else nextMap.delete(path);
          if (types) nextTypes.set(path, types);
          else nextTypes.delete(path);
        }
        this.environments = nextMap;
        this.discoveredTypesByPath = nextTypes;
        this.indexReady = true;
        this._settingTab?.refreshDiscoveredTypes?.();
        this.recoverVisibleEmbeds();
        return 'ok';
      } catch (e) {
        console.error('Callout Links: error building initial index', e);
        return 'error';
      }
    })();
    this._indexPromise = promise;
    try {
      return await promise;
    } finally {
      if (this._indexPromise === promise) {
        this._indexPromise = null;
        this._indexChanges = null;
      }
    }
  }

  activeEditorFor(file) {
    const leaves = this.app.workspace.getLeavesOfType('markdown');
    for (const leaf of leaves) {
      if (leaf.view instanceof MarkdownView && leaf.view.file?.path === file.path) {
        return leaf.view.editor;
      }
    }
    return null;
  }

  async updateFileIndex(file) {
    if (this._unloaded) return [];
    const generation = this._indexGen;
    const request = {};
    this.fileIndexRequests.set(file, request);
    try {
      const path = file.path;
      if (!this.isPathIndexed(path)) {
        const removed = this.environments.has(path);
        this.writeIndexEntry(path);
        if (removed && this.indexReady) this.recoverVisibleEmbeds();
        return [];
      }
      const openEditor = this.activeEditorFor(file);
      const text = openEditor ? openEditor.getValue() : await this.app.vault.cachedRead(file);
      if (generation !== this._indexGen || this.fileIndexRequests.get(file) !== request) return [];
      if (file.path !== path || this.app.vault.getAbstractFileByPath(path) !== file) return [];
      if (!this.isPathIndexed(path)) {
        const removed = this.environments.has(path);
        this.writeIndexEntry(path);
        if (removed && this.indexReady) this.recoverVisibleEmbeds();
        return [];
      }
      const items = core.scanEnvironments(text, path, this.getAllowedTypes()).map(entry => ({ ...entry, file }));
      this.writeIndexEntry(path, items, this.scanDiscoveredTypes(text));
      if (this.indexReady) this.recoverVisibleEmbeds();
      return items;
    } catch (e) {
      return [];
    } finally {
      if (this.fileIndexRequests.get(file) === request) this.fileIndexRequests.delete(file);
    }
  }

  async ensureIndexReady({ flushScheduled = true } = {}) {
    while (!this.indexReady && !this._unloaded) {
      if (this._reindexTimer) {
        if (!flushScheduled) return false;
        clearTimeout(this._reindexTimer);
        this._reindexTimer = null;
      }
      const status = await this.buildInitialIndex();
      if (status === 'error') return false;
    }
    return this.indexReady && !this._unloaded;
  }

  async getEnvironments() {
    while (await this.ensureIndexReady()) {
      if (!this.indexReady) continue;
      const generation = this._indexGen;
      // Open Markdown editors (active tab or split panes/background tabs) can have unsaved callout changes.
      const openFiles = new Map();
      const leaves = this.app.workspace.getLeavesOfType?.('markdown') || [];
      for (const leaf of leaves) {
        const view = leaf?.view;
        const leafFile = view instanceof MarkdownView ? view.file : null;
        if (leafFile?.extension === 'md' && this.isPathIndexed(leafFile.path)) {
          openFiles.set(leafFile.path, leafFile);
        }
      }
      const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
      const activeFile = activeView?.file;
      if (activeFile?.extension === 'md' && this.isPathIndexed(activeFile.path)) {
        openFiles.set(activeFile.path, activeFile);
      }
      for (const file of openFiles.values()) {
        await this.updateFileIndex(file);
      }
      if (this.indexReady && generation === this._indexGen) {
        return Array.from(this.environments.values()).flat();
      }
    }
    return [];
  }

  getEmptyIndexNotice() {
    const filter = this.getFolderFilter();
    const hasTypeFilter = Boolean(this.getAllowedTypes());
    const hasFolderFilter = filter.included.length > 0 || filter.excluded.length > 0;
    if (hasTypeFilter && hasFolderFilter) {
      return 'No callouts found matching your current type and folder filters.';
    }
    if (hasTypeFilter) {
      return 'No callouts found matching your current callout type filter.';
    }
    if (hasFolderFilter) {
      return 'No callouts found matching your current folder filters.';
    }
    return 'No callouts found in vault.';
  }

  async searchCallouts() {
    try {
      const items = await this.getEnvironments();
      if (!items.length) {
        new Notice(this.getEmptyIndexNotice());
        return;
      }
      const activePath = this.app.workspace.getActiveFile()?.path || '';
      new EnvironmentPicker(
        this.app,
        items,
        async target => {
          try {
            const file = target.file;
            const editor = this.activeEditorFor(file);
            const text = editor ? editor.getValue() : await this.app.vault.cachedRead(file);
            const current = core.findSameEnvironment(text, target);
            await this.openCalloutCleanly(file, current, { newLeaf: false });
          } catch (error) {
            new Notice(error instanceof Error ? error.message : String(error), 8500);
          }
        },
        'Search callouts…',
        activePath
      ).open();
    } catch (error) {
      new Notice(error instanceof Error ? error.message : String(error));
    }
  }

  async handleUnifiedCommand(editor, view) {
    const selected = editor.getSelection();
    if (selected && selected.length > 0) {
      const validation = core.validateSelectionForLink(selected);
      if (!validation.valid) {
        new Notice(validation.message);
        return;
      }
      await this.pickAndInsert(editor, view, 'link');
    } else {
      await this.pickAndInsert(editor, view, 'embed');
    }
  }

  async pickAndInsert(editor, view, mode) {
    const source = view.file;
    if (!source || source.extension !== 'md') {
      new Notice('Open a Markdown note first.');
      return;
    }

    const selected = editor.getSelection();
    if (mode === 'link') {
      const validation = core.validateSelectionForLink(selected);
      if (!validation.valid) {
        new Notice(validation.message);
        return;
      }
    }

    const from = editor.getCursor('from');
    const to = editor.getCursor('to');
    let start = editor.posToOffset(from);
    let end = editor.posToOffset(to);
    const originalSelection = editor.getValue().slice(start, end);
    let cursorOffset = start;

    try {
      const items = await this.getEnvironments();
      if (!items.length) {
        new Notice(this.getEmptyIndexNotice());
        return;
      }

      const activePath = this.app.workspace.getActiveFile()?.path || '';
      new EnvironmentPicker(
        this.app,
        items,
        async target => {
          try {
            const sameNote = target.file.path === source.path;

            // Prevent recursive self-embeds (e.g. embedding a definition inside itself)
            if (mode === 'embed' && sameNote) {
              if (core.detectSelfEmbed(target, target.file.path, source.path, cursorOffset)) {
                throw new Error('Cannot embed a callout inside itself.');
              }
            }

            // Concurrency safety: check selection hasn't shifted for links
            if (mode === 'link' && editor.getValue().slice(start, end) !== originalSelection) {
              throw new Error('The selected text changed. Try again.');
            }

            const ensured = await this.ensureIdFor(target, sameNote ? editor : null);

            // If a block ID was inserted into the same note above our cursor/selection, shift offsets
            if (sameNote && ensured.insertionOffset !== null) {
              if (ensured.insertionOffset <= start) {
                start += ensured.insertion.length;
                end += ensured.insertion.length;
              }
              if (ensured.insertionOffset <= cursorOffset) {
                cursorOffset += ensured.insertion.length;
              }
            }

            // Use Obsidian's metadataCache.fileToLinktext for vault-consistent links
            const linkPath = sameNote
              ? ''
              : this.app.metadataCache.fileToLinktext(target.file, source.path, false);

            if (mode === 'link') {
              const replacement = core.buildWikiLink(linkPath, ensured.id, selected || target.title, sameNote);
              editor.replaceRange(replacement, editor.offsetToPos(start), editor.offsetToPos(end));
              new Notice('Linked to callout.');
            } else {
              const embedSyntax = core.buildEmbed(linkPath, ensured.id, sameNote);
              const currentDoc = editor.getValue();
              const ins = core.calculateEmbedInsertion(currentDoc, cursorOffset, embedSyntax);
              editor.replaceRange(ins.insertionText, editor.offsetToPos(ins.replaceStart), editor.offsetToPos(ins.replaceEnd));
              editor.setCursor(editor.offsetToPos(ins.newCursorOffset));
              new Notice('Inserted synchronized callout.');
            }
          } catch (e) {
            new Notice(e instanceof Error ? e.message : String(e), 8500);
          }
        },
        mode === 'link' ? 'Link selection to a callout…' : 'Embed a synchronized callout…',
        activePath
      ).open();
    } catch (e) {
      new Notice(e instanceof Error ? e.message : String(e));
    }
  }

  async ensureIdFor(target, editor) {
    const reservedIds = [...this.environments.values()].flatMap(items => items.map(item => item.id));

    try {
      if (editor) {
        const result = core.ensureBlockId(editor.getValue(), target, reservedIds);
        if (result.insertionOffset !== null) {
          editor.replaceRange(result.insertion, editor.offsetToPos(result.insertionOffset));
          if (target.file) await this.updateFileIndex(target.file);
        }
        return result;
      }
      const open = this.activeEditorFor(target.file);
      if (open) return await this.ensureIdFor(target, open);

      let result;
      await this.app.vault.process(target.file, text => {
        result = core.ensureBlockId(text, target, reservedIds);
        return result.text;
      });
      if (result?.insertionOffset !== null && target.file) {
        await this.updateFileIndex(target.file);
      }
      return result;
    } catch (err) {
      if (target?.file) void this.updateFileIndex(target.file);
      throw err;
    }
  }

  async editAtCursor(editor, view) {
    if (!view.file) return;
    const cursor = editor.getCursor();
    const currentLine = editor.getLine(cursor.line);

    // 1. Try cursor line
    let link = core.findEmbedAtLine(currentLine, cursor.ch);

    // 2. If not found, try previous line or next line (Live Preview adjacent positioning)
    if (!link && cursor.line > 0) {
      link = core.findEmbedAtLine(editor.getLine(cursor.line - 1), 0);
    }
    if (!link && cursor.line < editor.lineCount() - 1) {
      link = core.findEmbedAtLine(editor.getLine(cursor.line + 1), 0);
    }

    if (link) {
      await this.editEmbedTarget(link, view.file);
      return;
    }

    // 3. Fallback: find all embeds in document and let user choose
    const allEmbeds = core.findEmbedsInText(editor.getValue());
    if (allEmbeds.length === 1) {
      await this.editEmbedTarget(allEmbeds[0], view.file);
      return;
    }
    if (allEmbeds.length > 1) {
      new EmbedSelectionModal(this.app, allEmbeds, embed => {
        void this.editEmbedTarget(embed, view.file);
      }).open();
      return;
    }

    new Notice('No embedded callout found in this note.');
  }

  async editEmbedTarget(link, currentFile, view = null) {
    const resolved = await this.resolveEditableCallout(link, currentFile.path);
    if (!resolved) return;
    const { file: targetFile } = resolved;

    // Try finding the rendered embed element in the current active leaf to edit in place
    const activeView = view || this.app.workspace.getActiveViewOfType(MarkdownView);
    if (activeView && activeView.contentEl) {
      const embeds = activeView.contentEl.querySelectorAll('.internal-embed');
      for (let i = 0; i < embeds.length; i++) {
        const src = embeds[i].getAttribute('src') || '';
        if (embedNavigation.parseEmbedSrc(src)?.id === link.id) {
          void this.startInPlaceEdit(embeds[i], link, { sourcePath: currentFile.path });
          return;
        }
      }
    }

    // Fallback: open modal
    new EditCalloutModal(this.app, this, targetFile, resolved).open();
  }

  async saveEditedCallout(file, original, replacement) {
    const open = this.activeEditorFor(file);
    if (open) {
      const previous = open.getValue();
      const plan = core.planEnvironmentEdit(previous, original, replacement);
      if (plan.replacement !== previous.slice(plan.start, plan.end)) {
        open.replaceRange(plan.replacement, open.offsetToPos(plan.start), open.offsetToPos(plan.end));
      }
      const leaf = this.app.workspace.getLeavesOfType('markdown').find(l => l.view?.file?.path === file.path);
      if (leaf?.view?.save) {
        await leaf.view.save();
      } else if (leaf?.view?.requestSave) {
        leaf.view.requestSave();
      }
      await this.updateFileIndex(file);
      return;
    }

    await this.app.vault.process(file, current => {
      const updated = core.replaceEnvironment(current, original, replacement);
      return updated;
    });
    await this.updateFileIndex(file);
  }

  resolveCallout(link, sourcePath) {
    const named = link.path
      ? this.app.metadataCache.getFirstLinkpathDest(link.path, sourcePath)
      : this.app.vault.getAbstractFileByPath(sourcePath);
    if (named instanceof TFile && !this.isPathIndexed(named.path)) return null;
    const exact = (this.environments.get(named?.path) ?? []).filter(item => item.id === link.id);
    if (exact.length) return exact.length === 1 ? exact[0] : null;
    return this.findMovedCallout(link.id, named);
  }

  findMovedCallout(id, named) {
    let match;
    const folderFilter = this.getFolderFilter();
    for (const items of this.environments.values()) {
      for (const item of items) {
        if (item.id !== id || item.file === named || !core.isPathAllowed(item.filePath, folderFilter)) continue;
        if (match) return null;
        match = item;
      }
    }
    return match ?? null;
  }

  async readCalloutsById(file, id) {
    const path = file.path;
    const revision = file.stat?.mtime;
    let pending = this.excludedSourceReads.get(file);
    if (!pending || pending.path !== path || pending.revision !== revision) {
      const openEditor = this.activeEditorFor(file);
      const promise = (async () => {
        const text = openEditor ? openEditor.getValue() : await this.app.vault.cachedRead(file);
        return core.scanEnvironments(text, path);
      })();
      pending = { path, revision, promise };
      this.excludedSourceReads.set(file, pending);
    }
    try {
      const callouts = await pending.promise;
      if (file.path !== path || file.stat?.mtime !== revision || this.app.vault.getAbstractFileByPath(path) !== file) return null;
      return callouts
        .filter(item => item.id === id)
        .map(item => ({ ...item, file }));
    } catch (_) {
      return null;
    } finally {
      if (this.excludedSourceReads.get(file) === pending) this.excludedSourceReads.delete(file);
    }
  }

  async resolveEditableCallout(link, sourcePath) {
    await this.ensureIndexReady();
    const named = link.path
      ? this.app.metadataCache.getFirstLinkpathDest(link.path, sourcePath)
      : this.app.vault.getAbstractFileByPath(sourcePath);
    if (named instanceof TFile && named.extension === 'md') {
      if (this.isPathIndexed(named.path)) {
        await this.updateFileIndex(named);
      } else {
        // Read on-demand for explicit existing embeds pointing outside folder filters
        // without adding those files into the vault search index.
        const matches = await this.readCalloutsById(named, link.id);
        const direct = this.getUniqueAllowedCallout(matches);
        if (direct) return direct;
        if (matches?.length === 0 && link.path && this.mayRecoverMovedCallout(named, link.id)) {
          const moved = this.findMovedCallout(link.id, named);
          if (moved) {
            await this.updateFileIndex(moved.file);
            const current = this.findMovedCallout(link.id, named);
            if (current) return current;
          }
        }
        new Notice(`Could not find a unique source callout for ^${link.id}.`);
        return null;
      }
    }
    const candidate = this.resolveCallout(link, sourcePath);
    if (candidate && candidate.file !== named) await this.updateFileIndex(candidate.file);
    const resolved = this.resolveCallout(link, sourcePath);
    if (!resolved) new Notice(`Could not find a unique source callout for ^${link.id}.`);
    return resolved;
  }

  mayRecoverMovedCallout(file, id) {
    const cache = this.app.metadataCache.getFileCache(file);
    return cache && !cache.blocks?.[id] && !cache.blocks?.[id.toLowerCase()];
  }

  getUniqueAllowedCallout(matches) {
    if (matches?.length !== 1) return null;
    const allowed = this.getAllowedTypes();
    return !allowed || allowed.has(matches[0].type) ? matches[0] : null;
  }

  removeRecoveredEmbed(embed, record) {
    this.recoveredEmbeds.delete(embed);
    record.component.unload();
    record.wrapper.remove();
    embed.classList.remove('cl-replaced-embed');
    for (const errorText of embed.querySelectorAll(':scope > .cl-native-embed-text')) {
      errorText.replaceWith(...errorText.childNodes);
    }
  }

  mountRecoveredEmbed(embed, wrapper) {
    for (const node of [...embed.childNodes]) {
      if (node.nodeType !== 3 || !node.textContent.trim()) continue;
      const errorText = embed.ownerDocument.createElement('span');
      errorText.className = 'cl-native-embed-text';
      node.replaceWith(errorText);
      errorText.append(node);
    }
    embed.append(wrapper);
    embed.classList.add('cl-replaced-embed');
  }

  addEmbedCleanup(embedEl, fn) {
    if (!this.embedCleanups) return;
    let fns = this.embedCleanups.get(embedEl);
    if (!fns) {
      fns = new Set();
      this.embedCleanups.set(embedEl, fns);
    }
    fns.add(fn);
  }

  recoverVisibleEmbeds() {
    if (!this.indexReady) return;
    if (this.embedCleanups) {
      for (const [embed, fns] of this.embedCleanups) {
        if (!embed.isConnected) {
          for (const fn of fns) fn();
          this.embedCleanups.delete(embed);
        }
      }
    }
    for (const [embed, record] of this.recoveredEmbeds) {
      if (!embed.isConnected) this.removeRecoveredEmbed(embed, record);
    }
    for (const embed of document.querySelectorAll('.internal-embed.is-loaded[src*="#^"]')) {
      const src = embed.getAttribute('src');
      const match = /^(.*?)#\^([a-zA-Z0-9-]+)$/.exec(src);
      const previous = this.recoveredEmbeds.get(embed);
      const sourcePath = this.embedSources.get(embed) || this.app.workspace.getLeavesOfType('markdown')
        .find(({ view }) => view.containerEl.contains(embed))?.view.file?.path;
      let target;
      if (match && sourcePath && !embed.querySelector(':scope > :not(.cl-recovered-embed) .callout')) {
        const [, path, id] = match;
        const named = path
          ? this.app.metadataCache.getFirstLinkpathDest(path, sourcePath)
          : this.app.vault.getAbstractFileByPath(sourcePath);
        const blocks = named && this.app.metadataCache.getFileCache(named)?.blocks;
        const block = blocks && (blocks[id] || blocks[id.toLowerCase()]);
        if ((!block || embed.classList.contains('mod-empty') || embed.textContent.includes('Unable to find')) &&
            !embed.closest(`.cl-recovered-embed[data-anchor="${id}"]`)) {
          if (named instanceof TFile && !this.isPathIndexed(named.path)) {
            const lookup = this.lookupExcludedEmbed(embed, src, named, id);
            if (!lookup.ready) continue;
            target = this.getUniqueAllowedCallout(lookup.matches);
            if (lookup.matches?.length === 0 && path && this.mayRecoverMovedCallout(named, id)) {
              target = this.findMovedCallout(id, named);
            }
          } else {
            target = this.resolveCallout({ path, id }, sourcePath);
          }
        }
      }
      if (target && previous?.path === target.file.path && previous.snippet === target.snippet) {
        if (previous.ready && previous.wrapper.parentElement !== embed) this.mountRecoveredEmbed(embed, previous.wrapper);
        continue;
      }
      if (previous) this.removeRecoveredEmbed(embed, previous);
      if (!target) continue;

      const wrapper = embed.ownerDocument.createElement('div');
      wrapper.className = 'cl-callout-embed cl-recovered-embed';
      wrapper.dataset.anchor = match[2];
      wrapper.setAttribute('src', src);
      wrapper.addEventListener('click', event => event.stopPropagation());
      const component = new Component();
      component.load();
      const record = { wrapper, component, path: target.file.path, snippet: target.snippet };
      this.recoveredEmbeds.set(embed, record);
      const markdown = core.formatCallout({ ...target, title: target.rawTitle });
      void MarkdownRenderer.render(this.app, markdown, wrapper, target.file.path, component).then(() => {
        if (this.recoveredEmbeds.get(embed) !== record || !embed.isConnected) return;
        this.attachButtonToEmbed(wrapper, { sourcePath });
        record.ready = true;
        this.mountRecoveredEmbed(embed, wrapper);
      }).catch(error => {
        if (this.recoveredEmbeds.get(embed) === record) this.removeRecoveredEmbed(embed, record);
        console.error('Callout Links: could not render moved callout', error);
      });
    }
  }

  lookupExcludedEmbed(embed, src, file, id) {
    const revision = file.stat?.mtime;
    const previous = this.excludedEmbedLookups.get(embed);
    if (previous?.src === src && previous.file === file && previous.path === file.path &&
        previous.revision === revision) return previous;

    const lookup = { src, file, path: file.path, revision, ready: false, matches: null };
    this.excludedEmbedLookups.set(embed, lookup);
    void this.readCalloutsById(file, id).then(matches => {
      if (this._unloaded || this.excludedEmbedLookups.get(embed) !== lookup || !embed.isConnected) return;
      lookup.matches = matches;
      lookup.ready = true;
      if (this._embedRecoveryFrame == null) {
        this._embedRecoveryFrame = requestAnimationFrame(() => {
          this._embedRecoveryFrame = null;
          this.recoverVisibleEmbeds();
        });
      }
    });
    return lookup;
  }

  attachEditButtonsToEmbeds(el, ctx) {
    // Look for transclusions with callouts
    const embeds = el.querySelectorAll ? el.querySelectorAll('.internal-embed') : [];
    if (!embeds.length && el.classList && el.classList.contains('internal-embed')) {
      this.attachButtonToEmbed(el, ctx);
    }
    for (let i = 0; i < embeds.length; i++) {
      this.attachButtonToEmbed(embeds[i], ctx);
    }
  }

  resolveSourceLinkTarget(linkPath, blockId, sourcePath) {
    if (!linkPath) return null;
    const idLower = blockId.toLowerCase();
    const named = this.app.metadataCache.getFirstLinkpathDest(linkPath, sourcePath);
    if (named instanceof TFile) {
      const cache = this.app.metadataCache.getFileCache(named);
      if (!cache?.blocks || cache.blocks[idLower]) {
        return { file: named, id: blockId };
      }
    }
    const indexed = this.resolveCallout({ path: linkPath, id: blockId }, sourcePath);
    if (indexed?.file instanceof TFile) {
      return { file: indexed.file, id: blockId };
    }
    return named instanceof TFile ? { file: named, id: blockId } : null;
  }

  findCalloutReferences(sourceFilePath, blockId) {
    if (!sourceFilePath || !blockId) return [];
    const targetNeedle = `#^${blockId.toLowerCase()}`;
    const resolvedLinks = this.app.metadataCache?.resolvedLinks || {};
    const results = [];

    for (const [fromPath, targets] of Object.entries(resolvedLinks)) {
      if (!targets || !targets[sourceFilePath]) continue;
      const fromFile = this.app.vault.getAbstractFileByPath(fromPath);
      if (!(fromFile instanceof TFile)) continue;
      const cache = this.app.metadataCache.getFileCache(fromFile);
      if (!cache) continue;
      const allRefs = [...(cache.links || []), ...(cache.embeds || [])];
      let matchCount = 0;
      let firstLine = 0;
      for (const ref of allRefs) {
        const rawLink = String(ref.link || '');
        const hashIdx = rawLink.indexOf('#^');
        if (hashIdx === -1) continue;
        if (rawLink.slice(hashIdx).toLowerCase() !== targetNeedle) continue;
        const linkPath = rawLink.slice(0, hashIdx);
        const destPath = linkPath
          ? this.app.metadataCache.getFirstLinkpathDest(linkPath, fromPath)?.path
          : fromPath;
        if (destPath !== sourceFilePath) continue;
        if (matchCount === 0 && ref.position?.start?.line !== undefined) {
          firstLine = ref.position.start.line;
        }
        matchCount++;
      }
      if (matchCount > 0) {
        results.push({ file: fromFile, path: fromPath, basename: fromFile.basename, count: matchCount, line: firstLine });
      }
    }

    return results.sort((a, b) => a.basename.localeCompare(b.basename));
  }

  hideCalloutRefPopover() {
    if (this._refHideTimer) {
      clearTimeout(this._refHideTimer);
      this._refHideTimer = null;
    }
    if (this._refPopover) {
      this._refPopover.remove();
      this._refPopover = null;
    }
    this._refPopoverCallout = null;
  }

  scheduleHideCalloutRefPopover() {
    if (this._refHideTimer) clearTimeout(this._refHideTimer);
    this._refHideTimer = setTimeout(() => {
      this.hideCalloutRefPopover();
    }, 180);
  }

  handleCalloutReferenceHover(event) {
    if (!this.settings?.showCalloutReferences) {
      this.hideCalloutRefPopover();
      return;
    }
    if (typeof window !== 'undefined' && window.matchMedia?.('(hover: none)').matches) {
      return;
    }
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    if (target.closest('.cl-ref-popover')) {
      if (this._refHideTimer) { clearTimeout(this._refHideTimer); this._refHideTimer = null; }
      return;
    }
    const callout = target.closest('.callout[data-callout]');
    if (!callout || callout.closest('.internal-embed, .modal, .prompt')) {
      if (this._refPopover) this.scheduleHideCalloutRefPopover();
      return;
    }
    if (callout === this._refPopoverCallout && this._refPopover?.isConnected) {
      if (this._refHideTimer) { clearTimeout(this._refHideTimer); this._refHideTimer = null; }
      return;
    }

    const leafView = this.app.workspace
      .getLeavesOfType('markdown')
      .map(l => l.view)
      .find(v => v instanceof MarkdownView && v.containerEl.contains(callout));
    const file = leafView?.file;
    if (!file) return;
    if (!this.indexReady || !this.isPathIndexed(file.path)) {
      if (this._refPopover) this.scheduleHideCalloutRefPopover();
      return;
    }

    const envs = this.environments?.get(file.path) || [];
    if (!envs.length) return;

    const type = (callout.getAttribute('data-callout') || '').toLowerCase();
    const titleEl = callout.querySelector(':scope > .callout-title > .callout-title-inner');
    const titleText = (titleEl?.textContent || '').trim().toLowerCase();

    const matched = envs.find(e => e.id && e.type === type && e.title.trim().toLowerCase() === titleText)
      || (envs.filter(e => e.id && e.type === type).length === 1 ? envs.find(e => e.id && e.type === type) : null);
    if (!matched?.id) {
      if (this._refPopover) this.scheduleHideCalloutRefPopover();
      return;
    }

    const refs = this.findCalloutReferences(file.path, matched.id);
    if (!refs.length) {
      if (this._refPopover) this.scheduleHideCalloutRefPopover();
      return;
    }

    this.hideCalloutRefPopover();
    this._refPopoverCallout = callout;

    const popover = document.body.createDiv({ cls: 'cl-ref-popover' });
    const header = popover.createDiv({ cls: 'cl-ref-popover-header' });
    header.setText(refs.length === 1 ? 'Referenced in 1 note' : `Referenced in ${refs.length} notes`);

    const list = popover.createDiv({ cls: 'cl-ref-popover-list' });
    for (const ref of refs) {
      const btn = list.createEl('button', {
        cls: 'cl-ref-popover-item',
        attr: { type: 'button' },
      });
      btn.createSpan({ text: ref.basename, cls: 'cl-ref-popover-name' });
      if (ref.count > 1) {
        btn.createSpan({ text: `×${ref.count}`, cls: 'cl-ref-popover-count' });
      }
      btn.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        const newLeaf = Keymap?.isModEvent
          ? Keymap.isModEvent(e)
          : Boolean(e.metaKey || e.ctrlKey);
        const targetLeaf = this.app.workspace.getLeaf(newLeaf);
        void targetLeaf.openFile(ref.file, { active: true, eState: { line: ref.line } });
        this.hideCalloutRefPopover();
      });
    }

    const rect = callout.getBoundingClientRect();
    const popWidth = popover.offsetWidth || 230;
    const popHeight = popover.offsetHeight || 120;
    const left = Math.max(12, Math.min(window.innerWidth - popWidth - 12, rect.right - popWidth));
    const top = Math.max(12, Math.min(window.innerHeight - popHeight - 12, rect.top - 6));
    popover.style.left = `${left}px`;
    popover.style.top = `${top}px`;

    popover.addEventListener('mouseenter', () => {
      if (this._refHideTimer) { clearTimeout(this._refHideTimer); this._refHideTimer = null; }
    });
    popover.addEventListener('mouseleave', () => this.scheduleHideCalloutRefPopover());

    this._refPopover = popover;
  }

  handleCalloutLinkClick(event) {
    if (event.button !== 0 || event.defaultPrevented) return;
    const targetEl = event.target;
    if (!(targetEl instanceof HTMLElement)) return;
    if (targetEl.closest('.prompt, .modal, .cl-embed-edit-btn, .cl-source-title-link')) return;

    const isMod = Keymap?.isModEvent
      ? Keymap.isModEvent(event)
      : Boolean(event.metaKey || event.ctrlKey);

    let href = null;
    let openNewLeaf = false;

    const readingLink = targetEl.closest('a.internal-link[data-href*="#^"]');
    if (readingLink) {
      href = readingLink.getAttribute('data-href');
      openNewLeaf = isMod;
    } else if (isMod) {
      const editorLink = targetEl.closest('.cm-hmd-internal-link, .cm-underline');
      if (editorLink) {
        const targetView = this.getActiveOrTargetMarkdownView(editorLink);
        if (targetView && targetView.containerEl.contains(editorLink)) {
          href = this.resolveLinktextAtElement(targetView, editorLink, event);
          openNewLeaf = Boolean(event.shiftKey);
        }
      }
    }

    if (!href || !href.includes('#^')) return;
    const parsed = embedNavigation.parseEmbedSrc(href);
    if (!parsed) return;

    const sourcePath =
      this.getActiveOrTargetMarkdownView(targetEl)?.file?.path ||
      this.app.workspace.getActiveFile()?.path ||
      '';
    const resolvedEnv = this.resolveCallout(parsed, sourcePath);
    if (!resolvedEnv?.file) return;

    event.preventDefault();
    event.stopPropagation();
    void this.openCalloutCleanly(resolvedEnv.file, resolvedEnv, { newLeaf: openNewLeaf });
  }

  async openCalloutCleanly(file, targetEnv, { newLeaf = false } = {}) {
    const leaf = this.app.workspace.getLeaf(newLeaf);
    await leaf.openFile(file, { active: true });

    const view = leaf.view;
    if (!(view instanceof MarkdownView)) return;

    const editor = view.editor;
    const text = editor ? editor.getValue() : await this.app.vault.cachedRead(file);
    let current = targetEnv;
    try {
      current = core.findSameEnvironment(text, targetEnv);
    } catch (_) {}

    const startLine = text.slice(0, current.start).split('\n').length - 1;
    const endLine = text.slice(0, Math.max(current.start, current.end - 1)).split('\n').length - 1;

    if (view.getMode && view.getMode() === 'preview') {
      await leaf.openFile(file, {
        active: true,
        eState: { line: startLine, ...(current.id ? { subpath: `#^${current.id}` } : {}) },
      });
      return;
    }

    if (editor) {
      // Place cursor strictly outside the callout so Live Preview keeps it rendered and readable
      const lineCount = editor.lineCount();
      const safeLine = startLine > 0
        ? startLine - 1
        : Math.min(endLine + 1, Math.max(0, lineCount - 1));
      editor.setCursor({ line: safeLine, ch: 0 });
      editor.scrollIntoView(
        { from: { line: startLine, ch: 0 }, to: { line: endLine, ch: 0 } },
        true
      );
      this.flashRenderedCallout(view.containerEl, current);
    }
  }

  flashRenderedCallout(containerEl, env) {
    if (!containerEl || !env) return;
    const targetType = (env.type || '').toLowerCase();
    const targetTitle = (env.title || '').trim().toLowerCase();

    const tryFlash = (attempt = 0) => {
      const callouts = [...containerEl.querySelectorAll(`.callout[data-callout="${targetType}"]`)].filter(
        el => !el.closest('.internal-embed')
      );
      let match = callouts.find(el => {
        const inner = el.querySelector(':scope > .callout-title > .callout-title-inner');
        return inner && inner.textContent.trim().toLowerCase() === targetTitle;
      });
      if (!match && callouts.length === 1) match = callouts[0];
      if (!match) {
        if (attempt < 15) requestAnimationFrame(() => tryFlash(attempt + 1));
        return;
      }
      const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      match.scrollIntoView({ block: 'center', behavior: reducedMotion ? 'auto' : 'smooth' });
      match.classList.remove('cl-callout-flash');
      void match.offsetWidth;
      match.classList.add('cl-callout-flash');
      setTimeout(() => match.classList.remove('cl-callout-flash'), 1250);
    };

    requestAnimationFrame(() => tryFlash(0));
  }

  async navigateToCalloutSource(link, sourcePath, event) {
    const resolved = this.resolveSourceLinkTarget(link.path, link.id, sourcePath);
    if (!resolved?.file) return;
    if (sourcePath && resolved.file.path === sourcePath) return;

    const newLeaf = Keymap?.isModEvent
      ? Keymap.isModEvent(event)
      : Boolean(event?.metaKey || event?.ctrlKey || event?.button === 1);
    const env = this.resolveCallout({ path: resolved.file.path, id: resolved.id }, sourcePath);
    if (env) {
      await this.openCalloutCleanly(resolved.file, env, { newLeaf });
      return;
    }
    const leaf = this.app.workspace.getLeaf(newLeaf);
    await leaf.openFile(resolved.file, {
      active: true,
      eState: { subpath: `#^${resolved.id}` },
    });
  }

  attachButtonToEmbed(embedEl, ctx) {
    const src = embedEl.getAttribute('src');
    const parsedSrc = embedNavigation.parseEmbedSrc(src);
    if (!parsedSrc) return;
    if (ctx?.sourcePath) this.embedSources.set(embedEl, ctx.sourcePath);

    // Check if the embedded content is a math callout owned directly by embedEl
    const callout = [...embedEl.querySelectorAll('.callout')].find(
      el => el.closest('.internal-embed, .cl-recovered-embed') === embedEl
    );
    if (!callout) {
      if (!embedEl._clObserver) {
        embedEl._clObserver = new MutationObserver(() => {
          const found = [...embedEl.querySelectorAll('.callout')].find(
            el => el.closest('.internal-embed, .cl-recovered-embed') === embedEl
          );
          if (found) {
            embedEl._clObserver.disconnect();
            delete embedEl._clObserver;
            this.attachButtonToEmbed(embedEl, ctx);
          }
        });
        embedEl._clObserver.observe(embedEl, { childList: true, subtree: true });
        const obsTimer = setTimeout(() => {
          if (embedEl._clObserver) {
            embedEl._clObserver.disconnect();
            delete embedEl._clObserver;
          }
        }, 5000);
        this.addEmbedCleanup(embedEl, () => {
          clearTimeout(obsTimer);
          if (embedEl._clObserver) {
            embedEl._clObserver.disconnect();
            delete embedEl._clObserver;
          }
        });
      }
      return;
    }

    const calloutType = callout.getAttribute('data-callout');
    const allowed = this.getAllowedTypes();
    if (!calloutType || (allowed && !allowed.has(calloutType.toLowerCase()))) return;

    // Tag the embed wrapper so CSS cleanly eliminates transclusion framing
    embedEl.addClass('cl-callout-embed');

    const linkPath = parsedSrc.path;
    const blockId = parsedSrc.id;

    // Double-click to edit in-place
    if (!embedEl._clDblClickAttached) {
      embedEl._clDblClickAttached = true;
      const editorBlock = embedEl.parentElement;
      const isEditorBlock = editorBlock?.classList.contains('cm-embed-block');
      if (isEditorBlock) editorBlock.classList.add('cl-callout-embed-block');
      const onDblClick = e => {
        if (callout.hasClass('cl-in-place-editing')) return;
        if (embedNavigation.isInteractiveControl(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
        void this.startInPlaceEdit(embedEl, { path: linkPath, id: blockId }, ctx);
      };
      embedEl.addEventListener('dblclick', onDblClick);
      this.addEmbedCleanup(embedEl, () => {
        embedEl.removeEventListener('dblclick', onDblClick);
        delete embedEl._clDblClickAttached;
        embedEl.removeClass('cl-callout-embed');
        if (isEditorBlock && !editorBlock.querySelector(':scope > .internal-embed.cl-callout-embed')) {
          editorBlock.classList.remove('cl-callout-embed-block');
        }
      });
    }

    const calloutTitle = callout.querySelector(':scope > .callout-title');
    if (!calloutTitle) return;

    if (this.settings.enableTitleLinks) {
      const sourcePath =
        ctx?.sourcePath ||
        this.embedSources.get(embedEl) ||
        this.app.workspace
          .getLeavesOfType('markdown')
          .find(({ view }) => view.containerEl.contains(embedEl))?.view.file?.path ||
        this.app.workspace.getActiveFile()?.path ||
        '';
      const target = this.resolveSourceLinkTarget(linkPath, blockId, sourcePath);
      if (target?.file && target.file.path !== sourcePath) {
        const liveTitleInner =
          calloutTitle.querySelector(':scope > .callout-title-inner') ||
          calloutTitle.querySelector('.callout-title-inner');
        if (!liveTitleInner?._clSourceLinkAttached) {
          const prevDetach = this.embedTitleDetachers?.get?.(embedEl);
          if (prevDetach) {
            this.titleDetachers?.delete?.(prevDetach);
            this.embedTitleDetachers?.delete?.(embedEl);
            prevDetach();
          }
          const detach = embedNavigation.attachSourceTitleLink({
            embedEl,
            callout,
            calloutTitle,
            targetPath: target.file.path,
            blockId: target.id,
            targetBasename: target.file.basename,
            calloutType,
            isModEvent: event =>
              Keymap?.isModEvent
                ? Keymap.isModEvent(event)
                : Boolean(event?.metaKey || event?.ctrlKey || event?.button === 1),
            onNavigate: event =>
              this.navigateToCalloutSource({ path: linkPath, id: blockId }, sourcePath, event),
          });
          if (detach) {
            this.titleDetachers?.add?.(detach);
            this.embedTitleDetachers?.set?.(embedEl, detach);
          }
        }
      }
    }

    if (calloutTitle.querySelector(':scope > .cl-embed-edit-btn') || embedEl.querySelector('.cl-embed-edit-btn')) return;

    const btn = createEl('button', {
      cls: 'cl-embed-edit-btn clickable-icon',
      attr: {
        type: 'button',
        'aria-label': 'Edit source callout',
      },
    });
    setIcon(btn, 'pencil');

    btn.addEventListener('mousedown', e => {
      e.preventDefault();
      e.stopPropagation();
    });

    btn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      void this.startInPlaceEdit(embedEl, { path: linkPath, id: blockId }, ctx);
    });

    calloutTitle.appendChild(btn);
    this.addEmbedCleanup(embedEl, () => btn.remove());
  }

  async startInPlaceEdit(embedEl, link, ctx) {
    const currentFilePath = ctx?.sourcePath || this.app.workspace.getActiveFile()?.path || '';
    const targetEnv = await this.resolveEditableCallout(link, currentFilePath);
    if (!targetEnv) return;
    const targetFile = targetEnv.file;

    const callout = embedEl.querySelector('.callout');
    if (!callout) {
      new EditCalloutModal(this.app, this, targetFile, targetEnv).open();
      return;
    }

    const contentEl = callout.querySelector('.callout-content');
    if (!contentEl) {
      new EditCalloutModal(this.app, this, targetFile, targetEnv).open();
      return;
    }

    if (callout.hasClass('cl-in-place-editing')) return;
    callout.addClass('cl-in-place-editing');

    // Parse callout body and title
    const parsed = core.parseCalloutBody(targetEnv.snippet);
    let initialBody = parsed ? parsed.body : targetEnv.body;

    // Save previous DOM nodes for fast cancellation
    const savedNodes = Array.from(contentEl.childNodes);

    // Empty content and build inline editor
    contentEl.empty();
    const wrapper = contentEl.createDiv({ cls: 'cl-inline-editor-wrap' });

    const textarea = wrapper.createEl('textarea', {
      cls: 'cl-inline-textarea',
      attr: {
        placeholder: 'Callout content (Markdown and LaTeX supported)…',
        spellcheck: 'false',
      },
    });
    textarea.value = initialBody;

    const adjustHeight = () => {
      textarea.style.height = 'auto';
      textarea.style.height = Math.max(90, textarea.scrollHeight + 4) + 'px';
    };
    textarea.addEventListener('input', adjustHeight);
    setTimeout(adjustHeight, 0);

    // Toolbar
    const toolbar = wrapper.createDiv({ cls: 'cl-inline-actions' });
    toolbar.createSpan({
      cls: 'cl-inline-hint',
      text: `${Platform?.isMacOS ? '⌘' : 'Ctrl+'}Enter to save · Esc to cancel`,
    });

    const btnGroup = toolbar.createDiv({ cls: 'cl-inline-buttons' });

    const cancelBtn = btnGroup.createEl('button', {
      cls: 'cl-inline-btn cl-inline-cancel',
      text: 'Cancel',
      attr: { type: 'button' },
    });

    const advancedBtn = btnGroup.createEl('button', {
      cls: 'cl-inline-btn cl-inline-advanced',
      text: 'Advanced…',
      attr: {
        type: 'button',
        'aria-label': 'Open full modal to edit title, callout type, or fold state',
      },
    });

    const saveBtn = btnGroup.createEl('button', {
      cls: 'cl-inline-btn cl-inline-save mod-cta',
      text: 'Save',
      attr: { type: 'button' },
    });

    let isClosed = false;
    const cancel = () => {
      if (isClosed) return;
      isClosed = true;
      callout.removeClass('cl-in-place-editing');
      contentEl.empty();
      for (const node of savedNodes) {
        contentEl.appendChild(node);
      }
    };

    cancelBtn.addEventListener('mousedown', e => {
      e.preventDefault();
      e.stopPropagation();
    });
    cancelBtn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      cancel();
    });

    advancedBtn.addEventListener('mousedown', e => {
      e.preventDefault();
      e.stopPropagation();
    });
    advancedBtn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      cancel();
      new EditCalloutModal(this.app, this, targetFile, targetEnv).open();
    });

    const doSave = async () => {
      if (isClosed) return;
      saveBtn.disabled = true;
      cancelBtn.disabled = true;
      saveBtn.setText('Saving…');

      try {
        const newBody = textarea.value;
        const formatted = core.formatCallout({
          type: parsed?.type || targetEnv.type,
          fold: parsed?.fold || targetEnv.fold,
          title: parsed ? parsed.title : targetEnv.rawTitle,
          body: newBody,
        });
        const replacement = formatted.trimEnd() + '\n> ^' + targetEnv.id + '\n';

        await this.saveEditedCallout(targetFile, targetEnv, replacement);
        new Notice(`Updated ${targetEnv.type} in ${targetFile.basename}.`);

        isClosed = true;
        callout.removeClass('cl-in-place-editing');
        contentEl.empty();
        if (embedEl._clInlineRenderComp) {
          this.removeChild(embedEl._clInlineRenderComp);
          embedEl._clInlineRenderComp = null;
        }
        const renderComp = new Component();
        embedEl._clInlineRenderComp = renderComp;
        this.addChild(renderComp);
        this.addEmbedCleanup(embedEl, () => {
          if (embedEl._clInlineRenderComp === renderComp) {
            embedEl._clInlineRenderComp = null;
          }
          this.removeChild(renderComp);
        });
        await MarkdownRenderer.render(
          this.app,
          newBody,
          contentEl,
          targetFile.path,
          renderComp
        );
      } catch (err) {
        saveBtn.disabled = false;
        cancelBtn.disabled = false;
        saveBtn.setText('Save');
        new Notice(err instanceof Error ? err.message : String(err), 8000);
      }
    };

    saveBtn.addEventListener('mousedown', e => {
      e.preventDefault();
      e.stopPropagation();
    });
    saveBtn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      void doSave();
    });

    textarea.addEventListener(
      'keydown',
      e => {
        const isEnter = e.key === 'Enter' || e.keyCode === 13 || e.code === 'Enter';
        if (e.key === 'Escape' || e.keyCode === 27) {
          e.preventDefault();
          e.stopPropagation();
          cancel();
        } else if (isEnter && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          e.stopPropagation();
          void doSave();
        } else if (e.key === 'Tab') {
          e.preventDefault();
          e.stopPropagation();
          const start = textarea.selectionStart;
          const end = textarea.selectionEnd;
          textarea.setRangeText('  ', start, end, 'end');
          adjustHeight();
        }
      },
      { capture: true }
    );

    // Stop events inside inline editor from bubbling up to parent CodeMirror editor
    wrapper.addEventListener('click', e => e.stopPropagation());
    wrapper.addEventListener('dblclick', e => e.stopPropagation());
    wrapper.addEventListener('mousedown', e => e.stopPropagation());
    wrapper.addEventListener('pointerdown', e => e.stopPropagation());
    wrapper.addEventListener('keydown', e => e.stopPropagation());
    wrapper.addEventListener('keyup', e => e.stopPropagation());

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    }, 50);
  }

};

