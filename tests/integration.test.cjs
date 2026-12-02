const { test } = require('node:test');
const assert = require('node:assert/strict');
const core = require('../src/core.js');

test('preserves complex mathematical environments including LaTeX align blocks', () => {
  const complexMath = `# Advanced Algebra

> [!theorem] 2.1 First Isomorphism Theorem
> Let $\\varphi\\colon G\\to H$ be a group homomorphism.
> Then $\\ker(\\varphi)$ is a normal subgroup of $G$, and
> $$
> \\begin{aligned}
> G/\\ker(\\varphi) &\\cong \\operatorname{im}(\\varphi), \\\\
> g\\ker(\\varphi) &\\mapsto \\varphi(g).
> \\end{aligned}
> $$
>
> In particular, if $\\varphi$ is surjective, then $G/\\ker(\\varphi) \\cong H$.

Follow-up discussion.
`;

  const envs = core.scanEnvironments(complexMath, 'Algebra.md');
  assert.equal(envs.length, 1);
  const thm = envs[0];
  assert.equal(thm.type, 'theorem');
  assert.equal(thm.title, '2.1 First Isomorphism Theorem');
  assert.match(thm.body, /\\begin\{aligned\}/);

  const anchored = core.ensureBlockId(complexMath, thm);
  assert.equal(anchored.id, 'thm-2-1-first-isomorphism-theorem');
  assert.match(anchored.text, /\^thm-2-1-first-isomorphism-theorem/);

  // Edit body while keeping LaTeX align intact
  const target = core.scanEnvironments(anchored.text, 'Algebra.md')[0];
  const updatedBody = thm.body + '\n\n**Proof.** Standard canonical homomorphism.';
  const formatted = core.formatCallout({
    type: target.type,
    fold: target.fold,
    title: target.title,
    body: updatedBody,
  });

  const replaced = core.replaceEnvironment(anchored.text, target, formatted);
  assert.match(replaced, /\*\*Proof\.\*\* Standard canonical homomorphism\./);
  assert.match(replaced, /\^thm-2-1-first-isomorphism-theorem/);
  assert.match(replaced, /Follow-up discussion\./);
});

test('handles duplicate callout names across different notes without confusion', () => {
  const note1 = `> [!definition] Normal Subgroup\n> A subgroup $N\\trianglelefteq G$.\n`;
  const note2 = `> [!definition] Normal Subgroup\n> Equivalent definition via cosets.\n`;

  const env1 = core.scanEnvironments(note1, 'Notes/Algebra.md')[0];
  const env2 = core.scanEnvironments(note2, 'Notes/GroupTheory.md')[0];

  assert.equal(env1.title, env2.title);
  assert.notEqual(env1.body, env2.body);

  const anchored1 = core.ensureBlockId(note1, env1);
  const anchored2 = core.ensureBlockId(note2, env2);

  assert.equal(anchored1.id, 'def-normal-subgroup');
  assert.equal(anchored2.id, 'def-normal-subgroup');

  // Cross-note links reference respective files
  const link1 = core.buildWikiLink('Notes/Algebra.md', anchored1.id, 'normal subgroup', false);
  const link2 = core.buildWikiLink('Notes/GroupTheory.md', anchored2.id, 'normal subgroup', false);

  assert.equal(link1, '[[Notes/Algebra#^def-normal-subgroup|normal subgroup]]');
  assert.equal(link2, '[[Notes/GroupTheory#^def-normal-subgroup|normal subgroup]]');
});

