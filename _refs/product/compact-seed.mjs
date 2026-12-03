// A compact Product document uses the ordinary v1 lifecycle and physical paths.
import { createHash } from 'node:crypto';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { requireFileInventory, resolveProductArtifactPaths } from '../shared/artifact-paths.mjs';
import { parseApprovedFrontmatter } from '../shared/approved-artifact.mjs';
import { htmlBlockEnd, markdownListItem } from '../shared/context-block.mjs';
import { advanceFenceState, markdownInlineLinks, transformMarkdownInlineLinks, transformOutsideInlineCode } from '../shared/documentation-layout.mjs';
import { normalizeAcceptanceCriterionId } from './criterion-id.mjs';

const MARKER = '<!-- sdcorejs-product:compact-v1 -->';
const anchorFor = category => 'product-' + category.replaceAll('_', '-');
const digest = value => createHash('sha256').update(value).digest('hex');
const identity = value => value;
const spaces = value => ' '.repeat(value.length);

// Inline code makes comment markers literal. Once a comment opens its raw terminator closes it.
function outsideComments(line, state, transform, hidden = identity) {
  let output = '', cursor = 0;
  while (cursor < line.length) {
    const rest = line.slice(cursor);
    if (state.inComment) {
      const end = rest.indexOf('-->');
      const length = end < 0 ? rest.length : end + 3;
      output += hidden(rest.slice(0, length));
      cursor += length;
      state.inComment = end < 0;
    } else {
      const visible = transformOutsideInlineCode(rest, identity, spaces);
      const start = visible.indexOf('<!--');
      const length = start < 0 ? rest.length : start;
      output += transform(rest.slice(0, length));
      cursor += length;
      state.inComment = start >= 0;
    }
  }
  return output;
}

// Compare fence delimiters within their original quote/list containers. A dedent ends an
// unclosed item fence; process that same line in the enclosing Markdown.
function compactContainers(line, state) {
  const { containers } = state;
  let added = 0;
  let body = line.replace(/[\r\n]+$/u, '').replace(/\t/gu, (_tab, index) => {
    const width = 4 - (index + added) % 4;
    added += width - 1;
    return ' '.repeat(width);
  });
  let depth = 0;
  for (const prefix of containers) {
    if (prefix === '>') {
      const quote = /^ {0,3}> ?/u.exec(body);
      if (!quote) break;
      body = body.slice(quote[0].length);
    } else {
      if (body.trim() && !body.startsWith(prefix)) break;
      body = body.slice(prefix.length);
    }
    depth++;
  }
  if (depth !== containers.length) {
    state.fence = null;
    state.end = null;
    containers.length = depth;
  }
  if (state.fence || state.end !== null) return body;
  while (body) {
    const quote = /^ {0,3}> ?/u.exec(body);
    const item = markdownListItem(body);
    if (quote) {
      containers.push('>');
      body = body.slice(quote[0].length);
    } else if (item) {
      containers.push(' '.repeat(item.contentIndent));
      body = item.content;
    } else break;
  }
  return body;
}

// HTML examples are opaque to Markdown. Raw-text elements and declarations have
// explicit ends; other tag blocks (including custom elements) run to a blank line.
function rawHtmlLineKind(line, state) {
  if (state.end === '') {
    if (line.trim()) return 'markup';
    state.end = null;
  }
  if (state.end === null) {
    state.end = htmlBlockEnd(line.trimEnd());
    if (state.end === null) return false;
  }
  const kind = ['', '</pre>', '</code>'].includes(state.end) ? 'markup' : 'literal';
  if (state.end && line.toLowerCase().includes(state.end)) state.end = null;
  return kind;
}

const markdownState = () => ({ containers: [], fence: null, end: null });
function compactLine(line, state, comments) {
  if (comments.inComment) return {fence: null, delimiter: false};
  const body = compactContainers(line, state);
  const htmlBlock = !state.fence && rawHtmlLineKind(body, state);
  if (htmlBlock) return {htmlBlock, fence: null, delimiter: false};
  const next = advanceFenceState(body, state.fence);
  state.fence = next.fence;
  return next;
}

