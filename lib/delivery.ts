/** CEP range assigned to Manaus, AM, for the store's fixed local delivery fee. */
export function isManausPostalCode(value:string){
  const digits=value.replace(/\D/g,'');
  return /^690\d{5}$/.test(digits)&&Number(digits)>=69000001;
}
