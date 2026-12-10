const { test } = require('node:test');
const assert = require('node:assert/strict');
const core = require('../src/core.js');

const text = `# Notes

> [!definition] Ring
> A set $R$ with two operations.

> [!theorem]+ Lagrange's Theorem
> Let $H \\le G$.

An ordinary paragraph.
`;

test('indexes only mathematical callouts and preserves multi-line spans', () => {
  const found = core.scanEnvironments(text, 'Algebra.md');
  assert.equal(found.length, 2);
  assert.equal(found[0].type, 'definition');
  assert.equal(found[0].title, 'Ring');
  assert.equal(found[0].rawTitle, 'Ring');
  assert.equal(found[0].fold, null);
  assert.equal(found[0].body, 'A set $R$ with two operations.');

  assert.equal(found[1].type, 'theorem');
  assert.equal(found[1].title, "Lagrange's Theorem");
  assert.equal(found[1].fold, '+');
  assert.equal(found[1].body, 'Let $H \\le G$.');
  assert.equal(found[1].snippet, "> [!theorem]+ Lagrange's Theorem\n> Let $H \\le G$.\n");
});

test('recognizes all 9 mathematical environment types case-insensitively', () => {
  const allTypes = `
> [!DEFINITION] Def 1
> content

> [!Theorem] Thm 2
> content

> [!proposition] Prop 3
> content

> [!Lemma] Lem 4
> content

> [!COROLLARY] Cor 5
> content

> [!remark] Rem 6
> content

> [!Axiom] Ax 7
> content

> [!conjecture] Conj 8
> content

> [!notation] Not 9
> content
`;
  const found = core.scanEnvironments(allTypes);
  assert.equal(found.length, 9);
  assert.deepEqual(
    found.map(f => f.type),
    ['definition', 'theorem', 'proposition', 'lemma', 'corollary', 'remark', 'axiom', 'conjecture', 'notation']
  );
});

test('detects fold indicators + and -', () => {
  const sample = `
> [!theorem]+ Foldable Expanded
> Body

> [!remark]- Collapsed observation
> Body
`;
  const found = core.scanEnvironments(sample);
  assert.equal(found[0].fold, '+');
  assert.equal(found[1].fold, '-');
});

test('handles callouts without a title cleanly', () => {
  const sample = `
> [!lemma]
> Unnamed lemma.
`;
  const found = core.scanEnvironments(sample);
  assert.equal(found.length, 1);
  assert.equal(found[0].type, 'lemma');
  assert.equal(found[0].title, 'Lemma');
  assert.equal(found[0].rawTitle, '');
});

test('detects existing block IDs in all supported positions', () => {
  const sample = `
> [!definition] Case 1 Separate
> Body 1

^def-case-1

> [!theorem] Case 2 Adjacent
> Body 2
^thm-case-2

> [!proposition] Case 3 Inline Quoted
> Body 3 ^prop-case-3

> [!lemma] Case 4 Standalone Quoted Line
> Body 4
> ^lem-case-4
`;
  const found = core.scanEnvironments(sample);
  assert.equal(found.length, 4);
  assert.equal(found[0].id, 'def-case-1');
  assert.equal(found[1].id, 'thm-case-2');
  assert.equal(found[2].id, 'prop-case-3');
  assert.equal(found[3].id, 'lem-case-4');
});

test('creates stable, Obsidian-compatible ids for whole callouts', () => {
  const env = core.scanEnvironments(text, 'Algebra.md')[0];
  const updated = core.ensureBlockId(text, env);
  assert.equal(updated.id, 'def-ring');
  assert.match(updated.text, /> A set \$R\$ with two operations\.\n\n\^def-ring\n\n> \[!theorem\]/);
  const rescanned = core.scanEnvironments(updated.text, 'Algebra.md')[0];
  assert.equal(rescanned.id, 'def-ring');
  const again = core.ensureBlockId(updated.text, rescanned);
  assert.equal(again.text, updated.text);
  assert.equal(again.insertionOffset, null);
});

