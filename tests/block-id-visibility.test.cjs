'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const { generatedBlockIdRanges } = require('../src/core.js');
const { editorExtension } = require('../src/block-id-visibility.js');

const generatedCallout = '> [!definition] Generated\n\n^def-generated';
const manualCallout = '> [!definition] Written by hand\n\n^def-manual';
const markdown = `${generatedCallout}\n\n${manualCallout}\n`;

test('only unique standalone callout IDs matching a generated name can be hidden', () => {
  const tracked = generatedBlockIdRanges(markdown.replaceAll('\n', '\r\n'));
  assert.equal(tracked.length, 1);
  assert.equal(markdown.replaceAll('\n', '\r\n').slice(tracked[0].from, tracked[0].to), '^def-generated');
  assert.equal(generatedBlockIdRanges(generatedCallout + "-2").length, 1);
  assert.equal(generatedBlockIdRanges(generatedCallout + "-10").length, 1);
  assert.equal(generatedBlockIdRanges(generatedCallout + "-1").length, 0);
  assert.deepEqual(generatedBlockIdRanges(`${markdown}\n  ^def-generated\n`), []);
  assert.deepEqual(generatedBlockIdRanges('Manual paragraph ^def-generated'), []);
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
  const from = markdown.indexOf('^def-generated');
  assert.deepEqual(extension.decorations, [
    { from, to: from + '^def-generated'.length, className: 'cl-hidden-block-id' },
  ]);
  extension.update({ state: state(from) });
  assert.deepEqual(extension.decorations, []);
  extension.update({ state: state(0, false) });
  assert.deepEqual(extension.decorations, []);
  plugin.settings.hideGeneratedBlockIds = false;
  extension.update({ state: state(0) });
  assert.deepEqual(extension.decorations, []);
  extension.destroy();
  assert.equal(plugin.blockIdViews.size, 0);
});
