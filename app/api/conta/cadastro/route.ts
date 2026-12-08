import {env} from 'cloudflare:workers';
import {allowAttempt, findOrderByCode, hashPassword, json, orderCode, passwordProblem, startSession, validPhone} from '../../../../lib/server/accounts';

export const runtime = 'edge';

/** Creates an account. An order id from the checkout links that order right away. */
export async function POST(request: Request) {
  if (!env.DB) return json({error: 'As contas ainda não estão disponíveis.'}, 503);
  const body = await request.json().catch(() => ({})) as {name?: string; phone?: string; password?: string; orderId?: string};
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 100) : '';
  const phone = validPhone(body.phone);
  if (name.length < 3) return json({error: 'Informe seu nome completo.'}, 400);
  if (!phone) return json({error: 'Informe um celular válido com DDD.'}, 400);
  const problem = passwordProblem(body.password);
  if (problem) return json({error: problem}, 400);
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  if (!await allowAttempt(env.DB, 'signup:' + ip, 10, 60 * 60_000)) return json({error: 'Muitas contas criadas agora. Tente de novo mais tarde.'}, 429);
  const exists = await env.DB.prepare('SELECT 1 FROM accounts WHERE phone=?').bind(phone).first();
  if (exists) return json({error: 'Já existe uma conta com este celular. Entre com sua senha ou use “Esqueci a senha”.', code: 'ACCOUNT_EXISTS'}, 409);
  const id = crypto.randomUUID();
  const statements = [env.DB.prepare('INSERT INTO accounts(id,phone,name,password_hash) VALUES(?,?,?,?)').bind(id, phone, name, await hashPassword(body.password as string))];
  const code = orderCode(body.orderId);
  if (code.length === 36) {
    const order = await findOrderByCode(env.DB, code, phone);
    if (order && !order.account_id) statements.push(env.DB.prepare('UPDATE orders SET account_id=? WHERE id=? AND account_id IS NULL').bind(id, order.id));
  }
  try {
    await env.DB.batch(statements);
  } catch {
    return json({error: 'Já existe uma conta com este celular. Entre com sua senha.', code: 'ACCOUNT_EXISTS'}, 409);
  }
  return json({ok: true}, 201, await startSession(env.DB, id, request));
}