test('never overwrites unrelated content before or after callout', () => {
  const document = `---
title: Rings and Ideals
author: Kolten
---

# Introduction

First paragraph before callout.

> [!proposition] Maximal Ideal
> An ideal $M \\subsetneq R$ is maximal iff $R/M$ is a field.

Middle paragraph between environments.

> [!corollary]
> Every proper ideal is contained in a maximal ideal.

Trailing footnotes or notes.
`;

  const envs = core.scanEnvironments(document, 'Rings.md');
  assert.equal(envs.length, 2);

  // Anchor first environment
  const docWithId = core.ensureBlockId(document, envs[0]).text;
  assert.match(docWithId, /^---\ntitle: Rings and Ideals/);
  assert.match(docWithId, /First paragraph before callout\./);
  assert.match(docWithId, /Middle paragraph between environments\./);
  assert.match(docWithId, /Trailing footnotes or notes\./);

  // Edit second environment
  const target2 = core.scanEnvironments(docWithId, 'Rings.md')[1];
  const newText = core.replaceEnvironment(
    docWithId,
    target2,
    '> [!corollary] Krull\'s Lemma\n> Every proper ideal in a commutative ring with unity is contained in a maximal ideal.'
  );

  assert.match(newText, /Krull\'s Lemma/);
  assert.match(newText, /Middle paragraph between environments\./);
  assert.match(newText, /Trailing footnotes or notes\./);
});

test('toggling fold state between unfolded, +, and - preserves content and ID', () => {
  const initial = `> [!theorem] Bézout's identity\n> $ax+by=\\gcd(a,b)$.\n\n^thm-bezout\n`;
  const env = core.scanEnvironments(initial)[0];

  // Make collapsible expanded (+)
  const expanded = core.replaceEnvironment(
    initial,
    env,
    core.formatCallout({ type: env.type, fold: '+', title: env.title, body: env.body })
  );
  assert.match(expanded, /> \[!theorem\]\+ Bézout's identity/);
  assert.match(expanded, /\^thm-bezout/);

  // Make collapsible collapsed (-)
  const envExpanded = core.scanEnvironments(expanded)[0];
  const collapsed = core.replaceEnvironment(
    expanded,
    envExpanded,
    core.formatCallout({ type: envExpanded.type, fold: '-', title: envExpanded.title, body: envExpanded.body })
  );
  assert.match(collapsed, /> \[!theorem\]- Bézout's identity/);
  assert.match(collapsed, /\^thm-bezout/);
});

test('handles adjacent callouts with no blank lines between them', () => {
  const adjacent = `> [!definition] Ring\n> Body 1\n> [!theorem] Field\n> Body 2\n`;
  const envs = core.scanEnvironments(adjacent);
  assert.equal(envs.length, 2);
  assert.equal(envs[0].type, 'definition');
  assert.equal(envs[1].type, 'theorem');
});

test('rejects edits when source callout was modified concurrently', () => {
  const doc = `> [!lemma] Lemma 1\n> Initial body.\n\n^lem-1\n`;
  const env = core.scanEnvironments(doc)[0];

  // Simulate concurrent background edit in another tab or sync
  const modifiedDoc = doc.replace('Initial body.', 'Concurrent edit by collaborator.');

  assert.throws(() => {
    core.replaceEnvironment(modifiedDoc, env, '> [!lemma] Lemma 1\n> My local change.\n');
  }, /changed while you were editing/);
});

test('unified command workflow: text selected creates link; no selection inserts embed', () => {
  const sourceDoc = `# Mathematics\n\n> [!definition] Ring\n> A ring is a set with two operations.\n`;
  const targetEnv = core.scanEnvironments(sourceDoc, 'Mathematics.md')[0];
  const anchored = core.ensureBlockId(sourceDoc, targetEnv);
  assert.equal(anchored.id, 'def-ring');

  // Case A: User highlights "ring" in a sentence
  const hostDoc = `Every ring has an underlying additive group.`;
  const selectionStart = hostDoc.indexOf('ring');
  const selectionEnd = selectionStart + 'ring'.length;
  const selectedText = hostDoc.slice(selectionStart, selectionEnd);

  // Validate selection
  const validation = core.validateSelectionForLink(selectedText);
  assert.equal(validation.valid, true);

  // Build link
  const link = core.buildWikiLink('Mathematics.md', anchored.id, selectedText, false);
  assert.equal(link, '[[Mathematics#^def-ring|ring]]');

  const afterLink = hostDoc.slice(0, selectionStart) + link + hostDoc.slice(selectionEnd);
  assert.equal(afterLink, 'Every [[Mathematics#^def-ring|ring]] has an underlying additive group.');

  // Case B: Cursor on empty line, no selection
  const emptyNote = `Notes for lecture:\n\n`;
  const cursorOffset = emptyNote.length;
  const embed = core.buildEmbed('Mathematics.md', anchored.id, false);
  assert.equal(embed, '![[Mathematics#^def-ring]]');

  const ins = core.calculateEmbedInsertion(emptyNote, cursorOffset, embed);
  const afterEmbed = emptyNote.slice(0, ins.replaceStart) + ins.insertionText + emptyNote.slice(ins.replaceEnd);
  assert.match(afterEmbed, /Notes for lecture:\n\n!\[\[Mathematics#\^def-ring\]\]/);

  // Both point to the single canonical definition ID
  assert.equal(core.findEmbedsInText(afterEmbed)[0].id, 'def-ring');
});

test('handles self-embed cycle protection in the same note', () => {
  const note = `# Lecture\n\n> [!theorem] Fermat\n> $a^p \\equiv a \\pmod p$.\n\n`;
  const env = core.scanEnvironments(note, 'NumberTheory.md')[0];
  const cursorInside = note.indexOf('$a^p');

  // Attempting to embed the theorem inside its own body is blocked
  const isSelf = core.detectSelfEmbed(env, 'NumberTheory.md', 'NumberTheory.md', cursorInside);
  assert.equal(isSelf, true);

  // Attempting to embed at the bottom of the note is allowed
  const cursorAtBottom = note.length;
  const isNotSelf = core.detectSelfEmbed(env, 'NumberTheory.md', 'NumberTheory.md', cursorAtBottom);
  assert.equal(isNotSelf, false);
});

test('editing mode hover preview distinguishes callout links and resolves target anchors', () => {
  const line = 'We use [[MATH4281–10-21-26#^thm-chinese-remainder-theorem|Chinese Remainder Theorem]] and [[#^def-ideal|ideal]] but skip [[AMOC Paper.pdf]].';

  // 1. Cross-note callout link
  const crtOffset = line.indexOf('Chinese Remainder');
  const crtLink = core.findWikiLinkAt(line, crtOffset);
  assert.ok(crtLink);
  assert.equal(crtLink.linktext, 'MATH4281–10-21-26#^thm-chinese-remainder-theorem');
  assert.equal(crtLink.linktext.includes('#^'), true);

  // 2. Same-note callout link
  const idealOffset = line.indexOf('ideal');
  const idealLink = core.findWikiLinkAt(line, idealOffset);
  assert.ok(idealLink);
  assert.equal(idealLink.linktext, '#^def-ideal');
  assert.equal(idealLink.linktext.includes('#^'), true);

  // 3. Non-callout regular link (e.g. PDF or normal note)
  const pdfOffset = line.indexOf('AMOC Paper');
  const pdfLink = core.findWikiLinkAt(line, pdfOffset);
  assert.ok(pdfLink);
  assert.equal(pdfLink.linktext, 'AMOC Paper.pdf');
  assert.equal(pdfLink.linktext.includes('#^'), false, 'Non-callout link must not trigger callout hover-link');
});


