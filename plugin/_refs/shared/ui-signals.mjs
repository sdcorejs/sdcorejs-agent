import { isUiSource } from './ui-reuse-policy.mjs';

// Search families, never compatibility assertions. Selectors and symbols share the same vocabulary.
const families = {
  'secondary-actions': /(?:actionmenu|moreactions|commandmenu|overflowmenu|contextmenu|splitbutton|buttongroup|dropdown(?:button|menu)?|buttonitem(?:divider)?|menutrigger|popover|menu)$/,
  action: /(?:button|iconbutton|fab)$/,
  'code-display': /(?:codeeditor|codeviewer|codeblock|syntaxhighlight|jsonviewer|pre)$/,
  confirmation: /(?:confirm(?:ation)?(?:service|dialog)?|alertdialog)$/,
  dialog: /(?:dialog|modal|overlay)$/,
  'multi-select': /(?:multiselect|checkboxgroup|tagpicker)$/,
  select: /(?:select|combobox|dropdown)$/,
  input: /(?:input|textfield|textarea|checkbox|switch|toggle|field)$/,
  'mode-switch': /(?:segmented|segmentedcontrol|tabs|tabgroup|togglegroup)$/,
  'inline-edit': /(?:inlineedit|editablecell|quickedit)$/,
  status: /(?:badge|tag|status|chip)$/,
  state: /(?:emptystate|datastate|noresults|loading|spinner|skeleton|errorstate)$/,
  progress: /(?:progress|stepper|timeline)$/,
  filter: /(?:querybar|querybuilder|filterpanel|filterbar|filters)$/,
  date: /(?:datepicker|daterangepicker)$/,
  notification: /(?:toast|snackbar|notification(?:service)?|alert)$/,
  validation: /(?:formfield|validator|errormessage)$/,
  pagination: /(?:pagination|paginator|pager)$/,
  table: /(?:table|grid)$/,
  detail: /(?:detailpanel|drawer|sidepanel)$/,
  help: /(?:tooltip|popover|helptext)$/,
  navigation: /(?:breadcrumb|sidebar|navigation|navlink)$/,
  layout: /(?:header|footer|toolbar|section|page|card|layout|listframe)$/,
};
export const normalize = name => name.toLowerCase().replace(/[-_]/g,'').replace(/(?:component|directive|widget)$/, '');
export function intentsFor(name) {
  const key = normalize(name);
  return Object.keys(families).filter(id => families[id].test(key));
}


