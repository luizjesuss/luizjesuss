import {env} from 'cloudflare:workers';
import {authorized} from '../../../../../lib/server/admin-auth';
import {cancelWhatsAppOrder} from '../../../../../lib/server/whatsapp-order';
export const runtime='edge';
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
const statuses=['aguardando_confirmacao','em_separacao','enviado','concluido','cancelado'] as const;
export async function PATCH(request:Request,context:{params:Promise<{id:string}>}){
  if(!authorized(request))return reply({error:'Acesso não autorizado.'},401);
  if(!env.DB)return reply({error:'Banco indisponível.'},503);
  const {id}=await context.params;
  if(!/^[0-9a-f-]{36}$/i.test(id))return reply({error:'Pedido inválido.'},400);
  let body:{action?:string;status?:string};try{body=await request.json() as typeof body}catch{return reply({error:'Solicitação inválida.'},400)}
  if(body.action==='mark_cash_paid'){
    const result=await env.DB.prepare("UPDATE orders SET status='pago' WHERE id=? AND payment_method='dinheiro' AND status='aguardando_dinheiro'")
      .bind(id).run();
    if(!result.meta.changes)return reply({error:'Este pedido não aguarda pagamento em dinheiro.'},409);
    return reply({id,status:'pago'});
  }
  if(!statuses.includes(body.status as typeof statuses[number]))return reply({error:'Status inválido.'},400);
  const current=await env.DB.prepare('SELECT payment_method,status FROM orders WHERE id=?').bind(id)
    .first<{payment_method:string;status:string}>();
  if(!current)return reply({error:'Pedido não encontrado.'},404);
  if(current.payment_method!=='whatsapp')return reply({error:'Esse pedido usa o fluxo de pagamento anterior.'},409);
  if(current.status===body.status)return reply({id,status:current.status});
  const sequence=['aguardando_confirmacao','em_separacao','enviado','concluido'];
  const currentIndex=sequence.indexOf(current.status);
  if(currentIndex<0||currentIndex===sequence.length-1)
    return reply({error:'Este pedido já foi encerrado.'},409);
  if(body.status==='cancelado'){
    if(current.status==='enviado')return reply({error:'O pedido já foi enviado. Resolva a devolução antes de ajustar o estoque.'},409);
    const changed=await cancelWhatsAppOrder(env.DB,id,'cancelado');
    return changed?reply({id,status:'cancelado'}):reply({error:'Não foi possível cancelar o pedido.'},409);
  }
  if(sequence.indexOf(body.status||'')<=currentIndex)return reply({error:'Escolha uma etapa posterior do pedido.'},409);
  const result=await env.DB.prepare(`UPDATE orders SET status=?,expires_at_ms=? WHERE id=? AND payment_method='whatsapp'
    AND status=?`).bind(body.status,null,id,current.status).run();
  if(!result.meta.changes)return reply({error:'O status do pedido mudou. Atualize a página.'},409);
  return reply({id,status:body.status});
}
