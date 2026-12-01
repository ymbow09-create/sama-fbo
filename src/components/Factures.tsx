import { useMemo, useState, type FormEvent } from 'react'
import { Search, Printer, X, CheckCircle2, ReceiptText } from 'lucide-react'
import { scheduleCloudSave } from '../lib/cloudSync'
import InvoiceReceipt from './InvoiceReceipt'
import './Factures.css'

type Payment = { id: string; date: string; amount: number; method: string }
type Invoice = {
  id: string
  number: string
  date: string
  client: string
  productName: string
  quantity: number
  unitPrice: number
  total: number
  ccTotal: number
  saleId: string
  payments: Payment[]
}
type Seller = { name: string; phone: string; address: string; email: string }

const INVOICES_KEY = 'sama-fbo-invoices'
const SELLER_KEY = 'sama-fbo-invoice-seller'

function readInvoices(): Invoice[] {
  try {
    const value = JSON.parse(localStorage.getItem(INVOICES_KEY) || '[]')
    return Array.isArray(value)
      ? value.map((invoice) => ({ ...invoice, payments: Array.isArray(invoice.payments) ? invoice.payments : [] }))
      : []
  } catch {
    return []
  }
}

function readSeller(): Seller {
  try {
    const value = JSON.parse(localStorage.getItem(SELLER_KEY) || '{}')
    return {
      name: value.name || 'SAMA FBO',
      phone: value.phone || '',
      address: value.address || '',
      email: value.email || '',
    }
  } catch {
    return { name: 'SAMA FBO', phone: '', address: '', email: '' }
  }
}

function money(value: number) {
  return `${new Intl.NumberFormat('fr-FR').format(value || 0)} FCFA`
}

function today() {
  const date = new Date()
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10)
}

function makeId() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function paidAmount(invoice: Invoice) {
  return invoice.payments.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0)
}

function dueAmount(invoice: Invoice) {
  return Math.max(0, invoice.total - paidAmount(invoice))
}

function status(invoice: Invoice) {
  const paid = paidAmount(invoice)
  return paid >= invoice.total ? 'Payée' : paid > 0 ? 'Partiellement payée' : 'Impayée'
}

function formatDate(value: string) {
  if (!value) return '—'
  const parts = value.split('-')
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : value
}