const mask = value => value.replace(/[^\n]/g, ' ');
const comments = /<!--[^]*?-->|\/\*[^]*?\*\//g;
const literals = /\/\/[^\n]*|\/\*[^]*?\*\/|"(?:\\[^]|[^"\\])*"|'(?:\\[^]|[^'\\])*'|`(?:\\[^]|[^`\\])*`/g;
const quoted = /"[^"]*"|'[^']*'/g;
const tag = /<([a-zA-Z][\w.-]*)(?=[\s/>])((?:[^"'<>]|"[^"]*"|'[^']*')*)>/g;
const style = /\.(?:s?css|sass|less|styl)$/i;
const singleFile = /\.(?:vue|svelte|astro|html?|cshtml|razor|xaml)$/i;
const features = /permission|tracking|audit|disabled|debounce|throttle|loading|keyboard|focus|aria-|ng-content|slot|template|variant|projected|renderprop|viewed|readonly|language|copy|pagination|sort|filter|selection|sticky|validator|tooltip|click|output|input|icon|divider|dropdown|menu|action[s]?\b/gi;
const colorOrSize = /#[a-f\d]{3,8}\b|(?:rgba?|hsla?)\([^)\n]+\)|\b\d+(?:\.\d+)?(?:px|rem|em)\b/gi;

// Tokenize product markup separately from scripts. Keep offsets for evidence, discard literal bodies.
export function inspectUiFile(path, text, { viaStar = false } = {}) {
  const stars = new Set();
  const signals = [], controls = new Set(), values = new Map(), symbols = [], imports = new Set();
  const lines = [...text.matchAll(/\n/g)].map(m => m.index);
  const ref = pos => {
    let lo = 0, hi = lines.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (lines[mid] < pos) lo = mid + 1;
      else hi = mid;
    }
    return path + ':' + (lo + 1);
  };
  function signal(intent, kind, pos) {
    if (!signals.some(s => s.intent === intent && s.kind === kind)) signals.push({ intent, kind, ref:ref(pos) });
  }
  function css(raw, offset) {
    const cleaned = raw.replace(comments,mask).replace(quoted,mask);
    for (const m of cleaned.matchAll(/([\w-]+)\s*:\s*([^;{}\n]+)/g)) {
      const [,property,value] = m;
      const literal = value.match(colorOrSize)?.[0]?.toLowerCase();
      if (!literal) continue;
      if (property.startsWith('--')) {
        symbols.push({symbol:property, ref:ref(offset + m.index), features:[], intents:['styling'], value:literal});
      } else if (/^(?:color|background|border|outline|gap|padding|margin|font|box-shadow|line-height|letter-spacing)/i.test(property)) {
        signal('styling','literal',offset + m.index);
        values.set(literal,ref(offset + m.index));
      }
    }
  }
  function markup(raw, offset) {
    let count = 0;
    const clean = raw.replace(comments,mask).replace(/\{\{[^]*?\}\}/g,mask)
      .replace(/\{\s*(?:"[^"\n]*"|'[^'\n]*')\s*\}/g, value => value.includes('<') ? mask(value) : value);
    for (const m of clean.matchAll(tag)) {
      const [,name,attrs] = m, pos = offset + m.index;
      if (/\.[jt]sx$/i.test(path) && /[\w$]/.test(raw[m.index-1] ?? '') && !attrs && !m[0].endsWith('/>')) continue;
      const native = /^(?:button|select|input|textarea|dialog|pre|table)$/.test(name);
      const intents = intentsFor(name);
      if (name === 'select' && /\bmultiple\b/.test(attrs)) intents.push('multi-select');
      if (intents.includes('action') && ++count === 2) signal('secondary-actions','action-group',pos);
      // A platform picker has a distinct contract from an ordinary text input.
      const picker = name === 'input' && /(?:^|\s)type\s*=\s*(?:"file"|'file'|file|\{\s*(?:"file"|'file')\s*\})(?=\s|\/|$)/i.test(attrs);
      for (const intent of intents) signal(intent,picker ? 'native-file' : native ? 'native' : 'component',pos);
      if (intents.length) {
        controls.add(normalize(name));
        if (!native) symbols.push({symbol:name, ref:ref(pos), features:hints(attrs), intents, usage:true});
      }
      if (/\b(?:class(?:Name)?|role)=["'][^"']*\b(?:dropdown|menu|popover)\b/i.test(attrs)) signal('secondary-actions','custom',pos);
      if (/\b(?:class(?:Name)?|role)=["'][^"']*\b(?:modal|dialog)\b/i.test(attrs)) signal('dialog','custom',pos);
      const inline = /\bstyle=["']([^"']+)/i.exec(attrs);
      if (inline) css(inline[1], pos);
    }
  }
  function hints(body) {
    return [...new Set((body.match(features) ?? []).map(s => s.toLowerCase()))].slice(0,16);
  }
  function script(raw,offset) {
    const code = raw.replace(literals,(literal,index) => {
      const key = /\b(template|styles?)\s*:\s*\[?\s*$/.exec(raw.slice(Math.max(0,index-40),index));
      if (key && /@Component\s*\(\s*\{[^]*$/.test(raw.slice(Math.max(0,index-1200),index)) && /^['"`]/.test(literal)) {
        if (key[1] === 'template') markup(literal.slice(1,-1),offset+index+1);
        else css(literal.slice(1,-1),offset+index+1);
      }
      if (/\bfrom\s*$/.test(raw.slice(Math.max(0,index-20),index)) && /^['"][@a-z]/i.test(literal))
        imports.add(literal.slice(1,-1));
      if (/\btype\s*=\s*\{?\s*$/i.test(raw.slice(Math.max(0,index-24),index)) && /^(['"])file\1$/i.test(literal))
        return literal;
      if (/\b(?:role|className|class|style)\s*=\s*$/.test(raw.slice(Math.max(0,index-30),index)) &&
          /^['"][^<>{}]*['"]$/.test(literal)) return literal;
      return mask(literal);
    });
    if (/\.[jt]sx?$/i.test(path) && isUiSource(path) && !/\.ts$/i.test(path)) {
      // Ignore operators inside simple attribute expressions without moving evidence
      // or erasing conditional child markup such as {visible && <Control/>}.
      const jsx = code.replace(/=\s*\{[^{}]*\}/g, value =>
        /<[A-Za-z][\w.:-]*[\s/>]/.test(value) ? value : value.replace(/[<>]/g,' '));
      markup(jsx,offset);
    }
    for (const m of code.matchAll(/\bwindow\s*\.\s*(confirm|alert)\s*\(/g))
      signal(m[1] === 'confirm' ? 'confirmation' : 'notification','native',offset+m.index);
    // Resolve local declarations behind a named export. Unexported helpers stay private.
    for (const m of code.matchAll(/\bexport\s*\*\s*from\b/g)) {
      const ref = /^\s*['"](\.{1,2}\/[^'"]+)['"]/.exec(raw.slice(m.index + m[0].length));
      if (ref) stars.add(ref[1]);
    }
    const declarations = new Map();
    const exported = [];
    for (const m of code.matchAll(/\b(export\s+)?(?:default\s+)?(?:declare\s+)?(?:(?:abstract|async)\s+)?(?:class|function|const|let|var)\s+([\w$]+)|\bexport\s*\{([^}]+)\}/g)) {
      if (m[2]) {
        declarations.set(m[2],m.index);
        if (m[1] && !(viaStar && /^export\s+default\b/.test(m[0]))) exported.push([m[2],m[2],m.index]);
      } else {
        for (const spec of m[3].split(',')) {
          const [local,alias] = spec.trim().split(/\s+as\s+/);
          const from = /^\s*from\s*['"](\.{1,2}\/[^'"]+)['"]/.exec(raw.slice(m.index+m[0].length));
          if (/^[\w$]+$/.test(local)) exported.push([local,alias ?? local,m.index,from?.[1]]);
        }
      }
    }
    for (const [local,name,index,from] of exported) {
      if (!/^[\w$]+$/.test(name)) continue;
      const intents = intentsFor(name);
      if (!intents.length) continue;
      const start = declarations.get(local);
      const body = start === undefined ? '' : code.slice(start,start+3200).split(/\n(?:export |declare |class )/)[0];
      if (intents.includes('action') && /(?:dropdown|menu(?:items)?|buttonitem|actions)\b/i.test(body)) intents.push('secondary-actions');
      symbols.push({symbol:name, ref:ref(offset+(start ?? index)), features:hints(body), intents, ...(from && {from,local})});
    }
  }
  if (style.test(path)) css(text,0);
  else if (singleFile.test(path)) {
    const html = text.replace(comments,mask).replace(/<(script|style)\b[^>]*>([^]*?)<\/\1>/gi,(match,kind,body,index) => {
      (kind.toLowerCase() === 'script' ? script : css)(body, index+match.indexOf('>')+1);
      return mask(match);
    });
    markup(html,0);
  } else script(text,0);
  return { signals, symbols, controls, values, imports, stars };
}
