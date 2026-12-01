// A compact Product document uses the ordinary v1 lifecycle and physical paths.
import { createHash } from 'node:crypto';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { requireFileInventory, resolveProductArtifactPaths } from '../shared/artifact-paths.mjs';
import { parseApprovedFrontmatter } from '../shared/approved-artifact.mjs';
import { advanceFenceState, transformMarkdownInlineLinks, transformOutsideInlineCode } from '../shared/documentation-layout.mjs';

const MARKER = '<!-- sdcorejs-product:compact-v1 -->';
const anchorFor = category => 'product-' + category.replaceAll('_', '-');
const digest = value => createHash('sha256').update(value).digest('hex');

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
  let fence = null;
  let inComment = false;
  let section;
  const bodyStart = start + marker[0].length;
  const body = text.slice(bodyStart);
  for (const { 0: raw, index } of body.matchAll(/[^\n]*\n|[^\n]+$/gu)) {
    const line = raw.trimEnd();
    const position = bodyStart + index;
    if (fence || !inComment) {
      const next = advanceFenceState(line, fence);
      fence = next.fence;
      if (fence || next.delimiter) continue;
    }
    let rendered = line;
    if (inComment) {
      const end = rendered.indexOf('-->');
      if (end < 0) continue;
      rendered = rendered.slice(end + 3);
    }
    rendered = rendered.replace(/<!--.*?-->/gu, '');
    const comment = rendered.indexOf('<!--');
    inComment = comment >= 0;
    if (inComment) rendered = rendered.slice(0, comment);
    if (/^\s*(?:(?:>|[-*+]|\d+[.)])\s*)*\[[^\]]+\]:/u.test(rendered)) parsed.hasReferenceDefinitions = true;
    for (const element of rendered.matchAll(/<(?:a|[a-z][\w-]*)\s[^>]*>/giu)) {
      for (const attr of element[0].matchAll(/\s(?:id|name)\s*=\s*["']?(product-[\w-]+)/giu)) {
        parsed.ids.set(attr[1], (parsed.ids.get(attr[1]) ?? 0) + 1);
      }
    }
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
    if (heading) {
      const slug = heading[1].toLowerCase().replaceAll(' ', '-');
      parsed.headingLocations.set(slug, parsed.headingLocations.has(slug) ? 'ambiguous' : section ? 'split' : 'prd');
    }
  }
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
  let fence = null;
  let jsonLines;
  let legacyRows = false;
  for (const line of text.slice(header[0].length).split(/\r?\n/u)) {
    const next = advanceFenceState(line, fence);
    if (next.delimiter) {
      if (fence && jsonLines) {
        const body = JSON.parse(jsonLines.join('\n'));
        if (body && Object.hasOwn(body, 'traceability')) graphs.push(body);
      }
      jsonLines = !fence && /^ {0,3}(?:`{3,}|~{3,})[ \t]*json[ \t]*$/iu.test(line) ? [] : undefined;
      legacyRows = false;
    } else if (fence) {
      jsonLines?.push(line);
    } else if (legacyRows && line.trimStart().startsWith('[')) {
      graphs.push({ view_kind: 'module-ledger', editable_requirements: true, source_artifacts: [], traceability: JSON.parse(line) });
      legacyRows = false;
    } else {
      legacyRows = line === 'Traceability and evidence';
    }
    fence = next.fence;
  }
  if (jsonLines || graphs.length !== 1 || (Object.hasOwn(graphs[0], 'metadata') && !isDeepStrictEqual(graphs[0].metadata, metadata))) {
    throw new Error('Expected one complete ledger graph matching its header.');
  }
  return { ...graphs[0], metadata };
}

/** Verify the written file pair before reporting a compact Seed. */
export function checkCompactSeed(bundle, files, facts, changeRef) {
  const inventory = requireFileInventory(files, 'compact Seed');
  const prd = readCompactPrd(bundle, inventory);
  if (!eligibleCompactScope(facts) || !prd || prd.blockers.length || prd.sectionIssues.size || prd.metadata.change_ref !== changeRef ||
    bundle.documents.some(doc => inventory.has(doc.legacy_path) || (doc.category !== 'prd' && inventory.has(doc.path)))) {
    throw new TypeError('compact Seed needs a confirmed single story and a complete, unique compact PRD for this change');
  }
  const tokens = prd.sections.get('user_stories').visible.join('\n').match(/[\p{L}\p{N}]+(?:[._-][\p{L}\p{N}]+)*/gu) ?? [];
  if (!tokens.includes(facts.story_ids[0]) || tokens.some(id => /^US-?\d+$/u.test(id) && id !== facts.story_ids[0])) {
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
  let fence = null, inComment = false;
  const listIndents = [];
  function rewriteInline(part) {
    // Attribute targets and unparsed (e.g. nested or multiline) links need owner reconciliation.
    if (/<(?:a|img|source|video|audio|iframe|link|object|base)\b[^>]*(?:\b(?:href|src|srcset|poster|data)\s*=|$)/iu.test(part) &&
      (!retained || part.includes('#'))) warn();
    let parsed = 0;
    const updated = transformMarkdownInlineLinks(part, ({ target }) => { parsed++; return relocate(target); });
    if (parsed !== (part.match(/\]\(/gu) ?? []).length) warn();
    return updated;
  }
  return content.split(/(?<=\n)/u).map(line => {
    if (!inComment) {
      const state = advanceFenceState(line.replace(/^(?: {0,3}> ?)+/u, ''), fence);
      fence = state.fence;
      if (state.delimiter || fence) return line;
      const indent = line.match(/^ */u)[0].length;
      if (line.trim()) while (listIndents.length && indent < listIndents.at(-1)) listIndents.pop();
      const listIndent = listIndents.at(-1);
      if (indent >= 4 || line.startsWith('\t')) {
        if (!listIndent) return line;
        if (indent >= listIndent + 4 || line.startsWith('\t')) {
          if (/\]\(|\bhref\s*=/iu.test(line)) warn();
          return line;
        }
      }
      const item = /^ *(?:[-*+]|\d+[.)]) +/u.exec(line);
      if (item) listIndents.push(item[0].length);
    }
    return line.split(/(<!--|-->)/u).map(piece => {
      if (piece === '<!--') inComment = true;
      else if (piece === '-->') inComment = false;
      else if (!inComment) return transformOutsideInlineCode(piece, rewriteInline);
      return piece;
    }).join('');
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
