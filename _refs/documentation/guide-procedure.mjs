import { findFencedBlocks, markdownListItem } from '../shared/context-block.mjs';
import { markdownInlineLinks, transformOutsideInlineCode } from '../shared/documentation-layout.mjs';
import labels from '../shared/output-presentation-labels.json' with { type: 'json' };

const slot = '{{guide_steps}}';

function pending(code, path, message) {
  return { valid: false, errors: [{ code, path, message }], result: { status: 'pending', markdown: null } };
}

function singleLine(value) {
  return typeof value === 'string' && value.trim().length > 0 && !/[\r\n\u2028\u2029]/u.test(value) && !value.includes(slot);
}

// Actions and effects are reader-facing text. Preserve inline code and emphasis, escape literal
// angle brackets, and refuse editor comments or raw HTML posing as an instruction or effect.
function readerText(value) {
  if (!singleLine(value)) return null;
  const text = value.trim();
  const outsideCode = transformOutsideInlineCode(text, part => part, () => '');
  if (/<!--|-->|<\?|<![A-Z]|<\/[a-z][\w:-]*\s*>|<[a-z][\w:-]*\s+[^<>]*=/iu.test(outsideCode)) return null;
  const visible = transformOutsideInlineCode(text, part => part.replace(/<[a-z][\w:-]*(?:\s[^<>]*)?\/?>/giu, ''));
  if (!/[\p{L}\p{N}]/u.test(visible) || /^(?:`{3,}|~{3,}|\d+[.)][ \t])/u.test(text)) return null;
  return transformOutsideInlineCode(text, part => part.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'));
}

// A sample slot in a fenced example, raw HTML block or comment cannot hold a live procedure.
function visibleSlot(template, actions) {
  if (typeof template !== 'string') return false;
  const [before, after, ...extra] = template.split(slot);
  if (after === undefined || extra.length) return false;
  const preceding = before.replace(/\r\n?/gu, '\n');
  const following = after.replace(/\r\n?/gu, '\n');
  if (preceding && !/(?:^|\n)[ \t]*\n$/u.test(preceding)) return false;
  if (following && !/^\n[ \t]*(?:\n|$)/u.test(following)) return false;
  if (/^---[ \t]*\n/u.test(preceding) && !/\n(?:---|\.\.\.)[ \t]*\n/u.test(preceding)) return false;
  // Probe the slot with an empty fenced block to reuse the shared top-level Markdown reader.
  const probe = before + '```sdcorejs-guide-steps\n```' + after;
  const blocks = findFencedBlocks(probe, { sourceOffsets: true, includeUnclosed: true });
  if (!blocks.some(block => block.index === before.length && block.info === 'sdcorejs-guide-steps')) return false;
  // Ignore literal examples when checking the slot's section and enclosing disclosures.
  const pieces = [];
  let cursor = 0;
  for (const block of blocks) {
    pieces.push(probe.slice(cursor, block.index), block.index === before.length ? slot : '');
    cursor = block.end;
  }
  pieces.push(probe.slice(cursor));
  const visible = pieces.join('').replace(/<!--[\s\S]*?-->/gu, '');
  const [lead, tail] = visible.split(slot);
  if (tail === undefined) return false;
  const containers = [];
  const raw = transformOutsideInlineCode(lead, part => part, () => '');
  for (const match of raw.matchAll(/<(\/?)(details|template|div|section|aside|span)\b[^>]*>/giu)) {
    const tag = match[2].toLowerCase();
    if (!match[1]) containers.push(tag);
    else if (containers.includes(tag)) containers.splice(containers.lastIndexOf(tag));
  }
  const heading = /^ {0,3}#{1,6}(?:[ \t]|$)/mu;
  const section = lead.split(heading).at(-1) + '\n' + tail.split(heading)[0];
  if (containers.length || section.split(/\r\n?|\n/u).some(line => markdownListItem(line)?.orderedStart != null)) return false;
  const instructions = new Set(actions.filter(action => singleLine(action?.instruction))
    .flatMap(action => [action.instruction.trim(), readerText(action.instruction)]));
  return !visible.split(/\r\n?|\n/u).some(line => {
    const item = markdownListItem(line);
    return item?.orderedStart != null && instructions.has(item.content.trim());
  });
}

/** Render one source-backed procedure, or compare the complete proposed guide to that same render. */
export function checkGuideProcedure(guide, data, selection) {
  if (!guide || !['render', 'verify'].includes(guide.stage)) {
    return pending('GUIDE_STAGE_REQUIRED', 'guide.stage', 'Choose render or verify for this procedure.');
  }
  if (!Array.isArray(guide.actions) || !guide.actions.length || guide.actions.length !== data.steps ||
      !Number.isInteger(data.irreversible_steps) || data.harvest_incomplete) {
    return pending('GUIDE_EVIDENCE_MISSING', 'guide.actions', 'Supply all inspected actions and the source counts of steps and irreversible actions.');
  }
  if (!visibleSlot(guide.template, guide.actions)) {
    return pending('GUIDE_TEMPLATE_INVALID', 'guide.template', 'Use one visible {{guide_steps}} between blank lines, with the procedure’s numbered actions only in that slot.');
  }
  const language = typeof guide.language === 'string' ? guide.language.toLowerCase().split('-')[0] : 'en';
  const label = Object.hasOwn(labels.caution, language) ? labels.caution[language] : labels.caution.en;
  const plain = selection.fallbacks.some(block => block.id === 'irreversible-step');
  const eol = guide.template.match(/\r\n?|\n/u)?.[0] ?? '\n';
  const lines = [];
  let irreversible = 0;
  let images = 0;
  for (const [index, action] of guide.actions.entries()) {
    const at = `guide.actions[${index}]`;
    const instruction = readerText(action?.instruction);
    if (!instruction || !readerText(action.source_ref)) {
      return pending('GUIDE_EVIDENCE_MISSING', at, 'Supply one observed instruction and its inspected source reference.');
    }
    if (action.effect === 'irreversible') {
      const consequence = readerText(action.consequence);
      if (!consequence) return pending('GUIDE_EVIDENCE_MISSING', at + '.consequence', 'Supply the specific permanent effect established by the source.');
      if (lines.length && lines.at(-1) !== '') lines.push('');
      lines.push(...(plain ? [`**${label}:** ${consequence}`] : ['> [!CAUTION]', '> ' + consequence]), '');
      irreversible++;
    } else if (action.effect !== 'reversible' || action.consequence !== undefined) {
      return pending('GUIDE_EVIDENCE_MISSING', at + '.effect', 'Classify the observed action. Only an irreversible action carries a permanent consequence.');
    }
    lines.push(`${index + 1}. ${instruction}`);
    if (action.image !== undefined) {
      const image = singleLine(action.image) && [...markdownInlineLinks(action.image)][0];
      images++;
      if (!image?.isImage || image.start !== 1 || image.end !== action.image.length || !image.target || !image.validTitle ||
          images > (data.verified_images ?? 0)) {
        return pending('GUIDE_EVIDENCE_MISSING', at + '.image', 'Supply only the verified inline image selected for this step.');
      }
      lines.push('', ' '.repeat(String(index + 1).length + 2) + action.image, '');
    }
  }
  if (irreversible !== data.irreversible_steps) {
    return pending('GUIDE_EVIDENCE_MISSING', 'data.irreversible_steps', 'The supplied consequences must match the independently inspected count.');
  }
  const markdown = guide.template.replace(slot, () => lines.join(eol).trimEnd());
  if (guide.stage === 'verify' && guide.markdown !== markdown) {
    return pending('GUIDE_DOCUMENT_MISMATCH', 'guide.markdown', 'The complete proposed guide differs from the source-backed render.');
  }
  return { valid: true, errors: [], result: { status: guide.stage === 'verify' ? 'verified' : 'rendered', markdown } };
}
