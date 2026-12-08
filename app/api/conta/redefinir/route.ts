import {env} from 'cloudflare:workers';
import {allowAttempt, findOrderByCode, hashPassword, json, orderCode, passwordProblem, startSession, validPhone} from '../../../../lib/server/accounts';

export const runtime = 'edge';

/** Resets the password with the phone plus the code of one of the customer's orders. */
export async function POST(request: Request) {
  if (!env.DB) return json({error: 'As contas ainda não estão disponíveis.'}, 503);
  const body = await request.json().catch(() => ({})) as {phone?: string; code?: string; password?: string};
  const phone = validPhone(body.phone);
  const code = orderCode(body.code);
  if (!phone || !code) return json({error: 'Informe o celular com DDD e o código de um pedido seu (8 letras e números).'}, 400);
  const problem = passwordProblem(body.password);
  if (problem) return json({error: problem}, 400);
  if (!await allowAttempt(env.DB, 'reset:' + phone, 5)) return json({error: 'Muitas tentativas. Aguarde 15 minutos e tente de novo.'}, 429);
  const account = await env.DB.prepare('SELECT id FROM accounts WHERE phone=?').bind(phone).first<{id: string}>();
  const order = await findOrderByCode(env.DB, code, phone);
  if (!account || !order) return json({error: 'Não encontramos um pedido com esse código para este celular.'}, 404);
  const hash = await hashPassword(body.password as string);
  await env.DB.batch([
    env.DB.prepare('UPDATE accounts SET password_hash=?, updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(hash, account.id),
    env.DB.prepare('DELETE FROM account_sessions WHERE account_id=?').bind(account.id),
    env.DB.prepare('UPDATE orders SET account_id=? WHERE id=?').bind(account.id, order.id),
  ]);
  return json({ok: true}, 200, await startSession(env.DB, account.id, request));
}
