'use strict';

function editorExtension(plugin, editorLivePreviewField, findRanges) {
  const { Decoration, ViewPlugin } = require('@codemirror/view');
  const hiddenId = Decoration.mark({ class: 'cl-hidden-block-id' });

  return ViewPlugin.fromClass(class {
    constructor(view) {
      this.view = view;
      plugin.blockIdViews.add(view);
      this.refresh(view.state);
    }

    update({ state }) {
      this.refresh(state);
    }

    destroy() {
      plugin.blockIdViews.delete(this.view);
    }

    refresh(state) {
      const livePreview = state.field(editorLivePreviewField, false);
      if (!livePreview || !plugin.settings.hideGeneratedBlockIds) {
        this.decorations = Decoration.none;
        this.doc = this.ranges = this.selection = null;
        return;
      }

      if (this.doc === state.doc && this.selection === state.selection) return;
      if (this.doc !== state.doc) {
        this.doc = state.doc;
        this.ranges = findRanges(state.doc.toString());
      }

      this.selection = state.selection;
      const selectedLines = state.selection.ranges.map(({ from, to }) => ({
        from: state.doc.lineAt(from).from,
        to: state.doc.lineAt(to).to,
      }));
      this.decorations = Decoration.set(this.ranges
        .filter(id => !selectedLines.some(line => line.from <= id.to && line.to >= id.from))
        .map(({ from, to }) => hiddenId.range(from, to)));
    }
  }, { decorations: value => value.decorations });
}

module.exports = { editorExtension };