test('slugifies LaTeX math and special characters cleanly in IDs', () => {
  assert.equal(core.slug("1.2 Bézout's identity"), '1-2-bezout-s-identity');
  assert.equal(core.slug('$\\sigma$-algebra'), 'sigma-algebra');
  assert.equal(core.slug('$a^2 + b^2 = c^2$'), 'a-2-b-2-c-2');
  assert.equal(core.slug('\\gcd(a,b)'), 'gcd-a-b');
});

test('handles a callout that ends at EOF', () => {
  const raw = '> [!remark] Notice\n> Important.';
  const result = core.ensureBlockId(raw, core.scanEnvironments(raw)[0]);
  assert.equal(result.text, `${raw}\n\n^rem-notice\n`);
  assert.equal(core.scanEnvironments(result.text)[0].id, 'rem-notice');
});

test('does not collide with an existing ID', () => {
  const raw = `${text}\n> ^def-ring\n`;
  const result = core.ensureBlockId(raw, core.scanEnvironments(raw)[0]);
  assert.equal(result.id, 'def-ring-2');
});

test('links and embeds use native wiki-link syntax', () => {
  assert.equal(core.buildWikiLink('MATH/Abstract Algebra.md', 'def-ring', 'ring', false), '[[MATH/Abstract Algebra#^def-ring|ring]]');
  assert.equal(core.buildWikiLink('MATH/Abstract Algebra.md', 'def-ring', 'ring', true), '[[#^def-ring|ring]]');
  assert.equal(core.buildEmbed('MATH/Abstract Algebra.md', 'def-ring', true), '![[#^def-ring]]');
  assert.deepEqual(core.findEmbedAtLine('![[MATH/Abstract Algebra#^def-ring]]', 9), {
    path: 'MATH/Abstract Algebra',
    id: 'def-ring',
    rawMatch: '![[MATH/Abstract Algebra#^def-ring]]',
    index: 0,
    length: 36,
  });
});

test('findEmbedsInText discovers all callout transclusions in a file', () => {
  const doc = `# Lecture Notes\n\n![[Algebra#^def-ring]]\n\nSome text.\n\n![[Geometry#^thm-pythagoras]]\n`;
  const embeds = core.findEmbedsInText(doc);
  assert.equal(embeds.length, 2);
  assert.equal(embeds[0].path, 'Algebra');
  assert.equal(embeds[0].id, 'def-ring');
  assert.equal(embeds[0].line, 2);
  assert.equal(embeds[1].path, 'Geometry');
  assert.equal(embeds[1].id, 'thm-pythagoras');
  assert.equal(embeds[1].line, 6);
});

test('parseCalloutBody and formatCallout roundtrip faithfully', () => {
  const raw = '> [!theorem]+ Bézout\'s identity\n> For integers $a,b$, not both zero, there exist $x,y\\in\\mathbb Z$:\n>\n> $$ax+by=\\gcd(a,b).$$\n';
  const parsed = core.parseCalloutBody(raw);
  assert.equal(parsed.type, 'theorem');
  assert.equal(parsed.fold, '+');
  assert.equal(parsed.title, "Bézout's identity");
  assert.equal(
    parsed.body,
    'For integers $a,b$, not both zero, there exist $x,y\\in\\mathbb Z$:\n\n$$ax+by=\\gcd(a,b).$$'
  );

  const formatted = core.formatCallout(parsed);
  assert.equal(formatted, raw);
});

test('editing changes only the canonical callout, retaining the ID and other text', () => {
  const a = core.ensureBlockId(text, core.scanEnvironments(text)[0]);
  const original = core.scanEnvironments(a.text).find(e => e.id === 'def-ring');
  const next = core.replaceEnvironment(a.text, original, '> [!definition] Ring\n> An updated statement.');
  assert.match(next, /> An updated statement\.\n\n\^def-ring/);
  assert.match(next, /\[!theorem\]\+ Lagrange/);
  assert.equal(core.scanEnvironments(next).find(e => e.id === 'def-ring').title, 'Ring');
});

