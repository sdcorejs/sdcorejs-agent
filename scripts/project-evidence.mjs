// npm may include free-text contact details in an upstream deprecation
// notice. Keep the advisory flag in evidence, never edit the install input.
export function evidenceCopy(data) {
  const copy = structuredClone(data);
  const address = /[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/iu;
  for (const pkg of Object.values(copy.packages ?? {})) {
    if (typeof pkg.deprecated === 'string' && address.test(pkg.deprecated)) pkg.deprecated = true;
  }
  const text = JSON.stringify(copy);
  if (address.test(text) || /https?:\/\/[^/\s"]+@|_authToken|[?&](token|key|signature)=/iu.test(text)) {
    throw Error('Unsafe artifact');
  }
  return copy;
}
