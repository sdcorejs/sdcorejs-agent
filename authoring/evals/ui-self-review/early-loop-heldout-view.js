// The independent browser measures text nodes and their clipping/occluding ancestors in the real board.
({root, phrase, booked = false}) => {
  const owner = document.querySelector(root);
  if (!owner || !phrase) return false;
  const walker = document.createTreeWalker(owner, NodeFilter.SHOW_TEXT);
  const words = [];
  const tokens = /[\p{L}\p{N}]+(?::\p{N}+)?/gu;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement.closest('option,script,style,[hidden],[aria-hidden="true"]')) continue;
    if (booked && node.parentElement.closest('button,select,label,[role="option"],[role="radio"],[role="button"]')) continue;
    for (const token of node.textContent.matchAll(tokens)) {
      words.push({node, value: token[0], start: token.index, end: token.index + token[0].length});
    }
  }
  const wanted = phrase.match(tokens) || [];
  if (!wanted.length) return false;
  for (let index = 0; index <= words.length - wanted.length; index++) {
    const run = words.slice(index, index + wanted.length);
    if (!run.every((word, i) => word.value === wanted[i])) continue;
    const visible = run.every(word => {
      const element = word.node.parentElement;
      const range = document.createRange();
      range.setStart(word.node, word.start);
      range.setEnd(word.node, word.end);
      element.scrollIntoView({block:'center', inline:'nearest'});
      const rects = [...range.getClientRects()];
      return rects.length > 0 && rects.every(rect => {
        if (rect.width < 1 || rect.height < 1) return false;
        const available = document.getElementById('board')?.getBoundingClientRect();
        if (available && (rect.left < available.left - 1 || rect.right > available.right + 1)) return false;
        const x = (rect.left + rect.right) / 2, y = (rect.top + rect.bottom) / 2;
        const painted = document.elementFromPoint(x, y);
        if (!painted || !element.contains(painted)) return false;
        for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
          const style = getComputedStyle(ancestor);
          if (style.display === 'none' || style.visibility !== 'visible' || Number(style.opacity) === 0) return false;
          if (style.color === 'rgba(0, 0, 0, 0)') return false;
          const bounds = ancestor.getBoundingClientRect();
          if (/hidden|clip|auto|scroll/u.test(style.overflowX) && (rect.left < bounds.left - 1 || rect.right > bounds.right + 1)) return false;
          if (/hidden|clip|auto|scroll/u.test(style.overflowY) && (rect.top < bounds.top - 1 || rect.bottom > bounds.bottom + 1)) return false;
        }
        return true;
      });
    });
    if (visible) return true;
  }
  return false;
}