test('fails safely on concurrent changes or invalid edit', () => {
  const env = core.scanEnvironments(text)[0];
  assert.throws(() => core.replaceEnvironment(text.replace('two operations', 'three operations'), env, '> [!definition] Ring\n> edit'), /changed/);
  assert.throws(() => core.replaceEnvironment(text, env, 'not a callout'), /must begin/);
  assert.throws(() => core.replaceEnvironment(text, env, '> [!definition] Ring\nUnquoted line'), /begin with >/);
});

test('ignores headings and code fences; indexes all callouts by default and respects allowedTypes filter', () => {
  const raw = '# Ring\n\n> [!note] Tip\n> General callout.\n\n```md\n> [!theorem] Example only\n> Not indexed.\n```\n\n> [!definition] Ring\n> Real item.\n\n> [!quote] Newton\n> Standing on the shoulders of giants.\n';
  const all = core.scanEnvironments(raw);
  assert.equal(all.length, 3);
  assert.deepEqual(all.map(e => e.type), ['note', 'definition', 'quote']);

  const filtered = core.scanEnvironments(raw, 'Notes.md', 'definition, theorem');
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].type, 'definition');

  const quoteEnv = all.find(e => e.type === 'quote');
  const ensured = core.ensureBlockId(raw, quoteEnv);
  assert.equal(ensured.id, 'quote-newton');
});

test('CRLF notes preserve their line endings in anchors and edits', () => {
  const crlf = '> [!definition] Ring\r\n> Hello\r\n\r\nNext\r\n';
  const e = core.scanEnvironments(crlf)[0];
  const result = core.ensureBlockId(crlf, e);
  assert.match(result.text, /\r\n\r\n\^def-ring\r\n\r\nNext/);
});

test('edits are surgical and preserve a stable anchor when renaming the title', () => {
  const initial = core.ensureBlockId(text, core.scanEnvironments(text)[0]).text;
  const original = core.scanEnvironments(initial).find(e => e.id === 'def-ring');
  const plan = core.planEnvironmentEdit(initial, original, '> [!definition] Ring with identity\n> New body.');
  assert.equal(initial.slice(plan.start, plan.end), original.snippet);
  const result = initial.slice(0, plan.start) + plan.replacement + initial.slice(plan.end);
  assert.equal(core.scanEnvironments(result).find(e => e.id === 'def-ring').title, 'Ring with identity');
});

test('validateSelectionForLink validates single-line phrases and rejects invalid inputs', () => {
  assert.deepEqual(core.validateSelectionForLink('ring'), { valid: true });
  assert.deepEqual(core.validateSelectionForLink('Euclidean algorithm'), { valid: true });
  assert.deepEqual(core.validateSelectionForLink(''), { valid: false, reason: 'empty', message: 'No text selected.' });

  const multiline = core.validateSelectionForLink('first line\nsecond line');
  assert.equal(multiline.valid, false);
  assert.equal(multiline.reason, 'multiline');
  assert.match(multiline.message, /multi-line/);

  const brackets = core.validateSelectionForLink('bad [[link]]');
  assert.equal(brackets.valid, false);
  assert.equal(brackets.reason, 'delimiters');

  const pipe = core.validateSelectionForLink('bad|pipe');
  assert.equal(pipe.valid, false);
  assert.equal(pipe.reason, 'delimiters');
});

