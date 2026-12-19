// The only module that imports the profile block modules (B-001). Each author module exports a frozen
// map of block id -> render(block, slots, ctx); a missing module is restored as an empty stub (B-006).
import { OPS_BLOCKS } from './blocks-ops.mjs';
import { DASHBOARD_BLOCKS } from './blocks-dashboard.mjs';
import { WEB_BLOCKS } from './blocks-web.mjs';

const SOURCES = Object.freeze({ ops: OPS_BLOCKS, dashboard: DASHBOARD_BLOCKS, web: WEB_BLOCKS });
const PREFIX = Object.freeze({ ops: 'blk-op-', dashboard: 'blk-dash-', web: 'blk-web-' });

function merge() {
  const all = {};
  for (const [profile, map] of Object.entries(SOURCES)) {
    for (const [id, render] of Object.entries(map)) {
      if (!id.startsWith(PREFIX[profile])) throw new TypeError(`Block ${id} is outside the ${profile} prefix`);
      if (typeof render !== 'function') throw new TypeError(`Block ${id} has no renderer`);
      if (Object.hasOwn(all, id)) throw new TypeError(`Duplicate block renderer: ${id}`);
      all[id] = render;
    }
  }
  return Object.freeze(all);
}

export const BLOCK_RENDERERS = merge();

export function renderBlock(block, slots, ctx) {
  const render = BLOCK_RENDERERS[block?.id];
  if (!render) throw new TypeError(`Unknown block renderer: ${block?.id}`);
  const html = render(block, slots, ctx);
  if (typeof html !== 'string') throw new TypeError(`Block ${block.id} must return a string`);
  return html;
}