function Factures() {
  const [invoices, setInvoices] = useState<Invoice[]>(readInvoices)
  const [seller] = useState<Seller>(readSeller)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'Toutes' | 'Payée' | 'Impayée' | 'Partiellement payée'>('Toutes')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [receiptOpen, setReceiptOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('Espèces')
  const [message, setMessage] = useState('')
  const selected = invoices.find((invoice) => invoice.id === selectedId) || null

  const filtered = useMemo(() => invoices
    .filter((invoice) => {
      const matchesSearch = `${invoice.number} ${invoice.client} ${invoice.productName}`
        .toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr').trim())
      return matchesSearch && (filter === 'Toutes' || status(invoice) === filter)
    })
    .sort((a, b) => b.date.localeCompare(a.date)), [invoices, search, filter])

  function updateInvoices(next: Invoice[]) {
    setInvoices(next)
    localStorage.setItem(INVOICES_KEY, JSON.stringify(next))
    scheduleCloudSave(INVOICES_KEY, next)
  }

  function addPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected) return
    const value = Number(amount)
    const due = dueAmount(selected)
    if (!Number.isFinite(value) || value <= 0 || value > due) {
      setMessage(`Montant invalide. Le reste à payer est de ${money(due)}.`)
      return
    }
    const payment: Payment = { id: makeId(), date: today(), amount: value, method }
    updateInvoices(invoices.map((invoice) => invoice.id === selected.id
      ? { ...invoice, payments: [...invoice.payments, payment] }
      : invoice))
    setAmount('')
    setMessage(`Règlement de ${money(value)} enregistré.`)
  }

  function printSelected() {
    if (selected) window.print()
  }

  return (
    <section className="invoices-page">
      <header className="invoices-heading">
        <div>
          <span className="eyebrow">GESTION COMMERCIALE</span>
          <h1>Factures</h1>
          <p>Consulte tes factures, suis les règlements et retrouve les montants encore dus.</p>
        </div>
        <div className="invoices-heading-icon"><ReceiptText size={28} /></div>
      </header>

      {message && <div className="invoices-message" role="status">{message}<button type="button" onClick={() => setMessage('')} aria-label="Fermer"><X size={17} /></button></div>}

      <div className="invoices-summary">
        <article><span>Total des factures</span><strong>{invoices.length}</strong></article>
        <article><span>Montant facturé</span><strong>{money(invoices.reduce((sum, invoice) => sum + invoice.total, 0))}</strong></article>
        <article><span>Montant encaissé</span><strong>{money(invoices.reduce((sum, invoice) => sum + paidAmount(invoice), 0))}</strong></article>
        <article><span>Reste à encaisser</span><strong>{money(invoices.reduce((sum, invoice) => sum + dueAmount(invoice), 0))}</strong></article>
      </div>

      <section className="invoices-panel">
        <div className="invoices-toolbar">
          <div><span className="eyebrow">REGISTRE</span><h2>Toutes les factures</h2><p>{filtered.length} résultat(s)</p></div>
          <div className="invoice-search"><Search size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher un numéro, un client..." aria-label="Rechercher une facture" /></div>
        </div>
        <div className="invoice-filters" aria-label="Filtrer les factures">
          {(['Toutes', 'Payée', 'Partiellement payée', 'Impayée'] as const).map((value) => <button type="button" key={value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>{value}</button>)}
        </div>
        {filtered.length === 0 ? (
          <div className="invoices-empty"><ReceiptText size={30} /><strong>{invoices.length ? 'Aucun résultat' : 'Aucune facture enregistrée'}</strong><p>{invoices.length ? 'Modifie ta recherche ou ton filtre.' : 'Les factures créées depuis Comptabilité & CC apparaîtront automatiquement ici.'}</p></div>
        ) : (
          <div className="invoices-table-wrap"><table className="invoices-table"><thead><tr><th>Numéro</th><th>Date</th><th>Client</th><th>Total</th><th>Reste dû</th><th>Statut</th><th></th></tr></thead><tbody>
            {filtered.map((invoice) => <tr key={invoice.id}><td className="invoice-number-cell">{invoice.number}</td><td>{formatDate(invoice.date)}</td><td>{invoice.client}</td><td>{money(invoice.total)}</td><td>{money(dueAmount(invoice))}</td><td><span className={`invoice-pill ${status(invoice) === 'Payée' ? 'is-paid' : status(invoice) === 'Impayée' ? 'is-unpaid' : 'is-partial'}`}>{status(invoice)}</span></td><td><button className="invoice-detail-button" type="button" onClick={() => { setSelectedId(invoice.id); setAmount(''); setMessage('') }}>Voir la facture</button></td></tr>)}
          </tbody></table></div>
        )}
      </section>

      {selected && <section className="invoices-panel invoice-selected-panel">
        <div className="invoices-toolbar"><div><span className="eyebrow">APERÇU DU DOCUMENT</span><h2>{selected.number}</h2><p>{selected.client} · {formatDate(selected.date)}</p></div><div className="invoice-detail-actions"><button type="button" onClick={() => setReceiptOpen(true)}>Voir le reçu animé</button><button type="button" onClick={printSelected}><Printer size={17} /> Imprimer / PDF</button><button type="button" className="invoice-close" onClick={() => setSelectedId(null)} aria-label="Fermer les détails"><X size={18} /></button></div></div>
        <div className="invoice-paper-wrap">
          <article className="invoice-paper">
            <header className="invoice-paper-header">
              <div className="invoice-brand"><div className="invoice-brand-mark">S</div><div><h2>{seller.name || 'SAMA FBO'}</h2><p>ÉTUDES · RIGUEUR · CROISSANCE</p></div></div>
              <div className="invoice-paper-title"><span>DOCUMENT COMMERCIAL</span><h1>FACTURE</h1><strong>{selected.number}</strong><p>Date : {formatDate(selected.date)}</p></div>
            </header>
            <div className="invoice-paper-parties">
              <section><span>ÉMETTEUR</span><h3>{seller.name || 'SAMA FBO'}</h3>{seller.address && <p>{seller.address}</p>}{seller.phone && <p>Tél. : {seller.phone}</p>}{seller.email && <p>{seller.email}</p>}</section>
              <section><span>FACTURÉ À</span><h3>{selected.client || 'Client'}</h3></section>
            </div>
            <div className="invoice-paper-table-wrap"><table className="invoice-paper-table"><thead><tr><th>Désignation</th><th>Quantité</th><th>Prix unitaire</th><th>Montant</th></tr></thead><tbody><tr><td>{selected.productName}</td><td>{selected.quantity}</td><td>{money(selected.unitPrice)}</td><td>{money(selected.total)}</td></tr></tbody></table></div>
            <div className="invoice-paper-bottom">
              <div className="invoice-paper-thanks"><strong>Merci pour votre confiance.</strong><p>Nous vous remercions de votre achat.</p></div>
              <div className="invoice-paper-totals"><div><span>Total facturé</span><strong>{money(selected.total)}</strong></div><div><span>Déjà réglé</span><strong>{money(paidAmount(selected))}</strong></div><div className="invoice-paper-due"><span>Reste à payer</span><strong>{money(dueAmount(selected))}</strong></div><div className="invoice-paper-status">Statut : {status(selected)}</div></div>
            </div>
            <div className="invoice-paper-payments"><h3>Historique des règlements</h3>{selected.payments.length === 0 ? <p>Aucun règlement enregistré.</p> : selected.payments.map((payment) => <div key={payment.id}><span>{formatDate(payment.date)} · {payment.method}</span><strong>{money(payment.amount)}</strong></div>)}</div>
            <footer className="invoice-paper-footer"><div><span>Signature et cachet</span><div className="invoice-signature-space" /></div><p>SAMA FBO · Études · Rigueur · Croissance</p></footer>
          </article>
        </div>
        <div className="invoice-payment-stats"><article><span>Total facturé</span><strong>{money(selected.total)}</strong></article><article><span>Déjà réglé</span><strong>{money(paidAmount(selected))}</strong></article><article><span>Reste à payer</span><strong>{money(dueAmount(selected))}</strong></article></div>
        <div className="invoice-payments"><h3>Historique des règlements</h3>{selected.payments.length === 0 ? <p className="invoice-muted">Aucun règlement enregistré pour cette facture.</p> : selected.payments.map((payment) => <div className="invoice-payment-row" key={payment.id}><div><strong>{money(payment.amount)}</strong><span>{formatDate(payment.date)} · {payment.method}</span></div><CheckCircle2 size={18} /></div>)}</div>
        {dueAmount(selected) > 0 && <form className="invoice-payment-form" onSubmit={addPayment}><h3>Enregistrer un règlement</h3><label htmlFor="invoice-payment-amount">Montant reçu (FCFA)</label><input id="invoice-payment-amount" type="number" min="1" max={dueAmount(selected)} step="1" value={amount} onChange={(event) => setAmount(event.target.value)} required /><label htmlFor="invoice-payment-method">Mode de paiement</label><select id="invoice-payment-method" value={method} onChange={(event) => setMethod(event.target.value)}><option>Espèces</option><option>Wave</option><option>Orange Money</option><option>Virement bancaire</option><option>Autre</option></select><button type="submit">Enregistrer le règlement</button></form>}
      </section>}
      {receiptOpen && selected && <InvoiceReceipt invoice={selected} seller={seller} onClose={() => setReceiptOpen(false)} />}
    </section>
  )
}

export default Factures
