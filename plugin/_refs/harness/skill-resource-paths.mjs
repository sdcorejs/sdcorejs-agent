export function rewritePackageRefs(text, prefix) {
  // Repository ownership globs and Git scope mappings describe the user's checkout.
  // Concrete or templated resource links resolve relative to the installed skill.
  return text.replace(/(^|[^./\w])(?:\.\.\/)*_refs\/(?=[A-Za-z0-9<{*])/gm, (match, boundary, offset) => {
    const tail = text.slice(offset + match.length);
    const repositoryScope = boundary === '`' && (
      tail.startsWith('**`') || /^orchestration\/`[ \t]*->[ \t]*`orchestration`/.test(tail)
    );
    if (repositoryScope) return boundary + '_refs/';
    return boundary + prefix + '_refs/';
  });
}
