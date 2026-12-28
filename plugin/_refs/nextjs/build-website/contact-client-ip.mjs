// Server-only. Enable this only when the origin accepts traffic exclusively from
// a trusted ingress that strips incoming X-Contact-Client-IP and overwrites it
// with one client IP derived from its observed peer address or trusted platform metadata.
import { isIP } from 'node:net';

/**
 * @param {Headers} headers
 * @param {string | undefined} [trustedProxy]
 */
export function clientIp(headers, trustedProxy) {
  if (trustedProxy !== '1') return 'unknown';
  const ip = headers.get('x-contact-client-ip')?.trim();
  return ip && isIP(ip) ? ip : 'unknown';
}
