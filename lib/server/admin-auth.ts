import {env} from 'cloudflare:workers';

export function authorized(request: Request): boolean {
  const expected = env.STORE_ADMIN_KEY;
  const got = request.headers.get('authorization')?.replace(/^Bearer /, '') || '';
  if (!expected || got.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
