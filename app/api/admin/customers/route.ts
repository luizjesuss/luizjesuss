import {env} from 'cloudflare:workers';
import {authorized} from '../../../../lib/server/admin-auth';
import {normalizeCustomerPhone} from '../../../../lib/server/customer-phone';
export const runtime='edge';
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
async function save(request:Request){
  if(!authorized(request))return reply({error:'Acesso não autorizado.'},401);
  if(!env.DB)return reply({error:'Banco indisponível.'},503);
  let raw:Record<string,unknown>;try{raw=await request.json() as Record<string,unknown>}catch{return reply({error:'Solicitação inválida.'},400)}
  const field=(key:string,max:number)=>typeof raw[key]==='string'&&(raw[key] as string).trim().length<=max?(raw[key] as string).trim():'';
  const phone=normalizeCustomerPhone(field('phone',20));
  const name=field('name',100),email=field('email',200).toLowerCase();
  const cep=field('cep',9).replace(/\D/g,'');
  const street=field('street',160),number=field('number',20),neighborhood=field('neighborhood',100);
  const complement=field('complement',160),reference=field('reference',160),notes=field('notes',1000);
  if(phone.length<10||phone.length>11||name.length<2||(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))||
    (cep&&cep.length!==8))return reply({error:'Revise nome, celular, e-mail e CEP.'},400);
  await env.DB.prepare(`INSERT INTO customers(phone,name,email,postal_code,street,address_number,neighborhood,
    complement,address_reference,notes) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(phone) DO UPDATE SET
    name=excluded.name,email=excluded.email,postal_code=excluded.postal_code,street=excluded.street,
    address_number=excluded.address_number,neighborhood=excluded.neighborhood,complement=excluded.complement,
    address_reference=excluded.address_reference,notes=excluded.notes,updated_at=CURRENT_TIMESTAMP`)
    .bind(phone,name,email,cep,street,number,neighborhood,complement,reference,notes).run();
  return reply({saved:true,phone});
}
export const POST=save;
export const PATCH=save;