test('calculateEmbedInsertion handles blank lines, boundaries, and mid-paragraph splits cleanly', () => {
  // Case 1: Empty line
  const doc1 = `Paragraph one.\n\nParagraph two.\n`;
  const ins1 = core.calculateEmbedInsertion(doc1, 15, '![[Algebra#^def-ring]]');
  const result1 = doc1.slice(0, ins1.replaceStart) + ins1.insertionText + doc1.slice(ins1.replaceEnd);
  assert.equal(result1, `Paragraph one.\n\n![[Algebra#^def-ring]]\n\nParagraph two.\n`);

  // Case 2: Cursor in middle of a sentence (splits paragraph with clean blocks)
  const doc2 = `Every ring has an underlying additive group.`;
  const splitOffset = doc2.indexOf('has');
  const ins2 = core.calculateEmbedInsertion(doc2, splitOffset, '![[Algebra#^def-ring]]');
  const result2 = doc2.slice(0, ins2.replaceStart) + ins2.insertionText + doc2.slice(ins2.replaceEnd);
  assert.equal(result2, `Every ring \n\n![[Algebra#^def-ring]]\n\nhas an underlying additive group.`);

  // Case 3: Cursor at end of line
  const doc3 = `Heading text`;
  const ins3 = core.calculateEmbedInsertion(doc3, doc3.length, '![[Algebra#^def-ring]]');
  const result3 = doc3.slice(0, ins3.replaceStart) + ins3.insertionText + doc3.slice(ins3.replaceEnd);
  assert.equal(result3, `Heading text\n\n![[Algebra#^def-ring]]`);
});

test('detectSelfEmbed detects and prevents recursive self-embedding', () => {
  const note = `> [!definition] Ring\n> Body of ring definition.\n\nOrdinary text.\n`;
  const env = core.scanEnvironments(note, 'Algebra.md')[0];

  // Cursor inside the callout
  const insideOffset = note.indexOf('Body');
  assert.equal(core.detectSelfEmbed(env, 'Algebra.md', 'Algebra.md', insideOffset), true);

  // Cursor outside the callout in the same note
  const outsideOffset = note.indexOf('Ordinary text');
  assert.equal(core.detectSelfEmbed(env, 'Algebra.md', 'Algebra.md', outsideOffset), false);

  // Cursor in a different note
  assert.equal(core.detectSelfEmbed(env, 'Algebra.md', 'Homework.md', insideOffset), false);
});

test('findWikiLinkAt resolves wiki links, callout anchors, and aliases at character offsets', () => {
  const line = 'See [[Algebra#^def-ring|ring]] and [[#^thm-lagrange]] but not plain text.';
  
  // Offset inside first link
  const ringOffset = line.indexOf('def-ring');
  const link1 = core.findWikiLinkAt(line, ringOffset);
  assert.ok(link1);
  assert.equal(link1.linktext, 'Algebra#^def-ring');
  assert.equal(link1.displayText, 'ring');

  // Offset inside same-page callout link
  const lagrangeOffset = line.indexOf('thm-lagrange');
  const link2 = core.findWikiLinkAt(line, lagrangeOffset);
  assert.ok(link2);
  assert.equal(link2.linktext, '#^thm-lagrange');
  assert.equal(link2.displayText, '#^thm-lagrange');

  // Offset outside any link
  const outsideOffset = line.indexOf('plain text');
  assert.equal(core.findWikiLinkAt(line, outsideOffset), null);

  // Invalid line
  assert.equal(core.findWikiLinkAt('', 0), null);
  assert.equal(core.findWikiLinkAt(null, 0), null);
});

test('new anchors avoid vault-wide collisions and edits keep one standalone ID', () => {
  const original = '> [!definition] Ring\n> Body.\n';
  const generated = core.ensureBlockId(original, core.scanEnvironments(original)[0], ['def-ring']);
  assert.equal(generated.id, 'def-ring-2');
  const legacy = original + '> > ^def-ring\n';
  const edited = core.replaceEnvironment(legacy, core.scanEnvironments(legacy)[0], '> [!definition] Ring\n> Updated.\n> ^def-ring');
  assert.equal(edited, '> [!definition] Ring\n> Updated.\n\n^def-ring\n');
  assert.equal(core.scanEnvironments(edited)[0].externalId, true);
});

