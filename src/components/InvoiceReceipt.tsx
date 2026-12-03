import { useMemo, useRef, useState, type CSSProperties } from 'react'
import { Download, Printer, Share2, X } from 'lucide-react'

type Payment = { id: string; date: string; amount: number; method: string }
type InvoiceLine = {
  id: string
  productId?: string
  productName: string
  quantity: number
  unitPrice: number
  total: number
  ccTotal: number
  saleId?: string
}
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
  lines?: InvoiceLine[]
  saleIds?: string[]
}
type Seller = { name: string; phone: string; address: string; email: string }
type Props = { invoice: Invoice; seller: Seller; onClose: () => void }

const money = (value: number) => `${new Intl.NumberFormat('fr-FR').format(Number(value) || 0)} FCFA`
const dateLabel = (value: string) => {
  if (!value) return '—'
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('fr-FR').format(date)
}

export default function InvoiceReceipt({ invoice, seller, onClose }: Props) {
  const receiptRef = useRef<HTMLDivElement>(null)
  const [notice, setNotice] = useState('')
  const lines = useMemo<InvoiceLine[]>(() => Array.isArray(invoice.lines) && invoice.lines.length
    ? invoice.lines
    : [{ id: `${invoice.id}-legacy`, productName: invoice.productName, quantity: invoice.quantity, unitPrice: invoice.unitPrice, total: invoice.total, ccTotal: invoice.ccTotal }], [invoice])
  const payments = Array.isArray(invoice.payments) ? invoice.payments : []
  const paid = payments.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0)
  const due = Math.max(0, invoice.total - paid)
  const status = due === 0 ? 'Payée' : paid > 0 ? 'Partiellement payée' : 'Impayée'
  const whatsappText = [
    `*${seller.name || 'SAMA FBO'}*`, `FACTURE ${invoice.number}`, `Date : ${dateLabel(invoice.date)}`, `Client : ${invoice.client}`, '',
    ...lines.map((line) => `${line.productName} — ${line.quantity} × ${money(line.unitPrice)} = ${money(line.total)} · ${Number(line.ccTotal || 0).toFixed(3)} CC`),
    '', `TOTAL : ${money(invoice.total)}`, `CC générés : ${Number(invoice.ccTotal || lines.reduce((sum, line) => sum + (Number(line.ccTotal) || 0), 0)).toFixed(3)} CC`, `Déjà réglé : ${money(paid)}`, `Reste à payer : ${money(due)}`, `Statut : ${status}`,
    seller.phone ? `Contact : ${seller.phone}` : '',
  ].filter(Boolean).join('\n')

  function shareWhatsApp() {
    window.open(`https://wa.me/?text=${encodeURIComponent(whatsappText)}`, '_blank', 'noopener,noreferrer')
  }

  function downloadPng() {
    const width = 1000
    const rowHeight = 58
    const height = 440 + lines.length * rowHeight + payments.length * 42
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) return
    context.fillStyle = '#07100d'
    context.fillRect(0, 0, width, height)
    context.fillStyle = '#10231b'
    context.fillRect(35, 35, width - 70, height - 70)
    context.fillStyle = '#f3d58a'
    context.font = 'bold 36px Arial'
    context.fillText(seller.name || 'SAMA FBO', 75, 105)
    context.font = 'bold 28px Arial'
    context.fillText(`FACTURE ${invoice.number}`, 75, 160)
    context.fillStyle = '#e8eee9'
    context.font = '22px Arial'
    context.fillText(`Date : ${dateLabel(invoice.date)}     Client : ${invoice.client}`, 75, 205)
    context.fillStyle = '#f3d58a'
    context.font = 'bold 20px Arial'
    context.fillText('PRODUIT', 75, 270)
    context.fillText('QTÉ', 570, 270)
    context.fillText('PRIX UNIT.', 665, 270)
    context.fillText('TOTAL', 815, 270)
    context.fillText('CC', 930, 270)
    let y = 315
    context.font = '19px Arial'
    lines.forEach((line) => {
      context.fillStyle = '#e8eee9'
      context.fillText(line.productName.slice(0, 36), 75, y)
      context.fillText(String(line.quantity), 570, y)
      context.fillText(money(line.unitPrice), 665, y)
      context.fillText(money(line.total), 815, y)
      context.fillText(Number(line.ccTotal || 0).toFixed(3), 930, y)
      y += rowHeight
    })
    y += 15
    context.fillStyle = '#f3d58a'
    context.font = 'bold 25px Arial'
    context.fillText(`TOTAL : ${money(invoice.total)}   ·   CC : ${Number(invoice.ccTotal || lines.reduce((sum, line) => sum + (Number(line.ccTotal) || 0), 0)).toFixed(3)}`, 75, y)
    y += 45
    context.fillStyle = '#e8eee9'
    context.font = '21px Arial'
    context.fillText(`Déjà réglé : ${money(paid)}     Reste : ${money(due)}     ${status}`, 75, y)
    y += 45
    payments.forEach((payment) => {
      context.fillText(`${dateLabel(payment.date)} · ${payment.method} · ${money(payment.amount)}`, 75, y)
      y += 35
    })
    const link = document.createElement('a')
    link.download = `${invoice.number}.png`
    link.href = canvas.toDataURL('image/png')
    link.click()
    setNotice('Image de la facture téléchargée.')
  }

  const buttonStyle: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 8, border: '1px solid rgba(214,173,85,.35)', borderRadius: 12, padding: '11px 14px', color: '#f5e7bd', background: '#14231c', cursor: 'pointer', fontWeight: 600 }

  return (
    <div role="dialog" aria-modal="true" aria-label={`Facture ${invoice.number}`} style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,.82)', backdropFilter: 'blur(12px)', display: 'grid', placeItems: 'center', padding: 16 }}>
      <div style={{ width: 'min(760px, 100%)', maxHeight: '92vh', overflow: 'auto', border: '1px solid rgba(214,173,85,.35)', borderRadius: 22, background: '#07100d', color: '#edf3ee', boxShadow: '0 24px 90px rgba(0,0,0,.55)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '18px 22px', borderBottom: '1px solid rgba(255,255,255,.1)' }}>
          <div><div style={{ color: '#d6ad55', fontSize: 12, letterSpacing: 2 }}>REÇU DE FACTURATION</div><strong style={{ fontSize: 20 }}>{invoice.number}</strong></div>
          <button type="button" onClick={onClose} aria-label="Fermer" style={{ ...buttonStyle, padding: 10 }}><X size={18} /></button>
        </div>
        <div ref={receiptRef} style={{ padding: 26 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 18, flexWrap: 'wrap', marginBottom: 26 }}>
            <div><div style={{ color: '#d6ad55', fontSize: 24, fontWeight: 800 }}>{seller.name || 'SAMA FBO'}</div>{seller.address && <div>{seller.address}</div>}{seller.phone && <div>{seller.phone}</div>}{seller.email && <div>{seller.email}</div>}</div>
            <div style={{ textAlign: 'right' }}><div style={{ fontSize: 28, fontWeight: 800, letterSpacing: 2 }}>FACTURE</div><div>{dateLabel(invoice.date)}</div><div>Client : {invoice.client}</div></div>
          </div>
          <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 480 }}>
            <thead><tr style={{ color: '#d6ad55', textAlign: 'left' }}>{['Désignation', 'Qté', 'Prix unitaire', 'Total', 'CC'].map((label) => <th key={label} style={{ padding: '12px 8px', borderBottom: '1px solid rgba(214,173,85,.45)' }}>{label}</th>)}</tr></thead>
            <tbody>{lines.map((line) => <tr key={line.id}><td style={{ padding: '13px 8px', borderBottom: '1px solid rgba(255,255,255,.08)' }}>{line.productName}</td><td>{line.quantity}</td><td>{money(line.unitPrice)}</td><td>{money(line.total)}</td><td>{Number(line.ccTotal || 0).toFixed(3)}</td></tr>)}</tbody>
          </table></div>
          <div style={{ margin: '22px 0 0 auto', maxWidth: 340, display: 'grid', gap: 9 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Total facture</span><strong>{money(invoice.total)}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>CC générés</span><strong>{Number(invoice.ccTotal || lines.reduce((sum, line) => sum + (Number(line.ccTotal) || 0), 0)).toFixed(3)} CC</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Total réglé</span><strong>{money(paid)}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#f3d58a', fontSize: 19 }}><strong>Reste à payer</strong><strong>{money(due)}</strong></div>
            <div style={{ color: due === 0 ? '#65d6a2' : '#f3d58a', fontWeight: 700 }}>{status}</div>
          </div>
          <div style={{ marginTop: 25 }}><strong style={{ color: '#d6ad55' }}>Historique des paiements</strong>{payments.length ? payments.map((payment) => <div key={payment.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '8px 0', borderBottom: '1px solid rgba(255,255,255,.07)' }}><span>{dateLabel(payment.date)} · {payment.method}</span><strong>{money(payment.amount)}</strong></div>) : <p style={{ color: '#a9b7ae' }}>Aucun paiement enregistré.</p>}</div>
          <p style={{ marginTop: 30, color: '#a9b7ae', textAlign: 'center' }}>Merci pour votre confiance.</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, padding: '16px 22px', borderTop: '1px solid rgba(255,255,255,.1)' }}>
          <button type="button" style={buttonStyle} onClick={() => window.print()}><Printer size={17} /> Imprimer / PDF</button>
          <button type="button" style={buttonStyle} onClick={shareWhatsApp}><Share2 size={17} /> WhatsApp</button>
          <button type="button" style={buttonStyle} onClick={downloadPng}><Download size={17} /> Télécharger PNG</button>
          <span style={{ alignSelf: 'center', color: '#a9b7ae', fontSize: 12 }}>{notice}</span>
        </div>
      </div>
      <style>{`@media print { body * { visibility: hidden !important; } [role="dialog"], [role="dialog"] * { visibility: visible !important; } [role="dialog"] { position: absolute !important; inset: 0 !important; background: white !important; padding: 0 !important; } [role="dialog"] > div { max-height: none !important; overflow: visible !important; width: 100% !important; box-shadow: none !important; border: 0 !important; background: white !important; color: #111 !important; } [role="dialog"] button { display: none !important; } }`}</style>
    </div>
  )
}
