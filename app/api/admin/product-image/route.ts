import {env} from 'cloudflare:workers';
import {authorized} from '../../../../lib/server/admin-auth';
export const runtime='edge';
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
export async function POST(request:Request){
  if(!authorized(request))return reply({error:'Acesso não autorizado.'},401);
  if(!env.BUCKET)return reply({error:'Armazenamento de fotos indisponível.'},503);
  const type=request.headers.get('content-type')||'';
  if(!type.startsWith('multipart/form-data'))return reply({error:'Envie uma foto pelo formulário.'},400);
  const length=Number(request.headers.get('content-length')||'0');
  if(length>8_500_000)return reply({error:'A foto deve ter no máximo 8 MB.'},413);
  let form:FormData;try{form=await request.formData()}catch{return reply({error:'Foto inválida.'},400)}
  const file=form.get('file');
  if(!(file instanceof File)||file.size<1||file.size>8_000_000)return reply({error:'A foto deve ter no máximo 8 MB.'},400);
  const bytes=new Uint8Array(await file.arrayBuffer());
  const png=bytes.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
  const jpg=bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
  const webp=bytes.length>=12&&String.fromCharCode(...bytes.subarray(0,4))==='RIFF'&&
    String.fromCharCode(...bytes.subarray(8,12))==='WEBP';
  const valid=(file.type==='image/png'&&png)||(file.type==='image/jpeg'&&jpg)||(file.type==='image/webp'&&webp);
  if(!valid)return reply({error:'Use uma imagem PNG, JPEG ou WebP válida.'},400);
  const ext=png?'png':jpg?'jpg':'webp';
  const key=`${crypto.randomUUID()}.${ext}`;
  await env.BUCKET.put(`products/${key}`,bytes,{httpMetadata:{contentType:file.type}});
  return reply({url:`/api/product-images/${key}`},201);
}
