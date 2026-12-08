import rows from './products.json';
export type Product = {
  id:number;
  name:string;
  price:number;
  category:string;
  detail:string;
  image:string;
  sizes?:string;
  colors?:string;
  stock?:string;
  options?:{sizes:string[];colors:string[]};
};
export const products: Product[] = rows;
export const deliveryCents = 1000;
export const money = (cents: number) => new Intl.NumberFormat('pt-BR', {style:'currency',currency:'BRL'}).format(cents / 100);
export const productById = (id: number) => products.find(item => item.id === id);
const options: Record<number, {sizes: string[]; colors: string[]}> = {
  2:{sizes:['M','G'],colors:['Marrom','Preto','Vinho','Vermelho','Azul']},6:{sizes:['G','GG'],colors:['Verde','Preto']},7:{sizes:['P','M'],colors:['Conforme modelo']},8:{sizes:['G'],colors:['Cinza']},9:{sizes:['P','M'],colors:['Marrom']},10:{sizes:['M','G'],colors:['Marrom','Preto']},11:{sizes:['P','M'],colors:['A confirmar']},16:{sizes:['M','G'],colors:['Roxo','Bege','Vermelho']},19:{sizes:['P','M','G'],colors:['Preto','Cinza','Marrom','Azul']},20:{sizes:['M','G'],colors:['A confirmar']},22:{sizes:['P','M'],colors:['A confirmar']},24:{sizes:['P'],colors:['Preto']},25:{sizes:['P','M'],colors:['Azul']},26:{sizes:['M'],colors:['Azul']},27:{sizes:['M','G'],colors:['Preto','Vinho']},28:{sizes:['G'],colors:['Preto','Marrom café']},29:{sizes:['P/M','G/GG'],colors:['Preto','Marrom','Cinza','Azul marinho','Azul bebê']},30:{sizes:['M'],colors:['Marrom','Vermelho']},
};
export function productOptions(id: number) { return options[id] ?? {sizes:['A confirmar'],colors:['A confirmar']}; }
export function optionsForProduct(product:Product){return product.options ?? productOptions(product.id)}
export function validProductVariant(product:Product,size:string,color:string){
  const selection=optionsForProduct(product);
  if(!selection.sizes.includes(size)||!selection.colors.includes(color))return false;
  const original=productOptions(product.id);
  if(product.id>30||JSON.stringify(selection)!==JSON.stringify(original))return true;
  return validVariant(product.id,size,color);
}
export function validVariant(id: number,size:string,color:string) {
  const o = productOptions(id);
  if (!o.sizes.includes(size) || !o.colors.includes(color)) return false;
  if (id===2 && size==='G' && !['Marrom','Preto'].includes(color)) return false;
  if (id===10 && size==='G' && color!=='Preto') return false;
  if (id===27 && size==='G' && color!=='Preto') return false;
  if (id===29 && size==='G/GG' && !['Preto','Marrom','Cinza'].includes(color)) return false;
  if (id===29 && size==='P/M' && !['Preto','Azul marinho','Azul bebê'].includes(color)) return false;
  return true;
}
