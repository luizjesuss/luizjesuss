import {env} from 'cloudflare:workers';
import {applyPaymentResult,fetchMercadoPagoPayment,releaseUnpaidOrder,type PaymentResult} from '../../../../lib/server/mercado-pago';
import {releaseExpiredWhatsAppOrders} from '../../../../lib/server/whatsapp-order';
import {currentAccount} from '../../../../lib/server/accounts';
export const runtime='edge';
export async function GET(_request:Request,context:{params:Promise<{id:string}>}){
  const {id}=await context.params;
  if(!env.DB||!/^[0-9a-f-]{36}$/.test(id))return Response.json({error:'Pedido não encontrado.'},{status:404});
  await releaseExpiredWhatsAppOrders(env.DB,id);
  const order=await env.DB.prepare('SELECT id,status,total_cents,payment_method,created_at,payment_id,payment_attempt_key,payment_checked_at_ms,expires_at_ms FROM orders WHERE id=?').bind(id).first<{
    id:string;status:string;total_cents:number;payment_method:string;created_at:string;payment_id:string|null;payment_attempt_key:string|null;payment_checked_at_ms:number|null;expires_at_ms:number|null;
  }>();
  if(!order)return Response.json({error:'Pedido não encontrado.'},{status:404});
  if(order.status==='aguardando_pagamento'&&order.payment_attempt_key&&env.MERCADO_PAGO_ACCESS_TOKEN&&
    (!order.payment_checked_at_ms||Date.now()-order.payment_checked_at_ms>12_000)){
    const claimed=await env.DB.prepare("UPDATE orders SET payment_checked_at_ms=? WHERE id=? AND status='aguardando_pagamento' AND (payment_checked_at_ms IS NULL OR payment_checked_at_ms<?)")
      .bind(Date.now(),id,Date.now()-12_000).run();
    if(claimed.meta.changes){
      try{
        let payment:PaymentResult|null=order.payment_id?await fetchMercadoPagoPayment(env.MERCADO_PAGO_ACCESS_TOKEN,order.payment_id):null;
        let searchSucceeded=false;
        if(!payment){
          const url=`https://api.mercadopago.com/v1/payments/search?external_reference=${encodeURIComponent(id)}&sort=date_created&criteria=desc`;
          const result=await fetch(url,{headers:{authorization:`Bearer ${env.MERCADO_PAGO_ACCESS_TOKEN}`}});
          if(result.ok){searchSucceeded=true;const search=await result.json() as {results?:PaymentResult[]};payment=search.results?.[0]??null}
        }
        if(payment)await applyPaymentResult(env.DB,payment);
        else if(!order.payment_id&&searchSucceeded&&order.expires_at_ms&&order.expires_at_ms<Date.now())await releaseUnpaidOrder(env.DB,id,'expirado');
      }catch{/* Keep the order pending until the payment service can be checked. */}
    }
  }
  const current=await env.DB.prepare('SELECT id,status,total_cents,payment_method,payment_preference,created_at,payment_id,payment_status_detail,pix_qr_code,pix_qr_code_base64,pix_ticket_url,three_ds_url,three_ds_creq FROM orders WHERE id=?').bind(id).first<{
    id:string;status:string;total_cents:number;payment_method:string;payment_preference:string;created_at:string;payment_id:string|null;payment_status_detail:string|null;
    pix_qr_code:string|null;pix_qr_code_base64:string|null;pix_ticket_url:string|null;three_ds_url:string|null;three_ds_creq:string|null;
  }>();
  if(!current)return Response.json({error:'Pedido não encontrado.'},{status:404});
  const {payment_id,payment_status_detail,pix_qr_code,pix_qr_code_base64,pix_ticket_url,three_ds_url,three_ds_creq,...publicOrder}=current;
  const pix=current.status==='aguardando_pagamento'&&pix_qr_code?{qrCode:pix_qr_code,qrCodeBase64:pix_qr_code_base64,ticketUrl:pix_ticket_url}:null;
  const threeDsInfo=current.status==='aguardando_pagamento'&&payment_status_detail==='pending_challenge'&&three_ds_url&&three_ds_creq
    ?{externalResourceURL:three_ds_url,creq:three_ds_creq}:null;
  // The signed-in owner also sees the pieces and the delivery address.
  let details:unknown=null;
  const account=await currentAccount(env.DB,_request);
  if(account){
    const own=await env.DB.prepare('SELECT items_json,street,address_number,neighborhood,complement FROM orders WHERE id=? AND account_id=?').bind(id,account.id)
      .first<{items_json:string;street:string;address_number:string;neighborhood:string;complement:string}>();
    if(own){let items:unknown[]=[];try{items=JSON.parse(own.items_json)}catch{}details={items,address:`${own.street}, ${own.address_number}${own.complement?', '+own.complement:''}, ${own.neighborhood}, Manaus - AM`}}
  }
  return Response.json({...publicOrder,details,paymentId:threeDsInfo?payment_id:null,statusDetail:payment_status_detail,threeDsInfo,pix},{headers:{'cache-control':'no-store'}});
}
