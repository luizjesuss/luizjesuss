import {env} from 'cloudflare:workers';
import {applyPaymentResult, releaseUnpaidOrder, type PaymentResult} from '../../../lib/server/mercado-pago';

export const runtime='edge';
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});

type BrickData={
  payment_method_id?:string;
  token?:string;
  installments?:number|string;
  issuer_id?:number|string;
  transaction_amount?:number;
  payer?:{email?:string;identification?:{type?:string;number?:string}};
};
type OrderRow={id:string;status:string;payment_method:string;payment_id:string|null;payment_attempt_key:string|null;total_cents:number;customer_name:string;customer_email:string;postal_code:string;street:string;address_number:string;neighborhood:string;expires_at_ms:number|null};

export async function POST(request:Request){
  if(env.ONLINE_PAYMENTS_ENABLED!=='true')
    return reply({error:'O pagamento online está em espera. Combine o pagamento com a vendedora.'},503);
  if(!env.DB||!env.MERCADO_PAGO_ACCESS_TOKEN||!env.MERCADO_PAGO_PUBLIC_KEY)
    return reply({error:'O pagamento online ainda não está configurado.'},503);
  if(!request.headers.get('content-type')?.includes('application/json'))return reply({error:'Formato inválido.'},415);
  let input:{orderId?:string;formData?:BrickData};
  try{input=await request.json() as typeof input}catch{return reply({error:'Dados de pagamento inválidos.'},400)}
  if(!input.orderId||!/^[0-9a-f-]{36}$/i.test(input.orderId))return reply({error:'Pedido inválido.'},400);
  const order=await env.DB.prepare('SELECT id,status,payment_method,payment_id,payment_attempt_key,total_cents,customer_name,customer_email,postal_code,street,address_number,neighborhood,expires_at_ms FROM orders WHERE id=?')
    .bind(input.orderId).first<OrderRow>();
  if(!order||order.payment_method!=='mercado_pago')return reply({error:'Pedido não encontrado.'},404);
  if(order.status!=='aguardando_pagamento')return reply({orderId:order.id,status:order.status},409);
  if(order.payment_id)return reply({orderId:order.id,status:order.status,paymentId:order.payment_id},409);
  if(order.expires_at_ms!==null&&order.expires_at_ms<Date.now()){
    if(!order.payment_attempt_key)await releaseUnpaidOrder(env.DB,order.id,'expirado');
    return reply({error:'O prazo deste pedido terminou. Refaça a compra para conferir o estoque.'},409);
  }
  const form=input.formData;
  const method=typeof form?.payment_method_id==='string'?form.payment_method_id.trim():'';
  const email=typeof form?.payer?.email==='string'?form.payer.email.trim():'';
  if(!method||!(/^[a-z0-9_]{2,30}$/i.test(method))||!email||!(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))
    return reply({error:'Revise o método de pagamento e o e-mail.'},400);
  // The Brick amount is informative; only the server-side order total is charged.
  if(typeof form?.transaction_amount==='number'&&Math.round(form.transaction_amount*100)!==order.total_cents)
    return reply({error:'O valor mudou. Revise o pedido antes de pagar.'},409);
  const isPix=method==='pix';
  const idType=typeof form?.payer?.identification?.type==='string'?form.payer.identification.type:'';
  const idNumber=typeof form?.payer?.identification?.number==='string'?form.payer.identification.number.replace(/\D/g,''):'';
  if(isPix&&(!idType||!idNumber||idNumber.length<11||idNumber.length>14))
    return reply({error:'Informe o documento solicitado para pagar com Pix.'},400);
  const installments=Number(form?.installments??1);
  if(!isPix&&(typeof form?.token!=='string'||!form.token||form.token.length>200||!Number.isInteger(installments)||installments<1||installments>12))
    return reply({error:'Revise os dados do cartão e as parcelas.'},400);
  const issuerId=form?.issuer_id?Number(form.issuer_id):undefined;
  if(issuerId!==undefined&&(!Number.isInteger(issuerId)||issuerId<1))return reply({error:'Emissor do cartão inválido.'},400);

  // A stable key gives repeat submissions the same Mercado Pago result instead of a second charge.
  const newKey=crypto.randomUUID();
  await env.DB.prepare("UPDATE orders SET payment_attempt_key=COALESCE(payment_attempt_key,?) WHERE id=? AND status='aguardando_pagamento'")
    .bind(newKey,order.id).run();
  const current=await env.DB.prepare('SELECT status,payment_attempt_key,payment_id FROM orders WHERE id=?').bind(order.id)
    .first<{status:string;payment_attempt_key:string|null;payment_id:string|null}>();
  if(!current||current.status!=='aguardando_pagamento'||current.payment_id||!current.payment_attempt_key)
    return reply({error:'O estado do pedido mudou. Atualize a página.'},409);

  const origin=new URL(request.url).origin;
  const names=order.customer_name.trim().split(/\s+/);
  const payer:Record<string,unknown>={
    email,first_name:names[0],last_name:names.slice(1).join(' '),
  };
  if(idType&&idNumber)payer.identification={type:idType,number:idNumber};
  if(isPix)payer.address={zip_code:order.postal_code,street_name:order.street,street_number:order.address_number,neighborhood:order.neighborhood,city:'Manaus',federal_unit:'AM'};
  const payload:Record<string,unknown>={
    transaction_amount:order.total_cents/100,
    description:`Acli Fit - Pedido ${order.id.slice(0,8)}`,
    external_reference:order.id,
    payment_method_id:method,
    payer,
  };
  if(origin.startsWith('https://'))payload.notification_url=`${origin}/api/mercado-pago/webhook`;
  if(isPix)payload.date_of_expiration=new Date(Date.now()+24*60*60_000).toISOString();
  else {
    payload.token=form!.token;
    payload.installments=installments;
    payload.three_d_secure_mode='optional';
    if(issuerId!==undefined)payload.issuer_id=issuerId;
  }
  let response:Response;
  try{
    response=await fetch('https://api.mercadopago.com/v1/payments',{
      method:'POST',headers:{authorization:`Bearer ${env.MERCADO_PAGO_ACCESS_TOKEN}`,'content-type':'application/json','x-idempotency-key':current.payment_attempt_key},
      body:JSON.stringify(payload),
    });
  }catch{return reply({error:'A conexão com o pagamento falhou. Aguarde a atualização deste pedido antes de tentar novamente.'},502)}
  if(!response.ok){
    if(response.status>=400&&response.status<500)await releaseUnpaidOrder(env.DB,order.id,'pagamento_recusado');
    return reply({error:response.status>=500?'O serviço de pagamento está temporariamente indisponível.':'O pagamento não foi aceito. Revise os dados e faça um novo pedido.'},response.status>=500?502:400);
  }
  let payment:PaymentResult;
  try{payment=await response.json() as PaymentResult}catch{return reply({error:'Não foi possível confirmar o resultado. Aguarde a atualização do pedido.'},502)}
  const status=await applyPaymentResult(env.DB,payment);
  if(!status)return reply({error:'A resposta do pagamento não corresponde ao pedido. Aguarde a conferência.'},502);
  if(isPix&&status==='aguardando_pagamento')await env.DB.prepare('UPDATE orders SET expires_at_ms=? WHERE id=? AND status=?')
    .bind(Date.now()+26*60*60_000,order.id,'aguardando_pagamento').run();
  const transaction=payment.point_of_interaction?.transaction_data;
  const challenge=payment.status_detail==='pending_challenge'&&payment.three_ds_info?.external_resource_url&&payment.three_ds_info?.creq
    ?{externalResourceURL:payment.three_ds_info.external_resource_url,creq:payment.three_ds_info.creq}:null;
  return reply({orderId:order.id,status,statusDetail:payment.status_detail||null,paymentId:String(payment.id),
    threeDsInfo:challenge,
    ...(transaction?{pix:{qrCode:transaction.qr_code||null,qrCodeBase64:transaction.qr_code_base64||null,ticketUrl:transaction.ticket_url||null}}:{}),
  });
}
