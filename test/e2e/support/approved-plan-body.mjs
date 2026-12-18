import { stringify } from 'yaml';

export function contextBlock(context) {
  const data = stringify({ plan_context: context }, {
    aliasDuplicateObjects: false, lineWidth: 0, defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'PLAIN',
  });
  return '```yaml\n' + data + '```\n';
}
