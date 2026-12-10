'use strict';

const TYPES = new Map([
  ['definition', 'def'],
  ['formula', 'formula'],
  ['theorem', 'thm'],
  ['proposition', 'prop'],
  ['lemma', 'lem'],
  ['corollary', 'cor'],
  ['remark', 'rem'],
  ['axiom', 'ax'],
  ['conjecture', 'conj'],
  ['notation', 'not'],
]);

const HEADER = /^[ \t]*>[ \t]*\[!([a-zA-Z][\w-]*)\]([+-])?(?:[ \t]+(.*?))?[ \t]*\r?$/;
const QUOTED_LINE = /^[ \t]*>/;
const QUOTED_ID = /^[ \t]*(?:>[ \t]*)+\^([a-zA-Z0-9-]+)[ \t]*\r?$/;
const BLOCK_ID = /^\^([a-zA-Z0-9-]+)\r?$/;
const INLINE_BLOCK_ID = /(?:^|\s)\^([a-zA-Z0-9-]+)[ \t]*\r?$/;

function linesWithOffsets(text) {
  const strings = text.split('\n');
  let offset = 0;
  return strings.map((raw, index) => {
    const line = { raw, start: offset, end: offset + raw.length + (index < strings.length - 1 ? 1 : 0) };
    offset = line.end;
    return line;
  });
}

function parseAllowedTypes(raw) {
  if (!raw) return null;
  if (raw instanceof Set) return raw.size ? raw : null;
  if (Array.isArray(raw)) {
    const set = new Set(raw.map(v => String(v || '').trim().toLowerCase()).filter(Boolean));
    return set.size ? set : null;
  }
  const set = new Set(
    String(raw)
      .split(/[,\n\r]+/)
      .map(v => v.trim().toLowerCase())
      .filter(Boolean)
  );
  return set.size ? set : null;
}

function parseCalloutHeader(line, allowedTypes = null) {
  const match = HEADER.exec(line);
  if (!match) return null;
  const rawType = match[1];
  const type = rawType.toLowerCase();
  const filter = parseAllowedTypes(allowedTypes);
  if (filter && !filter.has(type)) return null;
  const fold = match[2] || null;
  const rawTitle = (match[3] || '').trim();
  const title = rawTitle || type.charAt(0).toUpperCase() + type.slice(1);
  return { type, rawType, fold, title, rawTitle };
}

function unquoteCalloutBody(lines) {
  return lines.map(line => {
    // Strip leading `> ` or `>`
    return line.replace(/^[ \t]*>[ \t]?/, '');
  }).join('\n');
}

function formatCallout({ type, fold, title, body, newline = '\n' }) {
  const normType = (type || 'note').toLowerCase();
  const foldMarker = fold === '+' || fold === '-' ? fold : '';
  const titlePart = title && title.trim() ? ` ${title.trim()}` : '';
  const headerLine = `> [!${normType}]${foldMarker}${titlePart}`;
  
  if (body === undefined || body === null || body === '') {
    return headerLine + newline;
  }

  const rawLines = body.replace(/\r\n/g, '\n').split('\n');
  const quotedLines = rawLines.map(line => {
    if (line.trim() === '') return '>';
    return `> ${line}`;
  });

  return [headerLine, ...quotedLines].join(newline) + newline;
}

function parseCalloutBody(snippet) {
  const lines = snippet.replace(/\r\n/g, '\n').trimEnd().split('\n');
  const header = parseCalloutHeader(lines[0]);
  if (!header) return null;
  let bodyLines = lines.slice(1);
  if (bodyLines.length > 0 && QUOTED_ID.test(bodyLines[bodyLines.length - 1])) {
    bodyLines = bodyLines.slice(0, -1);
  }
  let body = unquoteCalloutBody(bodyLines);
  const trailingIdMatch = /(?:\r?\n)?[ \t]*\^([a-zA-Z0-9-]+)[ \t]*$/.exec(body);
  if (trailingIdMatch) {
    body = body.slice(0, trailingIdMatch.index).trimEnd();
  }
  return {
    type: header.type,
    fold: header.fold,
    title: header.rawTitle,
    body,
  };
}

