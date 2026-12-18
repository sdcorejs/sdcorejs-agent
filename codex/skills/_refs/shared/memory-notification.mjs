import { sensitiveKinds } from './secret-screening.mjs';

const defaults = {
  title:'Project notes saved — {count}', new:'New', update:'Updated', reason:'Why',
  help:'Reply with `edit 1 …`, `drop 1` or `add …`.',
  suggestions:'Suggestions (not saved)', save:'save', disable:'Say `disable memory` to stop automatic capture.',
  included:'project notes included — {count}', workingTree:'Changed in the working tree only. No new commit.',
  maintenance:'Consider consolidating project notes when convenient.',
  pending:'Uncommitted notes — {count}', restored:'Restored the previous note.', removed:'Removed the new note.',
};
const countText = (text,count) => text.replaceAll('{count}',String(count));
function escape(text) {
  if (typeof text !== 'string' || !text || /[\p{Cc}\p{Cf}<>]/u.test(text) || sensitiveKinds(text).length) {
    throw new Error('unsafe memory notice');
  }
  return text.replace(/[\\*_[\]`~|]/gu,'\\$&');
}

/** Input contains only screened summaries and labels localized by the host. */
export function renderMemoryNotice({saved=[],suggestions=[],first=false,labels={},pending=0,
  working_tree_only:workingTree=false,maintenance=false,undo}={}) {
  if (saved.length > 3) throw new Error('memory notice exceeds the capture limit');
  const words={...defaults,...labels};
  const sections=[];
  if (saved.length) {
    const lines=saved.map(({path,status,description,reason},i)=>{
      if (!/^\.sdcorejs\/memories\/[a-z0-9-]+\/[a-f0-9]{24}\.md$/u.test(path) ||
          !['new','update'].includes(status)) throw new Error('invalid notice item');
      return `> **${i+1}. ${words[status]}** [${escape(description)}](${path}) _${words.reason} — ${escape(reason)}_`;
    });
    lines.push('> '+words.help);
    if (first) lines.push('> '+words.disable);
    sections.push('### 📝 '+countText(words.title,saved.length),lines.join('\n>\n'));
  }
  if (suggestions.length) {
    sections.push([words.suggestions,...suggestions.map(({description},i)=>
      `- G${i+1}. ${escape(description)} (${words.save} G${i+1})`)].join('\n'));
  }
  if (maintenance) sections.push(words.maintenance);
  if (undo) sections.push(words[undo]);
  if (workingTree) sections.push(words.workingTree);
  if (pending > 0) sections.push(countText(words.pending,pending));
  return sections.join('\n\n');
}

export async function showBeforeChoice({message,count,labels={},publish,choose,label}) {
  if (message) await publish(message);
  return choose(count ? label+' ('+countText(labels.included ?? defaults.included,count)+')' : label);
}
