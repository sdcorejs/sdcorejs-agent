const labels = {
  NOTE: ['Lưu ý', 'Note'], TIP: ['Mẹo', 'Tip'], IMPORTANT: ['Quan trọng', 'Important'],
  WARNING: ['Cảnh báo', 'Warning'], CAUTION: ['Thận trọng', 'Caution'],
};

// Use the installed Astro Markdown processor. Quoted prose and code keep their original markup.
export default {
  name: 'localized-github-alerts',
  element: {
    filter: ['blockquote'],
    visit(node, ctx) {
      const paragraph = node.children.find(child => child.type === 'element' && child.tagName === 'p');
      const first = paragraph?.children[0];
      const marker = first?.type === 'text' && first.value.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:\r?\n|$)/);
      if (!marker) return;
      const language = ctx.fileURL?.pathname.includes('/content/en/') ? 1 : 0;
      ctx.setProperty(node, 'className', ['doc-alert']);
      ctx.replaceNode(first, [
        { type: 'element', tagName: 'strong', properties: {}, children: [{ type: 'text', value: labels[marker[1]][language] }] },
        { type: 'text', value: ' · ' + first.value.slice(marker[0].length) },
      ]);
    },
  },
};
