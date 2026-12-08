import {env} from 'cloudflare:workers';
import {allowAttempt, clearAttempts, json, startSession, validPhone, verifyPassword} from '../../../../lib/server/accounts';

export const runtime = 'edge';

export async function POST(request: Request) {
  if (!env.DB) return json({error: 'As contas ainda não estão disponíveis.'}, 503);
  const body = await request.json().catch(() => ({})) as {phone?: string; password?: string};
  const phone = validPhone(body.phone);
  if (!phone || typeof body.password !== 'string' || !body.password) return json({error: 'Informe o celular com DDD e a senha.'}, 400);
  const key = 'login:' + phone;
  if (!await allowAttempt(env.DB, key)) return json({error: 'Muitas tentativas. Aguarde 15 minutos e tente de novo.'}, 429);
  const account = await env.DB.prepare('SELECT id,password_hash FROM accounts WHERE phone=?').bind(phone).first<{id: string; password_hash: string}>();
  if (!account || !await verifyPassword(body.password, account.password_hash)) return json({error: 'Celular ou senha incorretos.'}, 401);
  await clearAttempts(env.DB, key);
  return json({ok: true}, 200, await startSession(env.DB, account.id, request));
}
