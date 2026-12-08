'use client';
import {useEffect,useState} from 'react';

export type PaymentResult={orderId:string;status:string;statusDetail?:string;paymentId?:string;pix?:{qrCode?:string;qrCodeBase64?:string;ticketUrl?:string};threeDsInfo?:{externalResourceURL:string;creq:string}|null};
type BrickController={unmount:()=>void};
type BrickForm={formData:Record<string,unknown>};
type MercadoPagoSdk=new (key:string,options?:{locale:string})=>{bricks:()=>{create:(type:string,container:string,settings:unknown)=>Promise<BrickController>}};
declare global{interface Window{MercadoPago?:MercadoPagoSdk}}

function loadSdk(){
  if(window.MercadoPago)return Promise.resolve();
  return new Promise<void>((resolve,reject)=>{
    let script=document.querySelector<HTMLScriptElement>('script[data-acli-mercado-pago]');
    if(!script){script=document.createElement('script');script.src='https://sdk.mercadopago.com/js/v2';script.async=true;script.dataset.acliMercadoPago='true';document.head.appendChild(script)}
    script.addEventListener('load',()=>resolve(),{once:true});
    script.addEventListener('error',()=>reject(new Error('Não foi possível carregar o formulário seguro de pagamento.')),{once:true});
  });
}

export function PaymentBrick({publicKey,amount,orderId,onResult,onError}:{publicKey:string;amount:number;orderId:string;onResult:(result:PaymentResult)=>void;onError:(message:string)=>void}){
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    let cancelled=false;let controller:BrickController|undefined;
    async function render(){
      try{
        await loadSdk();
        if(cancelled)return;
        if(!window.MercadoPago)throw new Error('O formulário de pagamento não foi carregado.');
        const mp=new window.MercadoPago(publicKey,{locale:'pt-BR'});
        controller=await mp.bricks().create('payment','paymentBrick_container',{
          initialization:{amount},
          customization:{paymentMethods:{creditCard:'all',debitCard:'all',bankTransfer:'all'}},
          callbacks:{
            onReady:()=>{if(!cancelled)setReady(true)},
            onError:(error:unknown)=>{if(!cancelled)onError(error instanceof Error?error.message:'Não foi possível abrir o pagamento.')},
            onSubmit:async({formData}:BrickForm)=>{
              const response=await fetch('/api/payments',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({orderId,formData})});
              const result=await response.json() as PaymentResult&{error?:string};
              if(!response.ok){const message=result.error||'O pagamento não foi concluído. Revise os dados e tente novamente.';onError(message);throw new Error(message)}
              onResult(result);
            },
          },
        });
        if(cancelled)controller.unmount();
      }catch(error){if(!cancelled)onError(error instanceof Error?error.message:'Não foi possível abrir o pagamento.')}
    }
    render();
    return()=>{cancelled=true;controller?.unmount()};
  },[publicKey,amount,orderId,onResult,onError]);
  return <div className="payment-brick-shell"><div className="payment-brick-head"><span className="secure-dot"/> Formulário seguro do Mercado Pago</div>{!ready&&<p className="payment-loading">Carregando opções de cartão e Pix...</p>}<div id="paymentBrick_container"/></div>;
}

export function StatusScreenBrick({publicKey,paymentId,threeDsInfo,onError}:{publicKey:string;paymentId:string;threeDsInfo:{externalResourceURL:string;creq:string};onError:(message:string)=>void}){
  const {externalResourceURL,creq}=threeDsInfo;
  useEffect(()=>{
    let cancelled=false;let controller:BrickController|undefined;
    async function render(){
      try{
        await loadSdk();
        if(cancelled)return;
        if(!window.MercadoPago)throw new Error('A confirmação do banco não foi carregada.');
        const mp=new window.MercadoPago(publicKey,{locale:'pt-BR'});
        controller=await mp.bricks().create('statusScreen','statusScreenBrick_container',{
          initialization:{paymentId,additionalInfo:{externalResourceURL,creq}},
          callbacks:{onReady:()=>{},onError:(error:unknown)=>{if(!cancelled)onError(error instanceof Error?error.message:'Não foi possível abrir a confirmação do banco.')}},
        });
        if(cancelled)controller.unmount();
      }catch(error){if(!cancelled)onError(error instanceof Error?error.message:'Não foi possível abrir a confirmação do banco.')}
    }
    render();
    return()=>{cancelled=true;controller?.unmount()};
  },[publicKey,paymentId,externalResourceURL,creq,onError]);
  return <div className="payment-brick-shell"><div className="payment-brick-head"><span className="secure-dot"/> Confirmação de segurança do seu banco</div><div id="statusScreenBrick_container"/></div>;
}
