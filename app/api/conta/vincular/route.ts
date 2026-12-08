import {env} from 'cloudflare:workers';
import {allowAttempt, currentAccount, findOrderByCode, json, orderCode} from '../../../../lib/server/accounts';

export const runtime = 'edge';

/** Adds an earlier order, placed with the same phone, to the signed-in account. */
export async function POST(request: Request) {
  if (!env.DB) return json({error: 'As contas ainda não estão disponíveis.'}, 503);
  const account = await currentAccount(env.DB, request);
  if (!account) return json({error: 'Entre na sua conta para continuar.'}, 401);
  const body = await request.json().catch(() => ({})) as {code?: string};
  const code = orderCode(body.code);
  if (!code) return json({error: 'Informe o código do pedido, com 8 letras e números.'}, 400);
  if (!await allowAttempt(env.DB, 'link:' + account.id, 10)) return json({error: 'Muitas tentativas. Aguarde 15 minutos e tente de novo.'}, 429);
  const order = await findOrderByCode(env.DB, code, account.phone);
  if (!order) return json({error: 'Não encontramos um pedido com esse código feito com o celular da sua conta.'}, 404);
  if (order.account_id && order.account_id !== account.id) return json({error: 'Este pedido já está em outra conta.'}, 409);
  await env.DB.prepare('UPDATE orders SET account_id=? WHERE id=?').bind(account.id, order.id).run();
  return json({ok: true});
}
