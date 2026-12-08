import {env} from 'cloudflare:workers';
import {authorized} from '../../../../../lib/server/admin-auth';
import {getProduct,validateProductInput} from '../../../../../lib/server/products';
export const runtime='edge';
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
export async function PATCH(request:Request,context:{params:Promise<{id:string}>}){
  if(!authorized(request))return reply({error:'Acesso não autorizado.'},401);
  if(!env.DB)return reply({error:'Banco indisponível.'},503);
  const {id:rawId}=await context.params;
  const id=Number(rawId);
  if(!Number.isInteger(id)||id<1||!await getProduct(env.DB,id))return reply({error:'Peça não encontrada.'},404);
  let raw:unknown;try{raw=await request.json()}catch{return reply({error:'Solicitação inválida.'},400)}
  const product=validateProductInput(raw);
  if(!product)return reply({error:'Revise nome, preço, categoria, imagem, tamanhos e cores.'},400);
  await env.DB.prepare(`INSERT INTO product_records(id,name,price_cents,category,detail,image,options_json,active)
    VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,price_cents=excluded.price_cents,
    category=excluded.category,detail=excluded.detail,image=excluded.image,options_json=excluded.options_json,
    active=excluded.active,updated_at=CURRENT_TIMESTAMP`)
    .bind(id,product.name,product.priceCents,product.category,product.detail,
      product.image,JSON.stringify(product.options),product.active).run();
  return reply({product:await getProduct(env.DB,id)});
}
