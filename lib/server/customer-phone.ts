/** Store Brazilian customers by DDD + number, regardless of optional +55 input. */
export function normalizeCustomerPhone(value:string){
  const digits=value.replace(/\D/g,'');
  return (digits.length===12||digits.length===13)&&digits.startsWith('55')
    ? digits.slice(2)
    : digits;
}
