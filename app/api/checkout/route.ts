import {env} from 'cloudflare:workers';
import {deliveryCents} from '../../../lib/catalog';
import {isManausPostalCode} from '../../../lib/delivery';
import {normalizeCustomerPhone} from '../../../lib/server/customer-phone';
import {releaseAbandonedCheckouts} from '../../../lib/server/mercado-pago';
import {aggregateLineItems} from '../../../lib/server/checkout-stock';
import {getProduct,validProductVariant} from '../../../lib/server/products';
import {releaseExpiredWhatsAppOrders} from '../../../lib/server/whatsapp-order';
import {paymentLabels, type PaymentPreference} from '../../../lib/order-message';
import {currentAccount} from '../../../lib/server/accounts';

export const runtime='edge';
type Item={id:number;size:string;color:string;quantity:number};
type PricedItem=Item&{name:string;unitCents:number};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
const field=(value:unknown,max:number)=>typeof value==='string'&&value.trim().length<=max?value.trim():'';
async function existingOrder(db:D1Database,key:string,fingerprint:string):Promise<Response|null>{
  const order=await db.prepare(`SELECT id,status,items_json,total_cents,delivery_cents,request_fingerprint
    FROM orders WHERE client_request_id=? AND payment_method='whatsapp'`).bind(key).first<{
    id:string;status:string;items_json:string;total_cents:number;delivery_cents:number;request_fingerprint:string;
  }>();
  if(!order)return null;
  if(order.request_fingerprint!==fingerprint)return reply({error:'Este pedido já foi enviado com outros dados. Revise a sacola e tente novamente.',code:'ORDER_ALREADY_SUBMITTED'},409);
  return reply({orderId:order.id,status:order.status,amount:order.total_cents/100,totalCents:order.total_cents,
    deliveryCents:order.delivery_cents,items:JSON.parse(order.items_json)});
}