function asText(value) {
  if (typeof value === 'string') return value;
  if (value instanceof Uint8Array) return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(value);
  return '';
}

const lifecycleFields = ['artifact_id', 'artifact_kind', 'change_ref', 'source_spec', 'source_plan', 'commit_policy', 'owner'];
const frontmatter = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u;
function fieldsFrom(header, names) {
  const selected = header.split(/\r?\n/u).filter(line => names.includes(line.split(':', 1)[0]));
  return parseApprovedFrontmatter(selected.join('\n'));
}

export function eligibleCompactScope(facts) {
  return facts?.scope_confirmed === true && facts.risk === 'low' &&
    Array.isArray(facts.conflicts) && facts.conflicts.length === 0 &&
    Array.isArray(facts.story_ids) && facts.story_ids.length === 1 &&
    typeof facts.story_ids[0] === 'string' && /^[\p{L}\p{N}][\p{L}\p{N}._-]*$/u.test(facts.story_ids[0]);
}

/** Only the first body line opts in. Scan real headings outside code and HTML comments. */
export function readCompactPrd(bundle, inventory) {
  const bytes = inventory.get(bundle.metadata_paths.prd_path);
  let text;
  try { text = asText(bytes); } catch { return null; }
  const header = frontmatter.exec(text);
  const start = header?.[0].length ?? 0;
  const marker = /^(?:[ \t]*\r?\n)*<!-- sdcorejs-product:compact-v1 -->[ \t]*(?:\r?\n|$)/u.exec(text.slice(start));
  if (!marker) return null;

  const parsed = { text, markerStart: start + marker[0].indexOf(MARKER), sections: new Map(), ids: new Map(), sectionIssues: new Map(),
    headingLocations: new Map(), hasReferenceDefinitions: false, blockers: [] };
  try {
    parsed.metadata = fieldsFrom(header?.[1] ?? '', lifecycleFields);
    if (lifecycleFields.some(key => typeof parsed.metadata[key] !== 'string' || !parsed.metadata[key].trim()) ||
      parsed.metadata.artifact_id !== 'product-doc:prd:' + bundle.feature ||
      parsed.metadata.artifact_kind !== 'product-doc' || parsed.metadata.owner !== 'sdcorejs-product' ||
      parsed.metadata.commit_policy !== 'with-change') throw new Error();
  } catch {
    parsed.blockers.push('The compact PRD needs its owner, feature and Product lifecycle frontmatter.');
    return parsed;
  }
  const categories = new Map(bundle.documents.slice(1).map(doc => [anchorFor(doc.category), doc.category]));
  const markdown = markdownState();
  const comments = { inComment: false };
  let section;
  const bodyStart = start + marker[0].length;
  const body = text.slice(bodyStart);
  for (const { 0: raw, index } of body.matchAll(/[^\n]*\n|[^\n]+$/gu)) {
    const line = raw.trimEnd();
    const position = bodyStart + index;
    const {htmlBlock, fence, delimiter} = compactLine(line, markdown, comments);
    if (htmlBlock === 'literal' || fence || delimiter) continue;
    const rendered = outsideComments(line, comments, identity, spaces);
    const structure = transformOutsideInlineCode(rendered, identity, spaces);
    // A definition can span lines and contain escaped brackets; its literal terminator survives both.
    if (!htmlBlock && structure.includes(']:')) parsed.hasReferenceDefinitions = true;
    for (const element of structure.matchAll(/<[a-z][\w-]*\s[^>]*>/giu)) {
      for (const attr of element[0].matchAll(/\s(?:id|name)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'/>]+))/giu)) {
        const id = attr[1] ?? attr[2] ?? attr[3];
        parsed.ids.set(id, (parsed.ids.get(id) ?? 0) + 1);
      }
    }
    // Explicit anchors in real HTML still occupy the ID. Its apparent Markdown headings do not.
    if (htmlBlock) continue;
    if (/^ {0,3}#{1,2}(?:\s|$)/u.test(rendered)) {
      if (section) section.end = position;
      section = undefined;
      const heading = /^ {0,3}##\s+(.+?)\s+<a id="(product-[a-z-]+)"><\/a>\s*$/u.exec(rendered);
      if (heading && categories.has(heading[2])) {
        section = { anchor: heading[2], label: heading[1], start: position + raw.length, end: text.length, visible: [] };
        parsed.sections.set(categories.get(heading[2]), section);
      }
    } else if (section && rendered.trim() && !/^(?:\s{4}|\t)/u.test(rendered)) {
      section.visible.push(rendered);
    }
    const heading = /^ {0,3}#{1,6}\s+([\p{L}\p{N}]+(?:[ -][\p{L}\p{N}]+)*)\s*$/u.exec(rendered);
    const explicitHeading = /^ {0,3}#{1,6}\s+.+?\s+<a id="([A-Za-z][\w-]*)"><\/a>\s*$/u.exec(structure);
    const anchors = explicitHeading ? [explicitHeading[1]] : [];
    if (heading) anchors.push(heading[1].toLowerCase().replaceAll(' ', '-'));
    for (const anchor of anchors) {
      parsed.headingLocations.set(anchor, parsed.headingLocations.has(anchor) ? 'ambiguous' : section ? 'split' : 'prd');
    }
  }
  for (const [id, count] of parsed.ids) if (count > 1) parsed.headingLocations.set(id, 'ambiguous');
  for (const [anchor, category] of categories) {
    const found = parsed.sections.get(category);
    if (parsed.ids.get(anchor) !== 1 || !found?.visible.some(line => /[\p{L}\p{N}]/u.test(line))) {
      parsed.sectionIssues.set(category, 'The compact PRD needs one visible, populated section #' + anchor + '.');
    }
  }
  return parsed;
}

// The readable ledger includes the v1 graph. Reconstruct it from the same bytes as its header.
function readStoredLedger(text) {
  const header = frontmatter.exec(text);
  if (!header) throw new Error('Missing ledger header.');
  // v1 also writes inline JSON collections for fields such as parent_references.
  const collections = new Map();
  const metadataText = header[1].replace(/^([\w-]+):[ \t]*([\[{].*)$/gmu, (_line, key, value) => {
    collections.set(key, JSON.parse(value));
    return key + ': null';
  });
  const metadata = { ...parseApprovedFrontmatter(metadataText), ...Object.fromEntries(collections) };
  const graphs = [];
  const markdown = markdownState();
  const comments = { inComment: false };
  let jsonLines;
  let legacyRows = false;
  let blockStart = true;
  for (const line of text.slice(header[0].length).split(/\r?\n/u)) {
    const next = compactLine(line, markdown, comments);
    if (next.htmlBlock) {
      legacyRows = false;
      blockStart = markdown.end === null;
      continue;
    }
    const rawRows = legacyRows && !comments.inComment && line.trimStart().startsWith('[');
    if (!next.fence && !next.delimiter && !rawRows) {
      const visible = outsideComments(line, comments, identity, spaces);
      if (visible !== line) {
        legacyRows = false;
        if (visible.trim()) blockStart = false;
        continue;
      }
    }
    if (next.delimiter) {
      if (!next.fence && jsonLines) {
        const body = JSON.parse(jsonLines.join('\n'));
        if (body && Object.hasOwn(body, 'traceability')) graphs.push(body);
      }
      jsonLines = next.fence && !markdown.containers.length && /^ {0,3}(?:`{3,}|~{3,})[ \t]*json[ \t]*$/iu.test(line) ? [] : undefined;
      legacyRows = false;
      blockStart = !next.fence;
    } else if (next.fence) {
      jsonLines?.push(line);
    } else if (legacyRows && line.trimStart().startsWith('[')) {
      graphs.push({ view_kind: 'module-ledger', editable_requirements: true, source_artifacts: [], traceability: JSON.parse(line) });
      legacyRows = false;
    } else {
      // The historical marker starts its own paragraph. A continuation may belong to an inline code sample.
      legacyRows = blockStart && line === 'Traceability and evidence';
      blockStart = !line.trim() || /^ {0,3}#{1,6}(?:[ \t]|$)/u.test(line);
    }
  }
  if (jsonLines || graphs.length !== 1 || (Object.hasOwn(graphs[0], 'metadata') && !isDeepStrictEqual(graphs[0].metadata, metadata))) {
    throw new Error('Expected one complete ledger graph matching its header.');
  }
  return { ...graphs[0], metadata };
}

// Reference definitions have no rendered text. The destination and optional title can continue on the next line.
function declarationLines(prd, category) {
  const raw = prd.sections.get(category).visible.join('\n');
  const definition = /^ {0,3}\[(?:\\.|[^\[\]\\])+\]:[ \t]*(?:\n[ \t]*)?[^\n]+(?:\n[ \t]*(?:"[^"]*"|'[^']*'|\([^()]*\))[ \t]*$)?/gmu;
  return raw.replace(definition, '').split('\n');
}

function visibleStoryText(source) {
  let text = '', cursor = 0;
  for (const { start, end, label } of markdownInlineLinks(source)) {
    text += source.slice(cursor, start) + label;
    cursor = end;
  }
  return (text + source.slice(cursor)).replace(/\]\[(?:\\.|[^\[\]\\])*\]/gu, ']').replace(/<\/?[A-Za-z][\w-]*(?:\s[^>]*|\s*\/?)>/gu, ' ');
}

// New drafts declare a story at the start of a row. A link target or a reference in its text cannot supply the ID.
export function matchesCompactStory(prd, selected, { stored = false } = {}) {
  const lines = declarationLines(prd, 'user_stories');
  const declaration = /^\s*(?:\|\s*|(?:#{3,6}|[-*+]|\d+[.)])\s+)?([*\x60_]*)([\p{L}\p{N}][\p{L}\p{N}._-]*?)\1(\s*\||[.:](?:\s|$)|\s+[-–—]\s)/u;
  const ids = [];
  let hasExplicitRow = false;
  for (const [i, line] of lines.entries()) {
    if (line.trimStart().startsWith('|') && /^\s*\|\s*:?-{3,}:?\s*\|/u.test(lines[i + 1] ?? '')) continue;
    const match = declaration.exec(line);
    if (!match) continue;
    const [, , id, separator] = match;
    // A plain "Note:" or "Goal —" starts narrative, while "ORD-43:" names another ticket.
    const explicit = separator.trim() === '|' || /[\p{N}._-]/u.test(id);
    if (explicit) hasExplicitRow = true;
    if (id === selected || explicit || separator.trim() === '.') ids.push(id);
  }
  if (ids.includes(selected)) return ids.length === 1;
  if (!stored || hasExplicitRow) return false;
  // Early v1 files could identify their story in running prose when no explicit row claimed another story.
  const text = visibleStoryText(lines.join('\n'));
  const tokens = text.match(/[\p{L}\p{N}]+(?:[._-][\p{L}\p{N}]+)*/gu) ?? [];
  return tokens.includes(selected) && !tokens.some(id => /^US-?\d+$/u.test(id) && id !== selected);
}

// Only leading IDs declare criteria. A description may refer to other criteria.
export function compactCriterionIds(prd) {
  const declaration = /^\s*(?:\|\s*|(?:#{3,6}|[-*+]|\d+[.)])\s+)?([*\x60_]*)(?:\[)?(AC-\d+)(?:\])?\1(?=$|[\s|.:()–—])/u;
  const entries = declarationLines(prd, 'acceptance_criteria').map(line => declaration.exec(line)?.[2]).filter(Boolean);
  const ids = new Set(entries.map(normalizeAcceptanceCriterionId));
  return ids.size && ids.size === entries.length && !ids.has(null) ? ids : null;
}

/** Verify the written file pair before reporting a compact Seed. */
export function checkCompactSeed(bundle, files, facts, changeRef) {
  const inventory = requireFileInventory(files, 'compact Seed');
  const prd = readCompactPrd(bundle, inventory);
  if (!eligibleCompactScope(facts) || !prd || prd.blockers.length || prd.sectionIssues.size || prd.metadata.change_ref !== changeRef ||
    bundle.documents.some(doc => inventory.has(doc.legacy_path) || (doc.category !== 'prd' && inventory.has(doc.path)))) {
    throw new TypeError('compact Seed needs a confirmed single story and a complete, unique compact PRD for this change');
  }
  if (!matchesCompactStory(prd, facts.story_ids[0], { stored: true })) {
    throw new TypeError('compact Seed story does not match the observed scope');
  }
  let ledger;
  try {
    ledger = readStoredLedger(asText(inventory.get(bundle.ledger_relative_path)));
  } catch (cause) {
    throw new TypeError('compact Seed needs a readable v1 ledger graph in the observed file', { cause });
  }
  const { metadata } = ledger;
  if (metadata?.artifact_kind !== 'product-ledger' || metadata.artifact_id !== 'product-ledger:' + bundle.feature ||
    !/^sha256:v1:[a-f0-9]{64}$/u.test(metadata.artifact_hash ?? '') ||
    metadata.change_ref !== changeRef || metadata.repository_relative_path !== bundle.ledger_relative_path ||
    metadata.prd_path !== bundle.metadata_paths.prd_path ||
    bundle.documents.slice(1).some(doc => Object.hasOwn(metadata, doc.metadata_field))) {
    throw new TypeError('compact Seed needs the matching observed ledger with its single real PRD path');
  }
  const declared = compactCriterionIds(prd);
  if (!Array.isArray(ledger.traceability) || !declared ||
      ledger.traceability.length !== declared.size || ledger.traceability.some(row => !declared.has(normalizeAcceptanceCriterionId(row?.acceptance_criterion_id)))) {
    throw new TypeError('compact Seed criterion declarations must match the persisted ledger criteria');
  }
  return ledger;
}

function relocateSectionLinks(content, bundle, destination, headingLocations, blockers) {
  const prdPath = bundle.metadata_paths.prd_path;
  const retained = destination === prdPath;
  const directory = path.posix.dirname(destination);
  const warn = () => blockers.add('Resolve unsupported or ambiguous links in ' + destination + ' before expanding.');
  function relocate(target) {
    if (/^(?:[a-z][a-z\d+.-]*:|\/)/iu.test(target)) return target;
    if (target.includes('\\')) { warn(); return target; }
    const [, file, query = '', fragment = ''] = /^([^?#]*)(\?[^#]*)?(#.*)?$/su.exec(target);
    const original = file ? path.posix.join(path.posix.dirname(prdPath), file) : prdPath;
    if (original === prdPath && fragment.length > 1) {
      const section = bundle.documents.slice(1).find(doc => fragment === '#' + anchorFor(doc.category));
      if (section) return retained ? target : path.posix.relative(directory, section.path) + query;
      if (headingLocations.get(fragment.slice(1)) !== 'prd') { warn(); return target; }
    }
    if (retained) return target;
    const relative = path.posix.relative(directory, original) || '.';
    return relative + (file.endsWith('/') ? '/' : '') + query + fragment;
  }
  const markdown = markdownState();
  const comments = { inComment: false };
  const htmlTarget = /<(?:a|img|source|video|audio|iframe|link|object|base)\b[^>]*(?:\b(?:href|src|srcset|poster|data)\s*=|$)/iu;
  function rewriteInline(part) {
    // Balanced spans have already been protected. Multiline spans need full inline context.
    if (part.includes('`')) warn();
    // Attribute targets and unparsed (e.g. nested or multiline) links need owner reconciliation.
    if (htmlTarget.test(part) &&
      (!retained || part.includes('#'))) warn();
    let parsed = 0;
    const updated = transformMarkdownInlineLinks(part, ({ target }) => { parsed++; return relocate(target); });
    if (parsed !== (part.match(/\]\(/gu) ?? []).length) warn();
    return updated;
  }
  return content.split(/(?<=\n)/u).map(line => {
    const {htmlBlock, fence, delimiter} = compactLine(line, markdown, comments);
    if (htmlBlock) {
      if (htmlBlock === 'markup' && htmlTarget.test(line) && (!retained || line.includes('#'))) warn();
      return line;
    }
    if (fence || delimiter) return line;
    if (!comments.inComment) {
      const indent = line.match(/^ */u)[0].length;
      const listIndent = markdown.containers.reduce((width, prefix) => width + (prefix === '>' ? 0 : prefix.length), 0);
      if (indent >= 4 || line.startsWith('\t')) {
        if (!listIndent || indent >= listIndent + 4 || line.startsWith('\t')) {
          // Four spaces can continue a paragraph as well as start indented code.
          if (/[\[<]/u.test(line)) warn();
          return line;
        }
      }
    }
    return outsideComments(line, comments, piece => transformOutsideInlineCode(piece, rewriteInline));
  }).join('');
}

/** Prepare exclusive split documents and the final PRD links. The host rechecks and writes in that order. */
export function planProductCompactExpansion({ feature, files } = {}) {
  const inventory = requireFileInventory(files, 'compact expansion');
  const bundle = resolveProductArtifactPaths(feature);
  const prd = readCompactPrd(bundle, inventory);
  if (!prd) return { status: 'not-required', writes: [], blockers: [] };
  const blockers = [...prd.blockers, ...prd.sectionIssues.values()];
  if (prd.hasReferenceDefinitions) blockers.push('Resolve document-wide Markdown reference definitions before expanding.');
  if (bundle.documents.some(doc => inventory.has(doc.legacy_path))) blockers.push('Resolve existing legacy Product documents before expanding.');
  if (blockers.length) return { status: 'blocked', writes: [], blockers };
  const prdPath = bundle.metadata_paths.prd_path;
  const writes = [];
  const replacements = [];
  const linkIssues = new Set();
  const newline = prd.text.includes('\r\n') ? '\r\n' : '\n';
  for (const doc of bundle.documents.slice(1)) {
    const section = prd.sections.get(doc.category);
    const fields = { ...prd.metadata, artifact_id: 'product-doc:' + doc.category.replaceAll('_', '-') + ':' + feature };
    const header = lifecycleFields.map(key => key + ': ' + JSON.stringify(fields[key]));
    const payload = ['---', ...header, '---', '', '# ' + section.label, ''].join(newline) + newline +
      relocateSectionLinks(prd.text.slice(section.start, section.end), bundle, doc.path, prd.headingLocations, linkIssues);
    const bytes = Buffer.from(payload);
    if (!inventory.has(doc.path)) {
      writes.push({ path: doc.path, bytes, expected_sha256: null });
    } else {
      const existing = inventory.get(doc.path);
      if (!(typeof existing === 'string' || existing instanceof Uint8Array) || !bytes.equals(Buffer.from(existing))) {
        blockers.push('Existing Product document differs at ' + doc.path);
      }
    }
    const link = path.posix.relative(path.posix.dirname(prdPath), doc.path);
    replacements.push({ start: section.start, end: section.end, text: newline + '[' + doc.path + '](' + link + ')' + newline + newline });
  }
  if (blockers.length) return { status: 'blocked', writes: [], blockers };
  let updated = prd.text;
  for (const edit of replacements.sort((left, right) => right.start - left.start)) {
    updated = updated.slice(0, edit.start) + edit.text + updated.slice(edit.end);
  }
  updated = updated.slice(0, prd.markerStart) + updated.slice(prd.markerStart + MARKER.length);
  relocateSectionLinks(updated.slice(frontmatter.exec(updated)[0].length), bundle, prdPath, prd.headingLocations, linkIssues);
  if (linkIssues.size) return { status: 'blocked', writes: [], blockers: [...linkIssues] };
  writes.push({ path: prdPath, bytes: Buffer.from(updated), expected_sha256: digest(prd.text) });
  return { status: 'ready', writes, blockers: [] };
}
