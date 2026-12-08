'use client';

import {useState, type FormEvent} from 'react';
import type {Customer} from './admin-model';

type Props = {customer: Customer | null; secret: string; onSaved: (phone: string) => Promise<void>};

export default function CustomerEditor({customer, secret, onSaved}: Props) {
  const [phone, setPhone] = useState(customer?.phone || '');
  const [name, setName] = useState(customer?.name || '');
  const [email, setEmail] = useState(customer?.email || '');
  const [cep, setCep] = useState(customer?.postal_code || '');
  const [street, setStreet] = useState(customer?.street || '');
  const [number, setNumber] = useState(customer?.address_number || '');
  const [neighborhood, setNeighborhood] = useState(customer?.neighborhood || '');
  const [complement, setComplement] = useState(customer?.complement || '');
  const [reference, setReference] = useState(customer?.address_reference || '');
  const [notes, setNotes] = useState(customer?.notes || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/admin/customers', {
        method: customer ? 'PATCH' : 'POST',
        headers: {authorization: `Bearer ${secret}`, 'content-type': 'application/json'},
        body: JSON.stringify({phone, name, email, cep, street, number, neighborhood, complement, reference, notes}),
      });
      const result = await response.json() as {error?: string; phone?: string};
      if (!response.ok) throw new Error(result.error || 'Não foi possível salvar o cadastro.');
      await onSaved(result.phone || phone.replace(/\D/g, ''));
      setNotice(customer ? 'Cadastro atualizado.' : 'Cliente cadastrado.');
    } catch (cause) {setError(cause instanceof Error ? cause.message : 'Não foi possível salvar o cadastro.')}
    finally {setBusy(false)}
  }

  return <form className="admin-customer-form" onSubmit={event => void submit(event)}>
    <div className="admin-form-heading"><div><span className="eyebrow">{customer ? 'Ficha de cliente' : 'Novo cadastro'}</span><h3>{customer ? customer.name : 'Cadastrar cliente'}</h3></div></div>
    <div className="admin-two-fields"><label>Nome completo<input required maxLength={100} value={name} onChange={event => setName(event.target.value)}/></label><label>WhatsApp<input required inputMode="tel" disabled={!!customer} value={phone} onChange={event => setPhone(event.target.value)} placeholder="(92) 99999-9999"/></label></div>
    <label>E-mail<input type="email" maxLength={200} value={email} onChange={event => setEmail(event.target.value)} placeholder="cliente@exemplo.com"/></label>
    <h4>Endereço de entrega</h4>
    <div className="admin-two-fields"><label>CEP<input inputMode="numeric" value={cep} onChange={event => setCep(event.target.value)} placeholder="69000-000"/></label><label>Bairro<input value={neighborhood} onChange={event => setNeighborhood(event.target.value)}/></label></div>
    <label>Rua ou avenida<input value={street} onChange={event => setStreet(event.target.value)}/></label>
    <div className="admin-two-fields"><label>Número<input value={number} onChange={event => setNumber(event.target.value)}/></label><label>Complemento<input value={complement} onChange={event => setComplement(event.target.value)}/></label></div>
    <label>Referência<input value={reference} onChange={event => setReference(event.target.value)}/></label>
    <label>Anotações internas<textarea rows={4} maxLength={1000} value={notes} onChange={event => setNotes(event.target.value)} placeholder="Preferências e observações para o atendimento"/><small>Visíveis apenas neste painel.</small></label>
    <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Salvando…' : 'Salvar cadastro'} <span>→</span></button>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="admin-notice" role="status">{notice}</p>}
  </form>;
}