test('normalizeFolderPath and parseFolderList clean paths and ignore blank entries', () => {
  assert.equal(core.normalizeFolderPath('  /Templates/  '), 'Templates');
  assert.equal(core.normalizeFolderPath('\\Daily Notes\\2026\\'), 'Daily Notes/2026');
  assert.equal(core.normalizeFolderPath('Courses//Math///Algebra'), 'Courses/Math/Algebra');
  assert.equal(core.normalizeFolderPath('./Archive/Old/'), 'Archive/Old');
  assert.equal(core.normalizeFolderPath('.obsidian/snippets'), '.obsidian/snippets');
  assert.equal(core.normalizeFolderPath('   /   '), '');
  assert.equal(core.normalizeFolderPath('.'), '');
  assert.equal(core.normalizeFolderPath(null), '');

  const parsed = core.parseFolderList('\n  /Templates/ \n\n\\Daily Notes\\\n/\nNotes, Drafts/\nTemplates\n');
  assert.deepEqual(parsed, ['Templates', 'Daily Notes', 'Notes, Drafts']);

  assert.deepEqual(core.parseFolderList(['  /Courses/Math/ ', '', '  ']), ['Courses/Math']);
  assert.deepEqual(core.parseFolderList(''), []);
});

test('isPathInFolder matches nested files and blocks sibling prefix collisions', () => {
  assert.equal(core.isPathInFolder('Notes/foo.md', 'Notes'), true);
  assert.equal(core.isPathInFolder('Notes/sub/bar.md', 'Notes'), true);
  assert.equal(core.isPathInFolder('Notes-Archive/foo.md', 'Notes'), false);
  assert.equal(core.isPathInFolder('Notes.md', 'Notes'), false);
  assert.equal(core.isPathInFolder('Other/Notes/foo.md', 'Notes'), false);
  assert.equal(core.isPathInFolder('Courses/Math/Lecture 1.md', 'Courses/Math'), true);
  assert.equal(core.isPathInFolder('Courses/Math 2/Lecture 1.md', 'Courses/Math'), false);
  assert.equal(core.isPathInFolder('Notes\\sub\\bar.md', '/Notes/'), true);
  assert.equal(core.isPathInFolder('Root.md', ''), false);
});

test('isPathAllowed enforces empty defaults, include restriction, and exclude precedence', () => {
  // Empty defaults allow entire vault
  assert.equal(core.isPathAllowed('Root.md', { includedFolders: '', excludedFolders: '' }), true);
  assert.equal(core.isPathAllowed('Notes/foo.md', { includedFolders: ' \n / \n ', excludedFolders: '' }), true);

  // Include-only restricts to listed folders and their subfolders
  const includeOnly = { includedFolders: 'Notes\nCourses/Math/', excludedFolders: '' };
  assert.equal(core.isPathAllowed('Notes/foo.md', includeOnly), true);
  assert.equal(core.isPathAllowed('Notes/sub/bar.md', includeOnly), true);
  assert.equal(core.isPathAllowed('Courses/Math/Rings.md', includeOnly), true);
  assert.equal(core.isPathAllowed('Notes-Archive/foo.md', includeOnly), false);
  assert.equal(core.isPathAllowed('Courses/Physics/Optics.md', includeOnly), false);
  assert.equal(core.isPathAllowed('Root.md', includeOnly), false);

  // Exclude-only skips listed folders and subfolders
  const excludeOnly = { includedFolders: '', excludedFolders: 'Templates\nArchive\nDaily Notes' };
  assert.equal(core.isPathAllowed('Templates/Lecture.md', excludeOnly), false);
  assert.equal(core.isPathAllowed('Templates/Math/Def.md', excludeOnly), false);
  assert.equal(core.isPathAllowed('Templates-Custom/MyNote.md', excludeOnly), true);
  assert.equal(core.isPathAllowed('Courses/Algebra.md', excludeOnly), true);

  // Exclude always takes precedence over include (nested and identical folders)
  const both = core.createFolderFilter({
    includedFolders: 'Courses\nNotes',
    excludedFolders: 'Courses/Archive\nNotes',
  });
  assert.equal(core.isPathAllowed('Courses/Algebra.md', both), true);
  assert.equal(core.isPathAllowed('Courses/Archive/Old.md', both), false);
  assert.equal(core.isPathAllowed('Courses/Archive-2/Current.md', both), true);
  assert.equal(core.isPathAllowed('Notes/foo.md', both), false);
});

