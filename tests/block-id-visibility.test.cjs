'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const { generatedBlockIdRanges } = require('../src/core.js');
const { editorExtension } = require('../src/block-id-visibility.js');

const generatedCallout = '> [!definition] Generated\n\n^def-generated';
const renamedCallout = '> [!definition] Linear Groups\n\n^def-linear';
const manualCallout = '> [!definition] Written by hand\n\n^def-manual';
const markdown = `${generatedCallout}\n\n${renamedCallout}\n\n${manualCallout}\n`;

test('unique standalone block IDs attached to callouts are hidden even if title or slug differs', () => {
  const crlf = markdown.replaceAll('\n', '\r\n');
  const tracked = generatedBlockIdRanges(crlf);
  assert.deepEqual(
    tracked.map(({ from, to }) => crlf.slice(from, to)),
    ['^def-generated', '^def-linear', '^def-manual']
  );

  // Older slug forms and numeric suffixes still hide cleanly
  assert.equal(generatedBlockIdRanges(generatedCallout + '-2').length, 1);
  assert.equal(generatedBlockIdRanges(generatedCallout + '-10').length, 1);
  assert.equal(generatedBlockIdRanges("> [!theorem] Lagrange's Theorem\n\n^thm-lagranges-theorem").length, 1);

  // Duplicate IDs (including an indented duplicate) are excluded, while other unique callout IDs remain hidden
  const dupTracked = generatedBlockIdRanges(`${generatedCallout}\n\n  ^def-generated\n`);
  assert.deepEqual(dupTracked, []);

  // Non-callout IDs, fenced code blocks, indented callouts, and quoted callout IDs stay visible
  assert.deepEqual(generatedBlockIdRanges('Manual paragraph ^def-generated'), []);
  assert.deepEqual(generatedBlockIdRanges('Manual paragraph\n\n^para-id\n'), []);
  assert.deepEqual(generatedBlockIdRanges('```md\n' + generatedCallout + '\n```'), []);
  assert.deepEqual(generatedBlockIdRanges('    > [!definition] Generated\n    > Example\n\n^def-generated\n'), []);
  assert.deepEqual(generatedBlockIdRanges('\t> [!definition] Generated\n\n^def-generated\n'), []);
  assert.deepEqual(generatedBlockIdRanges('> [!definition] Generated\n> ^def-generated'), []);
});

test('editing view reveals a matching ID on selection, toggle off, or Source mode', () => {
  const originalLoad = Module._load;
  Module._load = function (name, ...args) {
    if (name !== '@codemirror/view') return originalLoad.call(this, name, ...args);
    return {
      Decoration: {
        none: [],
        set: ranges => ranges,
        mark: ({ class: className }) => ({ range: (from, to) => ({ from, to, className }) }),
      },
      ViewPlugin: { fromClass: Constructor => Constructor },
    };
  };

  const livePreviewField = Symbol('live preview');
  const plugin = {
    blockIdViews: new Set(),
    settings: { hideGeneratedBlockIds: true },
  };
  let Visibility;
  try {
    Visibility = editorExtension(plugin, livePreviewField, generatedBlockIdRanges);
  } finally {
    Module._load = originalLoad;
  }

  const doc = {
    toString: () => markdown,
    lineAt(offset) {
      const from = markdown.lastIndexOf('\n', offset - 1) + 1;
      const next = markdown.indexOf('\n', offset);
      return { from, to: next < 0 ? markdown.length : next };
    },
  };
  const state = (cursor, livePreview = true) => ({
    doc,
    selection: { ranges: [{ from: cursor, to: cursor }] },
    field: field => field === livePreviewField && livePreview,
  });

  const view = { state: state(0) };
  const extension = new Visibility(view);
  const generatedFrom = markdown.indexOf('^def-generated');
  const linearFrom = markdown.indexOf('^def-linear');
  const manualFrom = markdown.indexOf('^def-manual');
  assert.deepEqual(extension.decorations, [
    { from: generatedFrom, to: generatedFrom + '^def-generated'.length, className: 'cl-hidden-block-id' },
    { from: linearFrom, to: linearFrom + '^def-linear'.length, className: 'cl-hidden-block-id' },
    { from: manualFrom, to: manualFrom + '^def-manual'.length, className: 'cl-hidden-block-id' },
  ]);
  extension.update({ state: state(generatedFrom) });
  assert.deepEqual(extension.decorations, [
    { from: linearFrom, to: linearFrom + '^def-linear'.length, className: 'cl-hidden-block-id' },
    { from: manualFrom, to: manualFrom + '^def-manual'.length, className: 'cl-hidden-block-id' },
  ]);
  extension.update({ state: state(0, false) });
  assert.deepEqual(extension.decorations, []);
  plugin.settings.hideGeneratedBlockIds = false;
  extension.update({ state: state(0) });
  assert.deepEqual(extension.decorations, []);
  extension.destroy();
  assert.equal(plugin.blockIdViews.size, 0);
});
