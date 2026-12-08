export type StatusTone = 'wait' | 'progress' | 'done' | 'stopped';

/** Short customer-facing label for an order status. */
export function orderStatus(status: string): {label: string; tone: StatusTone} {
  switch (status) {
    case 'aguardando_confirmacao': case 'aguardando_vendedora': case 'novo': case 'aguardando_dinheiro':
      return {label: 'Aguardando confirmação', tone: 'wait'};
    case 'aguardando_pagamento': case 'pagamento_pendente':
      return {label: 'Aguardando pagamento', tone: 'wait'};
    case 'confirmado': case 'pago':
      return {label: 'Confirmado', tone: 'progress'};
    case 'em_separacao': case 'separando': case 'em_preparacao':
      return {label: 'Em separação', tone: 'progress'};
    case 'enviado': case 'em_entrega':
      return {label: 'A caminho', tone: 'progress'};
    case 'concluido': case 'entregue':
      return {label: 'Entregue', tone: 'done'};
    case 'cancelado':
      return {label: 'Cancelado', tone: 'stopped'};
    case 'expirado':
      return {label: 'Expirado', tone: 'stopped'};
    case 'pagamento_recusado':
      return {label: 'Pagamento não aprovado', tone: 'stopped'};
    default:
      return {label: 'Em andamento', tone: 'progress'};
  }
}
