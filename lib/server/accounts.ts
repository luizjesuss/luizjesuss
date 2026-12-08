import {normalizeCustomerPhone} from './customer-phone';

export type Account = {id: string; phone: string; name: string};

const COOKIE = 'acli_session';
const SESSION_DAYS = 60;
const ITERATIONS = 100_000; // Workers' PBKDF2 limit.
const encoder = new TextEncoder();

const toHex = (bytes: ArrayBuffer | Uint8Array) =>
  Array.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex: string): Uint8Array<ArrayBuffer> => new Uint8Array(hex.match(/../g)?.map(h => parseInt(h, 16)) ?? []);
const sha256 = async (value: string) => toHex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));

async function derive(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt, iterations}, key, 256));
}

export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITERATIONS}$${toHex(salt)}$${toHex(await derive(password, salt, ITERATIONS))}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [scheme, iterations, salt, hash] = stored.split('$');
  if (scheme !== 'pbkdf2' || !iterations || !salt || !hash) return false;
  const actual = await derive(password, fromHex(salt), Number(iterations));
  const expected = fromHex(hash);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
  return diff === 0;
}

export function validPhone(raw: unknown) {
  if (typeof raw !== 'string' || !/^\+?[0-9 ()-]{10,20}$/.test(raw.trim())) return '';
  const phone = normalizeCustomerPhone(raw);
  return phone.length >= 10 && phone.length <= 11 ? phone : '';
}

export const passwordProblem = (password: unknown) =>
  typeof password !== 'string' || password.length < 6 ? 'A senha precisa ter pelo menos 6 caracteres.'
    : password.length > 100 ? 'Use uma senha de até 100 caracteres.' : '';

/** Accepts the full order id or the 8-character code shown to the customer. */
export function orderCode(raw: unknown) {
  if (typeof raw !== 'string') return '';
  const value = raw.trim().toLowerCase().replace(/^#/, '');
  return /^[0-9a-f]{8}$/.test(value) || /^[0-9a-f-]{36}$/.test(value) ? value : '';
}

export async function findOrderByCode(db: D1Database, code: string, phone: string) {
  const query = code.length === 36
    ? db.prepare('SELECT id, account_id FROM orders WHERE id=? AND customer_phone_normalized=?').bind(code, phone)
    : db.prepare('SELECT id, account_id FROM orders WHERE substr(id,1,8)=? AND customer_phone_normalized=? ORDER BY created_at DESC LIMIT 1').bind(code, phone);
  return query.first<{id: string; account_id: string | null}>();
}

/** Counts attempts per key; returns false once the limit is reached in the window. */
export async function allowAttempt(db: D1Database, key: string, limit = 8, windowMs = 15 * 60_000) {
  const now = Date.now();
  const row = await db.prepare('SELECT count, window_start_ms FROM auth_attempts WHERE key=?').bind(key).first<{count: number; window_start_ms: number}>();
  if (!row || now - row.window_start_ms > windowMs) {
    await db.prepare('INSERT INTO auth_attempts(key,count,window_start_ms) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=1, window_start_ms=excluded.window_start_ms').bind(key, now).run();
    return true;
  }
  if (row.count >= limit) return false;
  await db.prepare('UPDATE auth_attempts SET count=count+1 WHERE key=?').bind(key).run();
  return true;
}
export const clearAttempts = (db: D1Database, key: string) => db.prepare('DELETE FROM auth_attempts WHERE key=?').bind(key).run();

function readCookie(request: Request) {
  const header = request.headers.get('cookie') || '';
  const match = header.split(/;\s*/).find(part => part.startsWith(COOKIE + '='));
  return match ? decodeURIComponent(match.slice(COOKIE.length + 1)) : '';
}

export async function currentAccount(db: D1Database, request: Request): Promise<Account | null> {
  const token = readCookie(request);
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  return db.prepare(`SELECT a.id, a.phone, a.name FROM account_sessions s JOIN accounts a ON a.id=s.account_id
    WHERE s.token_hash=? AND s.expires_at_ms>?`).bind(await sha256(token), Date.now()).first<Account>();
}

/** Creates a session and returns the Set-Cookie header value. */
export async function startSession(db: D1Database, accountId: string, request: Request) {
  const token = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const expires = Date.now() + SESSION_DAYS * 86_400_000;
  await db.batch([
    db.prepare('DELETE FROM account_sessions WHERE expires_at_ms<?').bind(Date.now()),
    db.prepare('INSERT INTO account_sessions(token_hash,account_id,expires_at_ms) VALUES(?,?,?)').bind(await sha256(token), accountId, expires),
  ]);
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86_400}${secure}`;
}

export async function endSession(db: D1Database, request: Request) {
  const token = readCookie(request);
  if (/^[0-9a-f]{64}$/.test(token)) await db.prepare('DELETE FROM account_sessions WHERE token_hash=?').bind(await sha256(token)).run();
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export const json = (body: unknown, status = 200, cookie?: string) => Response.json(body, {
  status,
  headers: {'cache-control': 'no-store', ...(cookie ? {'set-cookie': cookie} : {})},
});
