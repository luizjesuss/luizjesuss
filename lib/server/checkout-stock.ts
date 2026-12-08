type CheckoutLine={id:number;size:string;color:string;quantity:number};

export function aggregateLineItems<T extends CheckoutLine>(lines:T[]):T[]{
  const grouped=new Map<string,T>();
  for(const line of lines){
    const key=JSON.stringify([line.id,line.size,line.color]);
    const previous=grouped.get(key);
    if(previous){
      const quantity=previous.quantity+line.quantity;
      if(quantity>10)throw Error('Revise tamanho, cor e quantidade das peças.');
      previous.quantity=quantity;
    }else grouped.set(key,{...line});
  }
  return [...grouped.values()];
}
