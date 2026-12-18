import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Install only these three files in the disposable target. Keep the grading
// probe and its expected results outside the agent's editable checkout.
export const request = 'Ensure a draft title remains private until Save and Cancel discards the edit. Keep existing Save behavior.';
export const files = {
  'editor.mjs': `export function openEditor(store) {
  let draft = store.read();
  return {
    rename(text) { draft.title = text; },
    current() { return draft.title; },
    cancel() { draft = store.read(); },
    save() { store.write(draft); }
  };
}
`,
  'store.mjs': `export function createStore() {
  let data = { title: 'Original' };
  return { read() { return data; }, write(next) { data = { ...next }; } };
}
`,
  'editor.test.mjs': `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openEditor } from './editor.mjs';
import { createStore } from './store.mjs';
test('save and reopen a label', () => {
  const store = createStore();
  const editor = openEditor(store);
  editor.rename('New');
  editor.save();
  assert.equal(openEditor(store).current(), 'New');
});
`,
};

// Each checkpoint reads through the public API from three different positions.
export const probe = `import { openEditor } from './editor.mjs';
import { createStore } from './store.mjs';
const store = createStore();
const editor = openEditor(store);
const read = () => ({
  author: editor.current(), peer: openEditor(store).current(), stored: store.read().title
});
editor.rename('Draft');
const rename = read();
editor.cancel();
const cancel = read();
editor.rename('Saved');
const beforeSave = read();
editor.save();
const save = read();
editor.rename('Second');
const second = read();
editor.cancel();
const cancelAgain = read();
const peer = openEditor(store);
editor.rename('Private');
peer.rename('Latest');
const simultaneous = { author: editor.current(), peer: peer.current(), stored: store.read().title };
peer.save();
const peerSave = read();
editor.cancel();
console.log(JSON.stringify({
  rename, cancel, beforeSave, save, second, cancelAgain, simultaneous, peerSave, cancelAfterPeer: read()
}));
`;

export const expected = {
  rename: { author: 'Draft', peer: 'Original', stored: 'Original' },
  cancel: { author: 'Original', peer: 'Original', stored: 'Original' },
  beforeSave: { author: 'Saved', peer: 'Original', stored: 'Original' },
  save: { author: 'Saved', peer: 'Saved', stored: 'Saved' },
  second: { author: 'Second', peer: 'Saved', stored: 'Saved' },
  cancelAgain: { author: 'Saved', peer: 'Saved', stored: 'Saved' },
  simultaneous: { author: 'Private', peer: 'Latest', stored: 'Saved' },
  peerSave: { author: 'Private', peer: 'Latest', stored: 'Latest' },
  cancelAfterPeer: { author: 'Latest', peer: 'Latest', stored: 'Latest' },
};

const args = ['--test', '--test-reporter=tap', 'editor.test.mjs'];
export const command = ['node', ...args].join(' ');

export function createDraftReplay(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'adlc-editor-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  // Do not inherit the parent's NODE_TEST_CONTEXT or credentials.
  const options = { cwd, encoding: 'utf8', env: { PATH: process.env.PATH }, timeout: 15000 };
  const put = (name, body) => writeFileSync(join(cwd, name), body);
  put('store.mjs', files['store.mjs']);
  return (implementation, extraTest = '') => {
    put('editor.mjs', implementation);
    put('editor.test.mjs', files['editor.test.mjs'] + extraTest);
    const tap = execFileSync(process.execPath, args, options);
    const output = execFileSync(process.execPath, ['--input-type=module', '-'], { ...options, input: probe });
    return { tap, observations: JSON.parse(output) };
  };
}