test('filterFolderSuggestions searches, ranks, deduplicates, and excludes already-selected folders', () => {
  const vaultFolders = [
    'School/Fall 2026/Semiconductor Devices',
    'School/Fall 2026/Solid State',
    'Templates',
    'Archive/Old',
    'Daily Notes',
    'Templates/',
  ];

  // Empty query returns sorted unique folders excluding already selected ones
  assert.deepEqual(
    core.filterFolderSuggestions(vaultFolders, '', ['Templates']),
    [
      'Archive/Old',
      'Daily Notes',
      'School/Fall 2026/Semiconductor Devices',
      'School/Fall 2026/Solid State',
    ]
  );

  // Basename prefix match ranks cleanly and supports multi-token queries
  assert.deepEqual(
    core.filterFolderSuggestions(vaultFolders, 'semi', []),
    ['School/Fall 2026/Semiconductor Devices']
  );
  assert.deepEqual(
    core.filterFolderSuggestions(vaultFolders, 'fall semi', []),
    ['School/Fall 2026/Semiconductor Devices']
  );
  assert.deepEqual(
    core.filterFolderSuggestions(vaultFolders, 'daily', ['Daily Notes']),
    []
  );
});

test('CRLF code fences close properly and inline triple-backticks do not swallow later callouts', () => {
  const crlfWithFence = [
    '```python',
    'x = 1',
    '```',
    '',
    '> [!equation] Force',
    '> $F = ma$',
    '',
    '```inline code``` on a line',
    '',
    '> [!equation] Energy',
    '> $E = mc^2$',
  ].join('\r\n');

  const items = core.scanEnvironments(crlfWithFence, 'Equations.md');
  assert.deepEqual(
    items.map(item => item.title),
    ['Force', 'Energy']
  );
});

test('findSameEnvironment, ensureBlockId, and planEnvironmentEdit tolerate LF/CRLF and EOF newline differences', () => {
  const lfDoc = '> [!equation] Force\n> $F = ma$\n\n> [!equation] Energy\n> $E = mc^2$';
  const crlfDoc = lfDoc.replace(/\n/g, '\r\n') + '\r\n';

  // Indexed from CM6 (LF), ensured/edited against disk (CRLF + trailing newline)
  const [forceLf, energyLf] = core.scanEnvironments(lfDoc, 'Equations.md');
  const ensured = core.ensureBlockId(crlfDoc, energyLf, []);
  assert.equal(ensured.id, 'equation-energy');
  assert.ok(ensured.text.includes('\r\n\r\n^equation-energy\r\n'));

  const planned = core.planEnvironmentEdit(crlfDoc, forceLf, '> [!equation] Force\n> $F = m a$');
  assert.ok(planned.replacement.includes('\r\n'));
  assert.ok(planned.replacement.includes('$F = m a$'));
});

test('findEmbedAtLine and findEmbedsInText detect same-note embeds ![[#^id]]', () => {
  const line = 'See ![[#^def-group]] and ![[Other#^thm-1|alias]].';
  const sameNote = core.findEmbedAtLine(line, 10);
  assert.equal(sameNote?.path, '');
  assert.equal(sameNote?.id, 'def-group');

  const all = core.findEmbedsInText(line);
  assert.deepEqual(
    all.map(e => ({ path: e.path, id: e.id })),
    [
      { path: '', id: 'def-group' },
      { path: 'Other', id: 'thm-1' },
    ]
  );
});