export async function POST(request:Request){
  let idempotency:{key:string;fingerprint:string}|null=null;
  try{
    if(!env.DB)return reply({error:'O registro de pedidos ainda não está disponível.'},503);
    await Promise.all([releaseAbandonedCheckouts(env.DB),releaseExpiredWhatsAppOrders(env.DB)]);
    const body=await request.json() as {items?:Item[];customer?:Record<string,string>;payment?:string;paymentPreference?:PaymentPreference;expectedTotalCents?:number;clientRequestId?:string};
    if(!Array.isArray(body.items)||body.items.length===0||body.items.length>20)return reply({error:'Revise as peças da sacola.'},400);
    if(body.payment!=='whatsapp')return reply({error:'No momento, o pedido é concluído com a vendedora pelo WhatsApp.'},400);
    if(!body.paymentPreference||!Object.hasOwn(paymentLabels,body.paymentPreference))return reply({error:'Escolha como prefere pagar.'},400);
    if(!body.clientRequestId||!/^[0-9a-f-]{36}$/i.test(body.clientRequestId))return reply({error:'Atualize a página para iniciar seu pedido com segurança.'},400);
    const raw=body.customer||{};
    const c={name:field(raw.name,100),phone:field(raw.phone,20),email:field(raw.email,200),cep:field(raw.cep,9),
      street:field(raw.street,160),number:field(raw.number,20),neighborhood:field(raw.neighborhood,100),
      complement:field(raw.complement,160),reference:field(raw.reference,160)};
    const normalizedPhone=normalizeCustomerPhone(c.phone);
    if(c.name.length<3||!/^\+?[0-9 ()-]{10,20}$/.test(c.phone)||normalizedPhone.length<10||normalizedPhone.length>11||
      (c.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email))||!/^\d{5}-?\d{3}$/.test(c.cep)||
      !c.street||!c.number||!c.neighborhood)
      return reply({error:'Preencha nome, celular, CEP e endereço de entrega.'},400);
    if(!isManausPostalCode(c.cep))return reply({error:'A entrega de R$ 10,00 atende apenas CEPs de Manaus (69000-001 a 69099-999).'},400);
    const fingerprintBytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify({items:body.items,customer:c,paymentPreference:body.paymentPreference})));
    const fingerprint=Array.from(new Uint8Array(fingerprintBytes),byte=>byte.toString(16).padStart(2,'0')).join('');
    idempotency={key:body.clientRequestId,fingerprint};
    const previous=await existingOrder(env.DB,body.clientRequestId,fingerprint);
    if(previous)return previous;
    const validated:PricedItem[]=[];
    for(const item of body.items){
      const product=await getProduct(env.DB,Number(item.id));
      if(!product||!Number.isInteger(item.quantity)||item.quantity<1||item.quantity>10||
        typeof item.size!=='string'||typeof item.color!=='string'||
        !await validProductVariant(env.DB,product,item.size,item.color))
        return reply({error:'Revise tamanho, cor e quantidade das peças.'},400);
      validated.push({id:product.id,name:product.name,size:item.size,color:item.color,quantity:item.quantity,unitCents:Math.round(product.price*100)});
    }
    const items=aggregateLineItems(validated);
    const subtotal=items.reduce((sum,item)=>sum+item.unitCents*item.quantity,0);
    const total=subtotal+deliveryCents;
    if(body.expectedTotalCents!==undefined&&body.expectedTotalCents!==total)
      return reply({error:'O preço mudou. Confira o novo total e confirme o pedido novamente.',code:'PRICE_CHANGED',totalCents:total},409);
    // Orders placed while signed in go straight to the customer's account.
    const account=await currentAccount(env.DB,request);
    const id=crypto.randomUUID();
    const reserved:Item[]=[];
    const reserve:D1PreparedStatement[]=[];
    for(const item of items){
      const row=await env.DB.prepare('SELECT quantity FROM inventory WHERE product_id=? AND size=? AND color=?')
        .bind(item.id,item.size,item.color).first<{quantity:number}>();
      if(row){
        if(row.quantity<item.quantity)return reply({error:`${item.name} (${item.size}, ${item.color}) está indisponível nessa quantidade.`},409);
        reserved.push({id:item.id,size:item.size,color:item.color,quantity:item.quantity});
        reserve.push(env.DB.prepare('UPDATE inventory SET quantity=quantity-? WHERE product_id=? AND size=? AND color=?')
          .bind(item.quantity,item.id,item.size,item.color));
      }
    }
    const expiresAt=Date.now()+24*60*60_000;
    const customer=env.DB.prepare(`INSERT INTO customers(phone,name,email,postal_code,street,address_number,neighborhood,complement,address_reference)
      VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(phone) DO UPDATE SET name=excluded.name,email=excluded.email,
      postal_code=excluded.postal_code,street=excluded.street,address_number=excluded.address_number,
      neighborhood=excluded.neighborhood,complement=excluded.complement,address_reference=excluded.address_reference,
      updated_at=CURRENT_TIMESTAMP`)
      .bind(normalizedPhone,c.name,c.email.toLowerCase(),c.cep.replace(/\D/g,''),c.street,c.number,c.neighborhood,c.complement,c.reference);
    const insert=env.DB.prepare(`INSERT INTO orders(id,customer_name,customer_phone,customer_phone_normalized,customer_email,
      postal_code,street,address_number,neighborhood,complement,address_reference,items_json,reserved_items_json,
      client_request_id,request_fingerprint,subtotal_cents,delivery_cents,total_cents,payment_method,payment_preference,status,expires_at_ms,account_id)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(id,c.name,c.phone,normalizedPhone,c.email.toLowerCase(),c.cep.replace(/\D/g,''),c.street,c.number,
        c.neighborhood,c.complement,c.reference,JSON.stringify(items),JSON.stringify(reserved),body.clientRequestId,fingerprint,
        subtotal,deliveryCents,total,
        'whatsapp',body.paymentPreference,'aguardando_confirmacao',expiresAt,account?.id??null);
    // One D1 transaction keeps the order, customer and stock reservation in sync.
    // inventory CHECK(quantity >= 0) rejects a concurrent checkout for the last unit.
    await env.DB.batch([customer,insert,...reserve]);
    return reply({orderId:id,status:'aguardando_confirmacao',amount:total/100,totalCents:total,deliveryCents,items});
  }catch(error){
    if(idempotency&&env.DB){
      try{const previous=await existingOrder(env.DB,idempotency.key,idempotency.fingerprint);if(previous)return previous}catch{}
    }
    return reply({error:error instanceof Error&&error.message.startsWith('Revise')?error.message:
      'Não foi possível registrar o pedido. Confira a disponibilidade e tente novamente.'},
      error instanceof Error&&error.message.startsWith('Revise')?400:409);
  }
}
