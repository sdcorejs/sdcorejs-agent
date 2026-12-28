import { readFile } from 'node:fs/promises';

function template(name) {
  return readFile(new URL('../build-website/templates/' + name, import.meta.url), 'utf8');
}

export async function renderContactFormFiles({ i18n }) {
  return {
    'src/lib/contact-schema.ts': await template('contact-schema.ts'),
    'src/components/sections/contact-form.tsx': await template('contact-form.tsx'),
    'src/lib/contact-text.ts': await template(i18n ? 'contact-text.i18n.ts' : 'contact-text.single.ts'),
    ...(i18n ? {} : { 'src/content/contact.json': await template('contact.json') }),
  };
}
