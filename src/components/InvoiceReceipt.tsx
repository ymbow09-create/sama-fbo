import { useState } from 'react'
import { Printer, Share2, Download, X } from 'lucide-react'
import SamaLogo from './SamaLogo'
import './InvoiceReceipt.css'

type Payment = { id: string; date: string; amount: number; method: string }
type Invoice = {
  id: string; number: string; date: string; client: string; productName: string
  quantity: number; unitPrice: number; total: number; ccTotal: number
  saleId: string; payments: Payment[]
}
type Seller = { name: string; phone: string; address: string; email: string }

type Props = { invoice: Invoice; seller: Seller; onClose: () => void }

const money = (value: number) => `${new Intl.NumberFormat('fr-FR').format(value || 0)} FCFA`
const date = (value: string) => {
  const parts = (value || '').split('-')
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : value
}

export default function InvoiceReceipt({ invoice, seller, onClose }: Props) {
  const [ready, setReady] = useState(false)
  const paid = invoice.payments.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0)
  const due = Math.max(0, invoice.total - paid)
  const status = due === 0 ? 'Payée' : paid > 0 ? 'Partiellement payée' : 'Impayée'
  const recap = [
    `SAMA FBO — FACTURE ${invoice.number}`,
    `Date : ${date(invoice.date)}`,
    `Client : ${invoice.client}`,
    `Article : ${invoice.productName}`,
    `Quantité : ${invoice.quantity}`,
    `Prix unitaire : ${money(invoice.unitPrice)}`,
    `Total : ${money(invoice.total)}`,
    `CC générés : ${Number(invoice.ccTotal || 0).toFixed(3)} CC`,
    `Déjà réglé : ${money(paid)}`,
    `Reste à payer : ${money(due)}`,
    `Statut : ${status}`,
    'Études · Rigueur · Croissance',
  ].join('\n')

  function shareWhatsApp() {
    const url = `https://wa.me/?text=${encodeURIComponent(recap)}`
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  function downloadPng() {
    const canvas = document.createElement('canvas')
    canvas.width = 1200
    canvas.height = 1500
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#07563e'
    ctx.fillRect(0, 0, canvas.width, 14)
    ctx.fillStyle = '#12382b'
    ctx.font = 'bold 48px Arial'
    ctx.fillText(seller.name || 'SAMA FBO', 80, 115)
    ctx.fillStyle = '#8a7650'
    ctx.font = 'bold 20px Arial'
    ctx.fillText('ÉTUDES · RIGUEUR · CROISSANCE', 80, 155)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#07563e'
    ctx.font = 'bold 54px Arial'
    ctx.fillText('FACTURE', 1120, 105)
    ctx.font = 'bold 25px Arial'
    ctx.fillText(invoice.number, 1120, 150)
    ctx.textAlign = 'left'
    ctx.fillStyle = '#68766e'
    ctx.font = '24px Arial'
    ctx.fillText(`Date : ${date(invoice.date)}`, 80, 245)
    ctx.fillText(`Facturé à : ${invoice.client}`, 80, 300)
    ctx.fillStyle = '#083f30'
    ctx.fillRect(80, 375, 1040, 58)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 20px Arial'
    ctx.fillText('DÉSIGNATION', 105, 412)
    ctx.textAlign = 'right'
    ctx.fillText('QTÉ', 790, 412)
    ctx.fillText('PRIX UNIT.', 950, 412)
    ctx.fillText('TOTAL', 1090, 412)
    ctx.textAlign = 'left'
    ctx.fillStyle = '#263a31'
    ctx.font = '24px Arial'
    ctx.fillText(invoice.productName, 105, 485)
    ctx.textAlign = 'right'
    ctx.fillText(String(invoice.quantity), 790, 485)
    ctx.fillText(money(invoice.unitPrice), 950, 485)
    ctx.fillText(money(invoice.total), 1090, 485)
    ctx.textAlign = 'left'
    ctx.fillStyle = '#65736c'
    ctx.font = '24px Arial'
    ctx.fillText(`CC générés : ${Number(invoice.ccTotal || 0).toFixed(3)} CC`, 80, 625)
    const lines = [
      ['Total facturé', money(invoice.total)],
      ['Déjà réglé', money(paid)],
      ['Reste à payer', money(due)],
      ['Statut', status],
    ]
    let y = 760
    lines.forEach(([label, value], index) => {
      ctx.fillStyle = index === 2 ? '#eaf4ef' : '#f7f9f7'
      ctx.fillRect(600, y - 35, 520, 65)
      ctx.fillStyle = '#263a31'
      ctx.font = '24px Arial'
      ctx.textAlign = 'left'
      ctx.fillText(label, 625, y + 5)
      ctx.textAlign = 'right'
      ctx.font = 'bold 24px Arial'
      ctx.fillText(value, 1090, y + 5)
      y += 78
    })
    ctx.textAlign = 'center'
    ctx.fillStyle = '#8a7650'
    ctx.font = 'bold 20px Arial'
    ctx.fillText('SAMA FBO · Études · Rigueur · Croissance', 600, 1390)
    canvas.toBlob((blob) => {
      if (!blob) return
      const link = document.createElement('a')
      const objectUrl = URL.createObjectURL(blob)
      link.href = objectUrl
      link.download = `${invoice.number}.png`
      link.click()
      URL.revokeObjectURL(objectUrl)
    }, 'image/png')
  }

  return (
    <div className="sama-receipt-overlay" role="dialog" aria-modal="true" aria-label={`Facture ${invoice.number}`}>
      <div className="sama-receipt-modal">
        <div className="sama-receipt-toolbar">
          <div><span>DOCUMENT CRÉÉ</span><strong>Votre facture est prête</strong></div>
          <button type="button" onClick={onClose} aria-label="Fermer"><X size={20} /></button>
        </div>
        <div className="sama-printer"><span /><span /><span /></div>
        <article className={`sama-receipt-paper ${ready ? 'is-ready' : ''}`} onAnimationEnd={() => setReady(true)}>
          <header className="sama-receipt-brand">
            <SamaLogo size={64} />
            <div><strong>{seller.name || 'SAMA FBO'}</strong><span>ÉTUDES · RIGUEUR · CROISSANCE</span></div>
          </header>
          <div className="sama-receipt-title"><span>DOCUMENT COMMERCIAL</span><h1>FACTURE</h1><strong>{invoice.number}</strong><p>Date : {date(invoice.date)}</p></div>
          <div className="sama-receipt-client"><span>FACTURÉ À</span><strong>{invoice.client || 'Client'}</strong>{seller.phone && <small>{seller.phone}</small>}</div>
          <div className="sama-receipt-line"><span>Désignation</span><span>Qté</span><span>Montant</span></div>
          <div className="sama-receipt-product"><strong>{invoice.productName}</strong><span>{invoice.quantity}</span><strong>{money(invoice.total)}</strong></div>
          <div className="sama-receipt-cc">Crédits générés : <strong>{Number(invoice.ccTotal || 0).toFixed(3)} CC</strong></div>
          <div className="sama-receipt-totals">
            <div><span>Total facturé</span><strong>{money(invoice.total)}</strong></div>
            <div><span>Déjà réglé</span><strong>{money(paid)}</strong></div>
            <div className="due"><span>Reste à payer</span><strong>{money(due)}</strong></div>
          </div>
          <div className="sama-receipt-status">Statut : {status}</div>
          <div className="sama-receipt-payments"><strong>Historique des règlements</strong>{invoice.payments.length ? invoice.payments.map((payment) => <div key={payment.id}><span>{date(payment.date)} · {payment.method}</span><b>{money(payment.amount)}</b></div>) : <p>Aucun règlement enregistré.</p>}</div>
          <footer>SAMA FBO · Études · Rigueur · Croissance</footer>
        </article>
        <div className="sama-receipt-actions">
          <button type="button" onClick={() => window.print()}><Printer size={17} /> Imprimer / PDF</button>
          <button type="button" onClick={shareWhatsApp}><Share2 size={17} /> WhatsApp</button>
          <button type="button" onClick={downloadPng}><Download size={17} /> Télécharger PNG</button>
          <button type="button" className="secondary" onClick={onClose}>Fermer</button>
        </div>
      </div>
    </div>
  )
}
