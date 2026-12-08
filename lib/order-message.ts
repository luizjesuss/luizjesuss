import {products, money, deliveryCents} from './catalog';

export type ReceiptItem = {
  id: number;
  size: string;
  color: string;
  quantity: number;
  name?: string;
  unitCents?: number;
};

export type Receipt = {
  id: string;
  items: ReceiptItem[];
  customer: {
    name: string;
    phone: string;
    email?: string;
    cep?: string;
    street: string;
    number: string;
    neighborhood: string;
    complement: string;
    reference?: string;
  };
  payment: string;
  paymentPreference?: PaymentPreference;
  totalCents?: number;
  deliveryCents?: number;
};

export type PaymentPreference = 'combinar' | 'dinheiro' | 'cartao' | 'bemol';
export const paymentLabels: Record<PaymentPreference, string> = {
  combinar: 'Combinar com a vendedora pelo WhatsApp',
  dinheiro: 'Dinheiro na entrega',
  cartao: 'Cartão de crédito por link enviado pela vendedora',
  bemol: 'Crediário Parceiro Bemol, sujeito à aprovação da loja',
};

const sellerPhone = '559284352884';

export function orderMessage(receipt: Receipt) {
  const lines = receipt.items.map(item => {
    const catalogProduct = products.find(product => product.id === item.id);
    const name = item.name || catalogProduct?.name || 'Peça';
    const unitCents = item.unitCents ?? Math.round((catalogProduct?.price || 0) * 100);
    return '• ' + item.quantity + 'x ' + name + ' — ' + item.size + ', ' + item.color + ': ' + money(unitCents * item.quantity);
  });
  const subtotal = receipt.items.reduce((sum, item) => {
    const catalogProduct = products.find(product => product.id === item.id);
    return sum + (item.unitCents ?? Math.round((catalogProduct?.price || 0) * 100)) * item.quantity;
  }, 0);
  const delivery = receipt.deliveryCents ?? deliveryCents;
  const total = receipt.totalCents ?? subtotal + delivery;
  const customer = receipt.customer;
  const payment = receipt.payment === 'whatsapp'
    ? paymentLabels[receipt.paymentPreference || 'combinar'] + '; nenhum pagamento feito no site'
    : receipt.payment === 'dinheiro' ? 'Dinheiro na entrega' : 'Mercado Pago';
  return [
    'Olá! Quero finalizar meu pedido ACLI FIT ' + receipt.id + '.',
    '',
    ...lines,
    '',
    'Peças: ' + money(subtotal),
    'Entrega Manaus: ' + money(delivery),
    'Total: ' + money(total),
    'Pagamento: ' + payment,
    '',
    'Cliente: ' + customer.name,
    'Celular: ' + customer.phone,
    ...(customer.email ? ['E-mail: ' + customer.email] : []),
    'Endereço: ' + customer.street + ', ' + customer.number + ' — ' + customer.neighborhood + ', Manaus - AM' + (customer.cep ? ' — CEP ' + customer.cep : ''),
    ...(customer.complement ? ['Complemento: ' + customer.complement] : []),
    ...(customer.reference ? ['Referência: ' + customer.reference] : []),
  ].join('\n');
}

export const whatsappOrderUrl = (receipt: Receipt) =>
  'https://wa.me/' + sellerPhone + '?text=' + encodeURIComponent(orderMessage(receipt));

export const whatsappOrderIdUrl = (orderId: string) =>
  'https://wa.me/' + sellerPhone + '?text=' + encodeURIComponent('Olá! Quero acompanhar meu pedido ACLI FIT ' + orderId + '.');
