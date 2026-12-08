import {env} from 'cloudflare:workers';
import {productById,validVariant} from '../../../lib/catalog';
export const runtime='edge';
export async function POST(request:Request){
  if(!env.DB)return Response.json({error:'Lista de espera indisponível.'},{status:503});
  const body=await request.json() as {id?:number;size?:string;color?:string;phone?:string};
  if(!body.id||!productById(body.id)||!validVariant(body.id,body.size||'',body.color||'')||!/^\+?[0-9 ()-]{10,20}$/.test(body.phone||''))return Response.json({error:'Informe um celular válido.'},{status:400});
  await env.DB.prepare('INSERT INTO waitlist(id,product_id,size,color,customer_phone) VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),body.id,body.size,body.color,body.phone!.trim()).run();
  return Response.json({saved:true});
}