function scanEnvironments(text, filePath = '', allowedTypes = null) {
  const lines = linesWithOffsets(text);
  const environments = [];
  let fence = null;

  for (let i = 0; i < lines.length; i++) {
    const codeFence = /^[ \t]{0,3}(`{3,}|~{3,})([^\r]*)\r?$/.exec(lines[i].raw);
    if (fence) {
      if (
        codeFence &&
        codeFence[1][0] === fence[0] &&
        codeFence[1].length >= fence.length &&
        /^[ \t]*\r?$/.test(codeFence[2] || '')
      ) {
        fence = null;
      }
      continue;
    }
    if (codeFence && !(codeFence[1][0] === '`' && (codeFence[2] || '').includes('`'))) {
      fence = codeFence[1];
      continue;
    }

    const header = parseCalloutHeader(lines[i].raw, allowedTypes);
    if (!header) continue;

    const startLine = i;
    let last = i;
    while (last + 1 < lines.length && QUOTED_LINE.test(lines[last + 1].raw)) {
      if (HEADER.test(lines[last + 1].raw)) {
        break;
      }
      last++;
    }

    const start = lines[startLine].start;
    const end = lines[last].end;
    const snippet = text.slice(start, end);

    // Detect block ID:
    // 1. Quoted block ID at end of callout: `> ^id` or `> ... ^id`
    let detectedId = null;
    let idQuotedLine = false;
    let externalId = false;
    const lastQuotedRaw = lines[last].raw.trim();
    const quotedInlineMatch = INLINE_BLOCK_ID.exec(lastQuotedRaw);
    if (quotedInlineMatch) {
      detectedId = quotedInlineMatch[1];
      if (QUOTED_ID.test(lines[last].raw)) {
        idQuotedLine = true;
      }
    }

    // 2. Trailing block ID on standalone line (adjacent or after empty lines)
    if (!detectedId) {
      let j = last + 1;
      while (j < lines.length && j <= last + 3 && lines[j].raw.trim() === '') j++;
      if (j < lines.length && j <= last + 4) {
        const blockMatch = BLOCK_ID.exec(lines[j].raw.trim());
        if (blockMatch) {
          detectedId = blockMatch[1];
          externalId = true;
        }
      }
    }

    const endLineForBody = idQuotedLine ? last : last + 1;
    const bodyLines = lines.slice(startLine + 1, endLineForBody).map(l => l.raw);
    const body = unquoteCalloutBody(bodyLines);

    environments.push({
      filePath,
      type: header.type,
      rawType: header.rawType,
      fold: header.fold,
      title: header.title,
      rawTitle: header.rawTitle,
      line: startLine,
      start,
      end,
      snippet,
      body,
      id: detectedId,
      externalId,
    });

    i = last;
  }
  return environments;
}

function slug(input) {
  return (input || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    // Replace backslashes, math delimiters and punctuation with spaces
    .replace(/[\$\{\}\\\^_\(\)\[\]\|]/g, ' ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
}

function blockIdBase(env) {
  const prefix = TYPES.get(env.type) || slug(env.type) || 'callout';
  const titleSlug = slug(env.title || env.rawTitle || '');
  return `${prefix}-${titleSlug || 'item'}`;
}

function uniqueId(env, text, reservedIds = []) {
  const base = blockIdBase(env);
  const ids = new Set(reservedIds);
  for (const match of text.matchAll(/(?:^|\s)\^([a-zA-Z0-9-]+)[ \t]*(?=\r?$)/gm)) ids.add(match[1]);
  let id = base;
  for (let n = 2; ids.has(id); n++) {
    id = `${base}-${n}`;
  }
  return id;
}

function normalizeSnippetForComparison(text) {
  return String(text || '').replace(/\r\n/g, '\n').replace(/\n$/, '');
}

function findSameEnvironment(text, original) {
  const matches = scanEnvironments(text, original.filePath);
  if (original.id) {
    const ids = matches.filter(item => item.id === original.id);
    if (ids.length === 1) return ids[0];
    throw new Error(`Reference ^${original.id} is missing or duplicated in its source note.`);
  }
  const targetSnippet = normalizeSnippetForComparison(original.snippet);
  const exact = matches.filter(item => normalizeSnippetForComparison(item.snippet) === targetSnippet);
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) {
    const samePosition = exact.filter(item => item.start === original.start);
    if (samePosition.length === 1) return samePosition[0];
    if (typeof original.line === 'number') {
      const sameLine = exact.filter(item => item.line === original.line);
      if (sameLine.length === 1) return sameLine[0];
    }
  }
  throw new Error('The original callout changed or became ambiguous. Reopen the picker and try again.');
}

function ensureBlockId(text, original, reservedIds) {
  const current = findSameEnvironment(text, original);
  if (current.id) return { text, id: current.id, insertionOffset: null, insertion: '' };
  const newline = text.includes('\r\n') ? '\r\n' : '\n';
  const id = uniqueId(current, text, reservedIds);
  const suffix = text.slice(current.end);
  const atLineEnd = current.end > 0 && (text[current.end - 1] === '\n' || text[current.end - 1] === '\r');
  const insertion = (atLineEnd ? '' : newline) + newline + `^${id}` + newline + (suffix && !suffix.startsWith(newline) ? newline : '');
  return {
    text: text.slice(0, current.end) + insertion + suffix,
    id,
    insertionOffset: current.end,
    insertion,
  };
}

function generatedBlockIdRanges(text) {
  if (!text.includes('\n^')) return [];
  const matchingIds = new Set();
  for (const callout of scanEnvironments(text)) {
    // Leave ambiguous indentation alone. It can be a Markdown code block.
    if (!callout.externalId || /^(?: {4}| {0,3}\t)/.test(callout.snippet)) continue;
    const base = blockIdBase(callout);
    const { id } = callout;
    if (id === base || (id.startsWith(`${base}-`) && /^(?:[2-9]|[1-9]\d+)$/.test(id.slice(base.length + 1)))) {
      matchingIds.add(id);
    }
  }
  if (!matchingIds.size) return [];

  const matches = new Map();
  for (const match of text.matchAll(/(?:^|[ \t])\^([a-zA-Z0-9-]+)[ \t]*\r?$/gm)) {
    const [, id] = match;
    if (!matchingIds.has(id)) continue;
    const standalone = match[0].startsWith('^');
    const from = match.index;
    matches.set(id, standalone && !matches.has(id) ? { from, to: from + id.length + 1 } : null);
  }

  return [...matches.values()].filter(Boolean);
}

function noteTarget(path) {
  return path.replace(/\.md$/i, '');
}

function buildWikiLink(path, id, alias, sameNote = false) {
  if (!/^[a-zA-Z0-9-]+$/.test(id)) throw new Error('Invalid block ID.');
  const dest = (sameNote ? '' : noteTarget(path)) + `#^${id}`;
  if (alias !== undefined && alias !== null && alias.length) {
    if (/[\r\n\[\]|]/.test(alias)) throw new Error('Selected text cannot contain newlines or wiki-link delimiters.');
    return `[[${dest}|${alias}]]`;
  }
  return `[[${dest}]]`;
}

function buildEmbed(path, id, sameNote = false) {
  if (!/^[a-zA-Z0-9-]+$/.test(id)) throw new Error('Invalid block ID.');
  return `![[${sameNote ? '' : noteTarget(path)}#^${id}]]`;
}

function findEmbedAtLine(line, cursorCh) {
  const matches = [...line.matchAll(/!\[\[([^\]\r\n]*?#\^[a-zA-Z0-9-]+)(?:\|[^\]]*)?\]\]/g)];
  if (!matches.length) return null;
  const match = matches.find(m => cursorCh >= m.index && cursorCh <= m.index + m[0].length) ||
    (matches.length === 1 ? matches[0] : null);
  if (!match) return null;
  const hash = match[1].lastIndexOf('#^');
  return {
    path: match[1].slice(0, hash),
    id: match[1].slice(hash + 2),
    rawMatch: match[0],
    index: match.index,
    length: match[0].length,
  };
}

function findEmbedsInText(text) {
  const lines = text.split('\n');
  const results = [];
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex];
    const matches = [...line.matchAll(/!\[\[([^\]\r\n]*?#\^[a-zA-Z0-9-]+)(?:\|[^\]]*)?\]\]/g)];
    for (const match of matches) {
      const hash = match[1].lastIndexOf('#^');
      results.push({
        path: match[1].slice(0, hash),
        id: match[1].slice(hash + 2),
        rawMatch: match[0],
        line: lineIndex,
        ch: match.index,
      });
    }
  }
  return results;
}

function validateSelectionForLink(selection) {
  if (typeof selection !== 'string' || selection.length === 0) {
    return { valid: false, reason: 'empty', message: 'No text selected.' };
  }
  if (selection.includes('\n') || selection.includes('\r')) {
    return {
      valid: false,
      reason: 'multiline',
      message: 'Cannot link a multi-line selection. Please select text on a single line.',
    };
  }
  if (/[[\]|]/.test(selection)) {
    return {
      valid: false,
      reason: 'delimiters',
      message: 'Selected text cannot contain wiki-link characters ([ ] |).',
    };
  }
  return { valid: true };
}

function calculateEmbedInsertion(fullText, cursorOffset, embedString, newline = '\n') {
  if (typeof fullText !== 'string') fullText = '';
  if (typeof cursorOffset !== 'number' || cursorOffset < 0) cursorOffset = 0;
  if (cursorOffset > fullText.length) cursorOffset = fullText.length;

  // Find line boundaries
  const lastNl = fullText.lastIndexOf('\n', cursorOffset - 1);
  const lineStart = lastNl === -1 ? 0 : lastNl + 1;
  let nextNl = fullText.indexOf('\n', cursorOffset);
  if (nextNl === -1) nextNl = fullText.length;
  const lineEnd = nextNl;

  const lineContent = fullText.slice(lineStart, lineEnd);
  const col = cursorOffset - lineStart;
  const isBlankLine = lineContent.trim().length === 0;

  let replaceStart;
  let replaceEnd;
  let insertionText;

  if (isBlankLine) {
    // Check if we need blank lines before or after
    const hasPrecedingText = lineStart > 0 && fullText.slice(0, lineStart).trim().length > 0;
    const hasFollowingText = lineEnd < fullText.length && fullText.slice(lineEnd).trim().length > 0;

    // Check if preceding line is already blank
    const prevLineIsBlank = lineStart > 1 && (fullText[lineStart - 2] === '\n' || fullText.slice(0, lineStart - 1).endsWith('\r\n'));
    // Check if following line is already blank
    const nextLineIsBlank = lineEnd < fullText.length - 1 && fullText[lineEnd + 1] === '\n';

    let prefix = '';
    if (hasPrecedingText && !prevLineIsBlank) prefix = newline;

    let suffix = '';
    if (hasFollowingText && !nextLineIsBlank) suffix = newline;

    replaceStart = lineStart;
    replaceEnd = lineEnd;
    insertionText = prefix + embedString + suffix;
  } else if (col === 0) {
    // Beginning of a non-empty line
    const prevChar = lineStart > 0 ? fullText[lineStart - 1] : '';
    const needsPrefixNl = lineStart > 1 && fullText[lineStart - 2] !== '\n';
    const prefix = needsPrefixNl ? newline : '';
    replaceStart = lineStart;
    replaceEnd = lineStart;
    insertionText = prefix + embedString + newline + newline;
  } else if (col === lineContent.length) {
    // End of a non-empty line
    const hasFollowingText = lineEnd < fullText.length && fullText.slice(lineEnd).trim().length > 0;
    const nextLineIsBlank = lineEnd < fullText.length - 1 && fullText[lineEnd + 1] === '\n';
    const suffix = hasFollowingText && !nextLineIsBlank ? newline : '';
    replaceStart = lineEnd;
    replaceEnd = lineEnd;
    insertionText = newline + newline + embedString + suffix;
  } else {
    // Mid-paragraph: split paragraph cleanly
    replaceStart = cursorOffset;
    replaceEnd = cursorOffset;
    insertionText = newline + newline + embedString + newline + newline;
  }

  const newCursorOffset = replaceStart + insertionText.length;
  return {
    replaceStart,
    replaceEnd,
    insertionText,
    newCursorOffset,
  };
}

function isOffsetInsideEnvironment(offset, env) {
  if (!env || typeof offset !== 'number') return false;
  return offset >= env.start && offset <= env.end;
}

function findWikiLinkAt(line, ch = 0) {
  if (!line || typeof line !== 'string') return null;
  const regex = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  let match;
  while ((match = regex.exec(line)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    if (ch >= start && ch <= end) {
      return {
        linktext: match[1].trim(),
        displayText: match[2]?.trim() || match[1].trim(),
        start,
        end,
      };
    }
  }
  return null;
}

function detectSelfEmbed(targetEnv, sourcePath, currentFilePath, cursorOffset) {
  if (!targetEnv || !sourcePath || !currentFilePath) return false;
  const normSource = sourcePath.replace(/\.md$/i, '');
  const normCurrent = currentFilePath.replace(/\.md$/i, '');
  if (normSource !== normCurrent) return false;
  return isOffsetInsideEnvironment(cursorOffset, targetEnv);
}

function planEnvironmentEdit(text, original, changed) {
  const current = findSameEnvironment(text, original);
  if (normalizeSnippetForComparison(current.snippet) !== normalizeSnippetForComparison(original.snippet)) {
    throw new Error('The source callout changed while you were editing it. Your edit was not saved.');
  }
  let lines = changed.replace(/\r\n/g, '\n').trimEnd().split('\n');
  const header = parseCalloutHeader(lines[0]);
  if (!header) {
    throw new Error('The edited callout must begin with a supported > [!type] header.');
  }
  if (!lines.every(line => QUOTED_LINE.test(line))) {
    throw new Error('Each line must begin with > (use > by itself for blank lines).');
  }

  const nl = text.includes('\r\n') ? '\r\n' : '\n';
  const hasAnchor = current.id && QUOTED_ID.exec(lines.at(-1))?.[1] === current.id;
  if (hasAnchor) lines.pop();
  let replacement = lines.join(nl) + (current.snippet.endsWith('\n') ? nl : '');
  if (current.id && !current.externalId) {
    if (!hasAnchor && INLINE_BLOCK_ID.exec(lines.at(-1))?.[1] === current.id) {
      replacement = replacement.trimEnd().slice(0, -(current.id.length + 1)).trimEnd() + nl;
    }
    replacement = replacement.trimEnd() + nl + nl + `^${current.id}` + nl;
    const suffix = text.slice(current.end);
    if (suffix && !suffix.startsWith(nl)) replacement += nl;
  }
  return { start: current.start, end: current.end, replacement };
}

function replaceEnvironment(text, original, changed) {
  const plan = planEnvironmentEdit(text, original, changed);
  return text.slice(0, plan.start) + plan.replacement + text.slice(plan.end);
}

/**
 * Normalizes a vault-relative folder or note path for consistent segment matching.
 * Strips outer whitespace, backslashes, repeated/edge slashes, and `.` segments.
 * @param {unknown} raw
 * @returns {string}
 */
function normalizeFolderPath(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().replace(/\\+/g, '/');
  if (!trimmed) return '';
  return trimmed
    .split('/')
    .filter(seg => seg !== '' && seg !== '.')
    .join('/');
}

/**
 * Parses newline-delimited (or array/Set) folder restrictions into normalized unique paths.
 * @param {string | string[] | Set<string> | null | undefined} raw
 * @returns {string[]}
 */
function parseFolderList(raw) {
  if (!raw) return [];
  const entries = raw instanceof Set || Array.isArray(raw)
    ? [...raw]
    : String(raw).split(/[\r\n]+/);
  const seen = new Set();
  const result = [];
  for (const entry of entries) {
    const norm = normalizeFolderPath(typeof entry === 'string' ? entry : String(entry ?? ''));
    if (norm && !seen.has(norm)) {
      seen.add(norm);
      result.push(norm);
    }
  }
  return result;
}

/**
 * Builds a pre-parsed folder filter object for fast per-file checks across large vaults.
 * @param {{ includedFolders?: unknown, excludedFolders?: unknown }} [options]
 * @returns {{ included: string[], excluded: string[] }}
 */
function createFolderFilter(options = {}) {
  return {
    included: parseFolderList(options?.includedFolders),
    excluded: parseFolderList(options?.excludedFolders),
  };
}

/**
 * Checks whether a vault file path is inside a folder (exact or descendant), avoiding sibling prefix collisions.
 * @param {string} filePath
 * @param {string} folderPath
 * @returns {boolean}
 */
function isPathInFolder(filePath, folderPath) {
  const normFile = normalizeFolderPath(filePath);
  const normFolder = normalizeFolderPath(folderPath);
  if (!normFile || !normFolder) return false;
  return normFile === normFolder || normFile.startsWith(`${normFolder}/`);
}

/**
 * Checks whether a vault note path passes include/exclude folder restrictions.
 * Excluded folders always take precedence over included folders.
 * @param {string} filePath
 * @param {{ included?: string[], excluded?: string[], includedFolders?: unknown, excludedFolders?: unknown }} [filterOrSettings]
 * @returns {boolean}
 */
function isPathAllowed(filePath, filterOrSettings = {}) {
  const normFile = normalizeFolderPath(filePath);
  if (!normFile) return false;
  const filter = Array.isArray(filterOrSettings?.included) && Array.isArray(filterOrSettings?.excluded)
    ? filterOrSettings
    : createFolderFilter(filterOrSettings);
  if (filter.excluded.some(folder => isPathInFolder(normFile, folder))) {
    return false;
  }
  if (filter.included.length === 0) {
    return true;
  }
  return filter.included.some(folder => isPathInFolder(normFile, folder));
}

/**
 * Filters and ranks vault folder paths for autocomplete suggestions, excluding already-selected entries.
 * @param {string[]} allFolders
 * @param {string} query
 * @param {string[]} [selectedFolders]
 * @param {number} [limit]
 * @returns {string[]}
 */
function filterFolderSuggestions(allFolders, query = '', selectedFolders = [], limit = 25) {
  const selected = new Set(parseFolderList(selectedFolders));
  const unique = parseFolderList(allFolders).filter(folder => !selected.has(folder));
  const normalizedQuery = normalizeFolderPath(query).toLowerCase();
  const rawNeedle = String(query || '').trim().toLowerCase();
  const tokens = rawNeedle.split(/\s+/).filter(Boolean);

  if (!tokens.length) {
    return unique.sort((a, b) => a.localeCompare(b)).slice(0, limit);
  }

  const scored = [];
  for (const folder of unique) {
    const lower = folder.toLowerCase();
    const matchesTokens = tokens.every(tok => lower.includes(tok));
    const matchesPath = normalizedQuery ? lower.includes(normalizedQuery) : false;
    if (!matchesTokens && !matchesPath) continue;

    const slash = lower.lastIndexOf('/');
    const base = slash >= 0 ? lower.slice(slash + 1) : lower;
    let rank = 4;
    if (base === rawNeedle || lower === normalizedQuery) rank = 0;
    else if (base.startsWith(rawNeedle)) rank = 1;
    else if (normalizedQuery && lower.startsWith(normalizedQuery)) rank = 2;
    else if (base.includes(rawNeedle)) rank = 3;

    scored.push({ folder, rank });
  }

  scored.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    if (a.folder.length !== b.folder.length) return a.folder.length - b.folder.length;
    return a.folder.localeCompare(b.folder);
  });

  return scored.slice(0, limit).map(entry => entry.folder);
}

/**
 * Returns true strictly when a note's frontmatter explicitly marks it published
 * for Obsidian Digital Garden (`dg-publish: true`).
 * @param {Record<string, unknown> | null | undefined} frontmatter
 * @returns {boolean}
 */
function isDigitalGardenNotePublic(frontmatter) {
  return Boolean(frontmatter && frontmatter['dg-publish'] === true);
}

/**
 * Normalizes a Digital Garden site base URL (requires http:// or https://, strips trailing slashes).
 * @param {unknown} raw
 * @returns {string}
 */
function normalizeDigitalGardenBaseUrl(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
  } catch (_) {
    return '';
  }
}

function slugifyGardenSegment(segment) {
  return String(segment || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/([a-z\d])([A-Z])/g, '$1-$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .replace(/([a-zA-Z])(\d)/g, '$1-$2')
    .replace(/(\d)([a-zA-Z])/g, '$1-$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Applies Obsidian Digital Garden `from:to` path rewrite rules to a vault note path (without `.md`).
 * @param {string} notePath
 * @param {string} [rulesRaw]
 * @returns {string}
 */
function applyDigitalGardenRewriteRules(notePath, rulesRaw = '') {
  let current = normalizeFolderPath(notePath);
  if (!current || typeof rulesRaw !== 'string' || !rulesRaw.trim()) return current;
  for (const line of rulesRaw.split(/[\r\n]+/)) {
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const from = normalizeFolderPath(line.slice(0, colon));
    const to = normalizeFolderPath(line.slice(colon + 1));
    if (!from) continue;
    if (current === from) {
      current = to;
    } else if (current.startsWith(`${from}/`)) {
      const rest = current.slice(from.length + 1);
      current = to ? `${to}/${rest}` : rest;
    }
  }
  return current;
}

/**
 * Resolves the public Digital Garden URL for a callout block ID in a published note.
 * Strictly returns null unless `frontmatter['dg-publish'] === true` and `baseUrl` is valid.
 * @param {{ baseUrl?: string, filePath?: string, frontmatter?: Record<string, unknown>, blockId?: string, slugifyEnabled?: boolean, pathRewriteRules?: string }} options
 * @returns {string | null}
 */
function resolveDigitalGardenCalloutUrl(options = {}) {
  const {
    baseUrl = '',
    filePath = '',
    frontmatter = null,
    blockId = '',
    slugifyEnabled = true,
    pathRewriteRules = '',
  } = options;

  const cleanBase = normalizeDigitalGardenBaseUrl(baseUrl);
  const cleanId = typeof blockId === 'string' ? blockId.replace(/^\^/, '').trim() : '';
  if (!cleanBase || !cleanId || !isDigitalGardenNotePublic(frontmatter)) return null;

  const tags = Array.isArray(frontmatter.tags)
    ? frontmatter.tags.map(t => String(t).replace(/^#/, '').trim())
    : typeof frontmatter.tags === 'string'
      ? frontmatter.tags.split(/[,\s]+/).map(t => t.replace(/^#/, '').trim()).filter(Boolean)
      : [];

  let route = '';
  const explicitPermalink =
    (typeof frontmatter['dg-permalink'] === 'string' && frontmatter['dg-permalink'].trim()) ||
    (typeof frontmatter.permalink === 'string' && frontmatter.permalink.trim()) ||
    '';

  if (frontmatter['dg-home'] === true || tags.includes('gardenEntry')) {
    route = '/';
  } else if (explicitPermalink) {
    const p = explicitPermalink.replace(/^\/+|\/+$/g, '');
    route = p ? `/${p}/` : '/';
  } else {
    const sourcePath =
      typeof frontmatter['dg-path'] === 'string' && frontmatter['dg-path'].trim()
        ? frontmatter['dg-path'].trim()
        : String(filePath || '');
    const stripped = normalizeFolderPath(sourcePath.replace(/\.md$/i, ''));
    if (!stripped) return null;
    const rewritten = applyDigitalGardenRewriteRules(stripped, pathRewriteRules);
    const segments = rewritten
      .split('/')
      .filter(Boolean)
      .map(seg => (slugifyEnabled !== false ? (slugifyGardenSegment(seg) || encodeURIComponent(seg)) : encodeURIComponent(seg)));
    if (!segments.length) return null;
    route = `/${segments.join('/')}/`;
  }

  return `${cleanBase}${route}#${cleanId}`;
}

module.exports = {
  parseAllowedTypes,
  normalizeFolderPath,
  parseFolderList,
  createFolderFilter,
  isPathInFolder,
  isPathAllowed,
  filterFolderSuggestions,
  isDigitalGardenNotePublic,
  normalizeDigitalGardenBaseUrl,
  applyDigitalGardenRewriteRules,
  resolveDigitalGardenCalloutUrl,
  TYPES,
  HEADER,
  parseCalloutHeader,
  parseCalloutBody,
  formatCallout,
  unquoteCalloutBody,
  scanEnvironments,
  findSameEnvironment,
  ensureBlockId,
  generatedBlockIdRanges,
  slug,
  uniqueId,
  noteTarget,
  buildWikiLink,
  buildEmbed,
  findEmbedAtLine,
  findEmbedsInText,
  planEnvironmentEdit,
  replaceEnvironment,
  validateSelectionForLink,
  calculateEmbedInsertion,
  isOffsetInsideEnvironment,
  detectSelfEmbed,
  findWikiLinkAt,
};
