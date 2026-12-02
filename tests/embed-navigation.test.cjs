'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseEmbedSrc, isInteractiveControl, attachSourceTitleLink } = require('../src/embed-navigation');

function fakeElement(tag, { classes = [], attrs = {}, children = [] } = {}) {
  const classSet = new Set(classes);
  const attrMap = new Map(Object.entries(attrs));
  const listeners = new Map();
  const el = {
    tagName: tag.toUpperCase(),
    parentElement: null,
    children,
    tabIndex: -1,
    classList: {
      add: (...c) => c.forEach(x => classSet.add(x)),
      remove: (...c) => c.forEach(x => classSet.delete(x)),
      contains: c => classSet.has(c),
    },
    setAttribute: (k, v) => attrMap.set(k, String(v)),
    getAttribute: k => (attrMap.has(k) ? attrMap.get(k) : null),
    removeAttribute: k => attrMap.delete(k),
    addEventListener: (type, fn) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener: (type, fn) => {
      listeners.get(type)?.delete(fn);
    },
    dispatch(type, event = {}) {
      const ev = {
        button: 0,
        detail: 1,
        target: el,
        preventDefault() {
          this.defaultPrevented = true;
        },
        stopPropagation() {
          this.propagationStopped = true;
        },
        ...event,
      };
      for (const fn of listeners.get(type) || []) fn(ev);
      return ev;
    },
    closest(selector) {
      let cur = el;
      while (cur) {
        const hit = selector.split(',').some(sel => {
          sel = sel.trim();
          if (sel.startsWith('.')) return cur.classList.contains(sel.slice(1));
          return cur.tagName.toLowerCase() === sel.toLowerCase();
        });
        if (hit) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    querySelector(selector) {
      if (selector.includes('.callout-title-inner')) {
        return children.find(c => c.classList.contains('callout-title-inner')) || null;
      }
      return null;
    },
    contains(node) {
      let cur = node;
      while (cur) {
        if (cur === el) return true;
        cur = cur.parentElement;
      }
      return false;
    },
  };
  for (const child of children) child.parentElement = el;
  return el;
}

test('parseEmbedSrc extracts path and block id', () => {
  assert.deepEqual(parseEmbedSrc('Algebra/Rings#^def-ring'), { path: 'Algebra/Rings', id: 'def-ring' });
  assert.deepEqual(parseEmbedSrc('#^thm-1'), { path: '', id: 'thm-1' });
  assert.equal(parseEmbedSrc('Algebra/Rings'), null);
  assert.equal(parseEmbedSrc('Algebra/Rings#^'), null);
});

test('isInteractiveControl ignores buttons, folds, and nested anchors', () => {
  const btn = fakeElement('div', { classes: ['cl-embed-edit-btn'] });
  const fold = fakeElement('div', { classes: ['callout-fold'] });
  const anchor = fakeElement('a');
  const title = fakeElement('div', { classes: ['callout-title-inner'] });
  assert.equal(isInteractiveControl(btn, title), true);
  assert.equal(isInteractiveControl(fold, title), true);
  assert.equal(isInteractiveControl(anchor, title), true);
  assert.equal(isInteractiveControl(title, title), false);
});

test('attachSourceTitleLink navigates on click, middle-click, and Enter, and cleans up on detach', () => {
  const titleInner = fakeElement('div', { classes: ['callout-title-inner'] });
  const calloutTitle = fakeElement('div', { classes: ['callout-title'], children: [titleInner] });
  const callout = fakeElement('div', { classes: ['callout'], children: [calloutTitle] });
  const embedEl = fakeElement('div', { classes: ['internal-embed'], children: [callout] });

  let calls = 0;
  const detach = attachSourceTitleLink({
    embedEl,
    callout,
    calloutTitle,
    targetPath: 'Algebra/Rings.md',
    blockId: 'def-ring',
    targetBasename: 'Rings',
    calloutType: 'definition',
    clickDelayMs: 0,
    onNavigate: () => {
      calls++;
    },
  });

  assert.equal(typeof detach, 'function');
  assert.equal(titleInner.getAttribute('role'), 'link');
  assert.equal(titleInner.getAttribute('aria-label'), 'Open definition in Rings');
  assert.equal(titleInner.getAttribute('title'), null);

  titleInner.dispatch('click', { button: 0 });
  assert.equal(calls, 1);

  titleInner.dispatch('auxclick', { button: 1 });
  assert.equal(calls, 2);

  titleInner.dispatch('keydown', { key: 'Enter' });
  assert.equal(calls, 3);

  detach();
  assert.equal(titleInner.getAttribute('role'), null);
  titleInner.dispatch('click', { button: 0 });
  assert.equal(calls, 3);
});
