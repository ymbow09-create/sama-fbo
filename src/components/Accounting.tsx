import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { scheduleCloudSave } from '../lib/cloudSync'
import InvoiceReceipt from './InvoiceReceipt'
import './Accounting.css'

type Product = {
  id: string
  name: string
  price: number
  cc: number
  stock: number
  minStock: number
}

type Sale = {
  id: string
  productId?: string
  productName: string
  quantity: number
  unitPrice: number
  total: number
  ccTotal: number
  client: string
  date: string
}

type Expense = {
  id: string
  label: string
  category: string
  amount: number
  date: string
}

type Payment = {
  id: string
  date: string
  amount: number
  method: string
}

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

type Seller = {
  name: string
  phone: string
  address: string
  email: string
}

type Movement = {
  id: string
  productId: string
  productName: string
  type: 'entrée' | 'sortie'
  quantity: number
  date: string
  note: string
}

const PRODUCTS_KEY = 'sama-fbo-products'
const SALES_KEY = 'sama-fbo-sales'
const EXPENSES_KEY = 'sama-fbo-expenses'
const INVOICES_KEY = 'sama-fbo-invoices'
const SELLER_KEY = 'sama-fbo-invoice-seller'
const MOVEMENTS_KEY = 'sama-fbo-stock-movements'

function today() {
  const date = new Date()
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10)
}

function loadData<T>(key: string): T[] {
  try {
    const saved = localStorage.getItem(key)
    const parsed = saved ? JSON.parse(saved) : []
    return Array.isArray(parsed) ? parsed as T[] : []
  } catch {
    return []
  }
}

function loadProducts(): Product[] {
  return loadData<Partial<Product>>(PRODUCTS_KEY).map((product, index) => ({
    id: String(product.id ?? `ancien-produit-${index}`),
    name: String(product.name ?? ''),
    price: Number(product.price) || 0,
    cc: Number(product.cc) || 0,
    stock: Number.isFinite(Number(product.stock)) ? Math.max(0, Number(product.stock)) : 0,
    minStock: Number.isFinite(Number(product.minStock)) ? Math.max(0, Number(product.minStock)) : 0,
  }))
}

function loadSeller(): Seller {
  try {
    const saved = JSON.parse(localStorage.getItem(SELLER_KEY) || '{}')
    return {
      name: String(saved.name || 'SAMA FBO'),
      phone: String(saved.phone || ''),
      address: String(saved.address || ''),
      email: String(saved.email || ''),
    }
  } catch {
    return { name: 'SAMA FBO', phone: '', address: '', email: '' }
  }
}

function invoiceLines(invoice: Invoice): InvoiceLine[] {
  if (Array.isArray(invoice.lines) && invoice.lines.length > 0) return invoice.lines
  return [{
    id: `${invoice.id}-legacy-line`,
    productName: invoice.productName || 'Produit',
    quantity: Number(invoice.quantity) || 0,
    unitPrice: Number(invoice.unitPrice) || 0,
    total: Number(invoice.total) || 0,
    ccTotal: Number(invoice.ccTotal) || 0,
    saleId: invoice.saleId,
  }]
}

function invoicePayments(invoice: Invoice): Payment[] {
  return Array.isArray(invoice.payments) ? invoice.payments : []
}

function formatFCFA(value: number) {
  return `${new Intl.NumberFormat('fr-FR').format(value)} FCFA`
}

function makeId() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function invoiceNumber(date: string, existing: Invoice[]) {
  const prefix = `F-${date.slice(0, 7).replace('-', '')}-`
  const used = existing
    .filter((invoice) => invoice.number.startsWith(prefix))
    .map((invoice) => Number(invoice.number.slice(prefix.length)))
    .filter(Number.isFinite)
  return `${prefix}${String(Math.max(0, ...used) + 1).padStart(4, '0')}`
}

function Accounting() {
  const [products, setProducts] = useState<Product[]>(loadProducts)
  const [sales, setSales] = useState<Sale[]>(() => loadData<Sale>(SALES_KEY))
  const [expenses, setExpenses] = useState<Expense[]>(() => loadData<Expense>(EXPENSES_KEY))
  const [invoices, setInvoices] = useState<Invoice[]>(() => loadData<Invoice>(INVOICES_KEY).map((invoice) => ({ ...invoice, payments: Array.isArray(invoice.payments) ? invoice.payments : [] })))
  const [seller, setSeller] = useState<Seller>(loadSeller)

  const [productName, setProductName] = useState('')
  const [productPrice, setProductPrice] = useState('')
  const [productCC, setProductCC] = useState('')
  const [productStock, setProductStock] = useState('0')
  const [productMinStock, setProductMinStock] = useState('0')
  const [editingProduct, setEditingProduct] = useState<string | null>(null)

  const [cartItems, setCartItems] = useState<{ id: string; productId: string; quantity: string }[]>([])
  const [saleClient, setSaleClient] = useState('')
  const [saleDate, setSaleDate] = useState(today())
  const [initialPayment, setInitialPayment] = useState('')
  const [initialPaymentMethod, setInitialPaymentMethod] = useState('Espèces')

  const [expenseLabel, setExpenseLabel] = useState('')
  const [expenseCategory, setExpenseCategory] = useState('Transport')
  const [expenseAmount, setExpenseAmount] = useState('')
  const [expenseDate, setExpenseDate] = useState(today())

  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null)
  const [receiptOpen, setReceiptOpen] = useState(false)
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('Espèces')
  const [message, setMessage] = useState('')

  useEffect(() => {
    localStorage.setItem(PRODUCTS_KEY, JSON.stringify(products))
    scheduleCloudSave(PRODUCTS_KEY, products)
  }, [products])

  useEffect(() => {
    localStorage.setItem(SALES_KEY, JSON.stringify(sales))
    scheduleCloudSave(SALES_KEY, sales)
  }, [sales])

  useEffect(() => {
    localStorage.setItem(EXPENSES_KEY, JSON.stringify(expenses))
    scheduleCloudSave(EXPENSES_KEY, expenses)
  }, [expenses])

  useEffect(() => {
    localStorage.setItem(INVOICES_KEY, JSON.stringify(invoices))
    scheduleCloudSave(INVOICES_KEY, invoices)
  }, [invoices])

  useEffect(() => {
    // Les coordonnées du vendeur sont un objet unique : elles restent
    // enregistrées localement et ne passent pas par la synchronisation de listes.
    localStorage.setItem(SELLER_KEY, JSON.stringify(seller))
  }, [seller])

  const currentMonth = today().slice(0, 7)
  const monthlySales = useMemo(
    () => sales.filter((sale) => sale.date?.startsWith(currentMonth)),
    [sales, currentMonth],
  )
  const monthlyExpenses = useMemo(
    () => expenses.filter((expense) => expense.date?.startsWith(currentMonth)),
    [expenses, currentMonth],
  )
  const revenue = monthlySales.reduce((total, sale) => total + (Number(sale.total) || 0), 0)
  const costs = monthlyExpenses.reduce((total, expense) => total + (Number(expense.amount) || 0), 0)
  const estimatedDifference = revenue - costs
  const creditsCC = monthlySales.reduce((total, sale) => total + (Number(sale.ccTotal) || 0), 0)
  const totalStock = products.reduce((total, product) => total + product.stock, 0)
  const lowStock = products.filter((product) => product.stock > 0 && product.stock <= product.minStock).length
  const outOfStock = products.filter((product) => product.stock === 0).length
  const totalReceivables = invoices.reduce(
    (sum, invoice) => sum + Math.max(0, invoice.total - invoicePayments(invoice).reduce((p, item) => p + item.amount, 0)),
    0,
  )
  const selectedInvoice = invoices.find((invoice) => invoice.id === selectedInvoiceId) || null
  const selectedPaid = selectedInvoice?.payments.reduce((sum, payment) => sum + payment.amount, 0) || 0
  const selectedDue = selectedInvoice ? Math.max(0, selectedInvoice.total - selectedPaid) : 0

  const journalRows = invoices.flatMap((invoice) => {
    const rows = [{
      id: `${invoice.id}-sale`,
      date: invoice.date,
      label: `Facture ${invoice.number} · ${invoice.client}`,
      account: '411',
      accountName: 'Clients',
      debit: invoice.total,
      credit: 0,
    }, {
      id: `${invoice.id}-revenue`,
      date: invoice.date,
      label: `Facture ${invoice.number} · Vente`,
      account: '707',
      accountName: 'Ventes de marchandises',
      debit: 0,
      credit: invoice.total,
    }]
    invoicePayments(invoice).forEach((payment) => {
      const cashAccount = payment.method === 'Virement bancaire' ? '521' : '571'
      const cashName = payment.method === 'Virement bancaire' ? 'Banque' : 'Caisse / paiement reçu'
      rows.push({
        id: `${payment.id}-cash`,
        date: payment.date,
        label: `Règlement ${invoice.number} · ${payment.method}`,
        account: cashAccount,
        accountName: cashName,
        debit: payment.amount,
        credit: 0,
      }, {
        id: `${payment.id}-client`,
        date: payment.date,
        label: `Règlement ${invoice.number} · Client`,
        account: '411',
        accountName: 'Clients',
        debit: 0,
        credit: payment.amount,
      })
    })
    return rows
  }).sort((a, b) => b.date.localeCompare(a.date))

  function resetProductForm() {
    setProductName('')
    setProductPrice('')
    setProductCC('')
    setProductStock('0')
    setProductMinStock('0')
    setEditingProduct(null)
  }

  function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const price = Number(productPrice)
    const cc = Number(productCC)
    const stock = Number(productStock)
    const minStock = Number(productMinStock)

    if (!productName.trim() || !Number.isFinite(price) || price <= 0 ||
      !Number.isFinite(cc) || cc < 0 || !Number.isInteger(stock) || stock < 0 ||
      !Number.isInteger(minStock) || minStock < 0) {
      setMessage('Vérifie le nom, le prix, les CC et les quantités de stock.')
      return
    }

    if (editingProduct) {
      setProducts((previous) => previous.map((product) => product.id === editingProduct
        ? { ...product, name: productName.trim(), price, cc, stock, minStock }
        : product))
      setMessage('Produit et stock modifiés.')
    } else {
      setProducts((previous) => [...previous, {
        id: makeId(), name: productName.trim(), price, cc, stock, minStock,
      }])
      setMessage('Produit ajouté au catalogue.')
    }
    resetProductForm()
  }

  function editProduct(product: Product) {
    setEditingProduct(product.id)
    setProductName(product.name)
    setProductPrice(String(product.price))
    setProductCC(String(product.cc))
    setProductStock(String(product.stock))
    setProductMinStock(String(product.minStock))
    setMessage('')
  }

  function deleteProduct(id: string) {
    const product = products.find((item) => item.id === id)
    if (!product) return
    const used = sales.some((sale) => sale.productId === id || (!sale.productId && sale.productName === product.name))
    if (used) {
      setMessage('Ce produit figure déjà dans des ventes. Tu ne peux pas le supprimer.')
      return
    }
    setProducts((previous) => previous.filter((item) => item.id !== id))
    setMessage('Produit supprimé.')
  }

  function addCartLine() {
    const available = products.filter((product) => product.stock > 0 && !cartItems.some((line) => line.productId === product.id))
    const productId = available[0]?.id || products.find((product) => product.stock > 0)?.id || ''
    if (!productId) {
      setMessage('Ajoute d’abord des produits avec du stock au catalogue.')
      return
    }
    setCartItems((previous) => [...previous, { id: makeId(), productId, quantity: '1' }])
  }

  function saveSale(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (cartItems.length === 0) {
      setMessage('Ajoute au moins un produit à la facture.')
      return
    }

    const prepared = cartItems.map((line) => {
      const product = products.find((item) => item.id === line.productId)
      const quantity = Number(line.quantity)
      return { line, product, quantity }
    })
    const invalid = prepared.find(({ product, quantity }) => !product || !Number.isInteger(quantity) || quantity <= 0)
    if (invalid) {
      setMessage('Vérifie les produits et les quantités de chaque ligne.')
      return
    }

    const requiredByProduct = new Map<string, number>()
    prepared.forEach(({ product, quantity }) => {
      if (product) requiredByProduct.set(product.id, (requiredByProduct.get(product.id) || 0) + quantity)
    })
    for (const [productId, required] of requiredByProduct) {
      const product = products.find((item) => item.id === productId)
      if (!product || required > product.stock) {
        setMessage(`Stock insuffisant pour ${product?.name || 'un produit'}. Disponible : ${product?.stock ?? 0}, demandé : ${required}.`)
        return
      }
    }

    const lines: InvoiceLine[] = prepared.map(({ product, quantity }) => ({
      id: makeId(), productId: product!.id, productName: product!.name,
      quantity, unitPrice: product!.price, total: product!.price * quantity,
      ccTotal: product!.cc * quantity,
    }))
    const total = lines.reduce((sum, line) => sum + line.total, 0)
    const ccTotal = lines.reduce((sum, line) => sum + line.ccTotal, 0)
    const paid = initialPayment.trim() === '' ? 0 : Number(initialPayment)
    if (!Number.isFinite(paid) || paid < 0 || paid > total) {
      setMessage('Le règlement initial doit être compris entre 0 et le total de la facture.')
      return
    }

    const client = saleClient.trim() || 'Client non renseigné'
    const newSales: Sale[] = lines.map((line) => ({
      id: makeId(), productId: line.productId, productName: line.productName,
      quantity: line.quantity, unitPrice: line.unitPrice, total: line.total,
      ccTotal: line.ccTotal, client, date: saleDate,
    }))
    lines.forEach((line, index) => { line.saleId = newSales[index].id })
    const payments: Payment[] = paid > 0 ? [{ id: makeId(), date: saleDate, amount: paid, method: initialPaymentMethod }] : []
    const invoice: Invoice = {
      id: makeId(), number: invoiceNumber(saleDate, invoices), date: saleDate, client,
      // Champs historiques conservés pour compatibilité avec les anciennes factures.
      productName: lines[0].productName, quantity: lines[0].quantity,
      unitPrice: lines[0].unitPrice, total, ccTotal,
      saleId: newSales[0].id, saleIds: newSales.map((sale) => sale.id), lines, payments,
    }

    setProducts((previous) => previous.map((item) => {
      const sold = requiredByProduct.get(item.id) || 0
      return sold ? { ...item, stock: item.stock - sold } : item
    }))
    setSales((previous) => [...newSales.reverse(), ...previous])
    setInvoices((previous) => [invoice, ...previous])

    const movements = loadData<Movement>(MOVEMENTS_KEY)
    const newMovements: Movement[] = lines.map((line) => ({
      id: makeId(), productId: line.productId || '', productName: line.productName,
      type: 'sortie', quantity: line.quantity, date: new Date().toISOString(),
      note: `Vente facturée ${invoice.number}`,
    }))
    const updatedMovements = [...newMovements, ...movements]
    localStorage.setItem(MOVEMENTS_KEY, JSON.stringify(updatedMovements))
    scheduleCloudSave(MOVEMENTS_KEY, updatedMovements)

    setCartItems([])
    setSaleClient('')
    setSaleDate(today())
    setInitialPayment('')
    setSelectedInvoiceId(invoice.id)
    setReceiptOpen(true)
    setMessage(`Vente enregistrée : ${lines.length} ligne(s), facture ${invoice.number}. Le stock a été diminué une seule fois par produit.`)
  }

  function addPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedInvoice) return
    const amount = Number(paymentAmount)
    const due = Math.max(0, selectedInvoice.total - invoicePayments(selectedInvoice).reduce((sum, item) => sum + item.amount, 0))
    if (!Number.isFinite(amount) || amount <= 0 || amount > due) {
      setMessage(`Saisis un règlement positif, inférieur ou égal au reste dû (${formatFCFA(due)}).`)
      return
    }
    const payment: Payment = {
      id: makeId(),
      date: today(),
      amount,
      method: paymentMethod,
    }
    setInvoices((previous) => previous.map((invoice) => invoice.id === selectedInvoice.id
      ? { ...invoice, payments: [...invoicePayments(invoice), payment] }
      : invoice))
    setPaymentAmount('')
    setMessage(`Règlement de ${formatFCFA(amount)} ajouté à la facture ${selectedInvoice.number}.`)
  }

  function saveExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amount = Number(expenseAmount)
    if (!expenseLabel.trim() || !Number.isFinite(amount) || amount <= 0) {
      setMessage('Vérifie le libellé et le montant de la dépense.')
      return
    }
    setExpenses((previous) => [{
      id: makeId(),
      label: expenseLabel.trim(),
      category: expenseCategory,
      amount,
      date: expenseDate,
    }, ...previous])
    setExpenseLabel('')
    setExpenseAmount('')
    setExpenseDate(today())
    setMessage('Dépense enregistrée.')
  }

  function deleteSale(id: string) {
    const sale = sales.find((item) => item.id === id)
    if (!sale) return
if (invoices.some((invoice) => invoice.saleId === id || invoice.saleIds?.includes(id) || invoice.lines?.some((line) => line.saleId === id))) {
      setMessage('Cette vente possède une facture. Elle est protégée pour conserver la trace comptable.')
      return
    }
    setProducts((previous) => previous.map((product) => {
      const matches = sale.productId ? product.id === sale.productId : product.name === sale.productName
      return matches ? { ...product, stock: product.stock + sale.quantity } : product
    }))
    setSales((previous) => previous.filter((item) => item.id !== id))
    setMessage('Ancienne vente supprimée. Le stock a été réintégré.')
  }

  function deleteExpense(id: string) {
    setExpenses((previous) => previous.filter((expense) => expense.id !== id))
    setMessage('Dépense supprimée.')
  }

  function saveSeller(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!seller.name.trim()) {
      setMessage('Le nom du vendeur est obligatoire.')
      return
    }
    setSeller({ ...seller, name: seller.name.trim() })
    setMessage('Coordonnées du vendeur enregistrées.')
  }

  function printInvoice() {
    if (!selectedInvoice) return
    window.print()
  }

  function invoiceStatus(invoice: Invoice) {
    const paid = invoicePayments(invoice).reduce((sum, payment) => sum + payment.amount, 0)
    if (paid >= invoice.total) return 'Payée'
    if (paid > 0) return 'Partiellement payée'
    return 'Impayée'
  }

  return (
    <section className="accounting-page">
      <div className="accounting-heading">
        <span className="eyebrow">GESTION FINANCIÈRE</span>
        <h1>Comptabilité & CC</h1>
        <p>Suivi des ventes, factures, règlements, créances, dépenses et stocks.</p>
      </div>

      {message && (
        <div className="accounting-message" role="status">
          {message}
          <button type="button" onClick={() => setMessage('')}>Fermer</button>
        </div>
      )}

      <div className="accounting-stats">
        <article className="accounting-stat"><span>Chiffre d'affaires du mois</span><strong>{formatFCFA(revenue)}</strong></article>
        <article className="accounting-stat"><span>Dépenses du mois</span><strong>{formatFCFA(costs)}</strong></article>
        <article className="accounting-stat"><span>Ventes moins dépenses (estimation)</span><strong className={estimatedDifference < 0 ? 'negative-value' : ''}>{formatFCFA(estimatedDifference)}</strong></article>
        <article className="accounting-stat"><span>CC générés ce mois</span><strong>{creditsCC.toFixed(3)} CC</strong></article>
      </div>
      <div className="accounting-stats">
        <article className="accounting-stat"><span>Créances sur factures</span><strong>{formatFCFA(totalReceivables)}</strong></article>
        <article className="accounting-stat"><span>Références produits</span><strong>{products.length}</strong></article>
        <article className="accounting-stat"><span>Unités en stock</span><strong>{totalStock}</strong></article>
        <article className="accounting-stat"><span>Alertes / ruptures</span><strong>{lowStock} / {outOfStock}</strong></article>
      </div>

      <div className="accounting-grid">
        <section className="accounting-panel">
          <div className="accounting-panel-title">
            <span className="eyebrow">IDENTITÉ COMMERCIALE</span>
            <h2>Coordonnées sur les factures</h2>
            <p>Ces informations apparaîtront sur les factures imprimées ou enregistrées en PDF.</p>
          </div>
          <form className="accounting-form" onSubmit={saveSeller}>
            <label htmlFor="seller-name">Nom commercial</label>
            <input id="seller-name" value={seller.name} onChange={(e) => setSeller({ ...seller, name: e.target.value })} required />
            <label htmlFor="seller-phone">Téléphone</label>
            <input id="seller-phone" value={seller.phone} onChange={(e) => setSeller({ ...seller, phone: e.target.value })} placeholder="+221 ..." />
            <label htmlFor="seller-address">Adresse</label>
            <input id="seller-address" value={seller.address} onChange={(e) => setSeller({ ...seller, address: e.target.value })} placeholder="Ville, quartier..." />
            <label htmlFor="seller-email">E-mail</label>
            <input id="seller-email" type="email" value={seller.email} onChange={(e) => setSeller({ ...seller, email: e.target.value })} placeholder="contact@..." />
            <button className="accounting-primary" type="submit">Enregistrer les coordonnées</button>
          </form>
        </section>

        <section className="accounting-panel">
          <div className="accounting-panel-title">
            <span className="eyebrow">CATALOGUE ET STOCK</span>
            <h2>{editingProduct ? 'Modifier un produit' : 'Ajouter un produit'}</h2>
            <p>Définis le prix de vente, les CC, la quantité et le seuil d'alerte.</p>
          </div>
          <form className="accounting-form" onSubmit={saveProduct}>
            <label htmlFor="product-name">Nom du produit</label>
            <input id="product-name" value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="Ex. Aloe Vera Gel" required />
            <label htmlFor="product-price">Prix de vente (FCFA)</label>
            <input id="product-price" type="number" min="1" step="1" value={productPrice} onChange={(e) => setProductPrice(e.target.value)} required />
            <label htmlFor="product-cc">Valeur CC par unité</label>
            <input id="product-cc" type="number" min="0" step="0.001" value={productCC} onChange={(e) => setProductCC(e.target.value)} required />
            <label htmlFor="product-stock">Quantité disponible</label>
            <input id="product-stock" type="number" min="0" step="1" value={productStock} onChange={(e) => setProductStock(e.target.value)} required />
            <label htmlFor="product-min-stock">Seuil d'alerte</label>
            <input id="product-min-stock" type="number" min="0" step="1" value={productMinStock} onChange={(e) => setProductMinStock(e.target.value)} required />
            <button className="accounting-primary" type="submit">{editingProduct ? 'Enregistrer les modifications' : 'Ajouter au catalogue'}</button>
            {editingProduct && <button className="accounting-secondary" type="button" onClick={resetProductForm}>Annuler la modification</button>}
          </form>
          <div className="accounting-list">
            <h3>Mes produits ({products.length})</h3>
            {products.length === 0 ? <p className="accounting-empty">Ton catalogue est vide.</p> : products.map((product) => (
              <div className="accounting-list-row" key={product.id}>
                <div><strong>{product.name}</strong><span>{formatFCFA(product.price)} · {product.cc.toFixed(3)} CC / unité</span><span>Stock : {product.stock} · Seuil : {product.minStock}</span></div>
                <div className="accounting-row-actions">
                  <button type="button" onClick={() => editProduct(product)}>Modifier</button>
                  <button type="button" className="danger-action" onClick={() => deleteProduct(product.id)}>Supprimer</button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="accounting-panel">
          <div className="accounting-panel-title">
            <span className="eyebrow">VENTE ET FACTURATION</span>
            <h2>Nouvelle vente / facture</h2>
            <p>Chaque vente crée une facture numérotée et met le stock à jour une seule fois.</p>
          </div>
          <form className="accounting-form" onSubmit={saveSale}>
            <div className="invoice-cart-heading"><strong>Produits de la facture</strong><button className="accounting-secondary" type="button" onClick={addCartLine}>Ajouter un produit</button></div>
            {cartItems.length === 0 ? <p className="accounting-empty">Aucun produit ajouté. Clique sur « Ajouter un produit ».</p> : cartItems.map((line, index) => {
              const product = products.find((item) => item.id === line.productId)
              const quantity = Number(line.quantity) || 0
              return <div className="invoice-cart-line" key={line.id}>
                <label htmlFor={`sale-product-${line.id}`}>Produit {index + 1}</label>
                <select id={`sale-product-${line.id}`} value={line.productId} onChange={(e) => setCartItems((previous) => previous.map((item) => item.id === line.id ? { ...item, productId: e.target.value } : item))} required>
                  <option value="">Choisir un produit</option>
                  {products.map((item) => <option value={item.id} key={item.id} disabled={item.stock === 0}>{item.name} — {item.stock} disponible(s)</option>)}
                </select>
                <label htmlFor={`sale-quantity-${line.id}`}>Quantité</label>
                <input id={`sale-quantity-${line.id}`} type="number" min="1" step="1" value={line.quantity} onChange={(e) => setCartItems((previous) => previous.map((item) => item.id === line.id ? { ...item, quantity: e.target.value } : item))} required />
                <div className="accounting-row-actions"><strong>{formatFCFA((product?.price || 0) * quantity)}</strong><button type="button" className="danger-action" onClick={() => setCartItems((previous) => previous.filter((item) => item.id !== line.id))}>Retirer</button></div>
                {product && <span className="invoice-line-meta">Stock : {product.stock} · {(product.cc * quantity).toFixed(3)} CC</span>}
              </div>
            })}
            <label htmlFor="sale-client">Nom du client</label>
            <input id="sale-client" value={saleClient} onChange={(e) => setSaleClient(e.target.value)} placeholder="Nom du client" />
            <label htmlFor="sale-date">Date de la vente</label>
            <input id="sale-date" type="date" value={saleDate} onChange={(e) => setSaleDate(e.target.value)} required />
            <label htmlFor="initial-payment">Montant déjà payé (FCFA)</label>
            <input id="initial-payment" type="number" min="0" step="1" value={initialPayment} onChange={(e) => setInitialPayment(e.target.value)} placeholder="0 si aucun paiement" />
            <label htmlFor="initial-payment-method">Mode de règlement initial</label>
            <select id="initial-payment-method" value={initialPaymentMethod} onChange={(e) => setInitialPaymentMethod(e.target.value)}>
              <option>Espèces</option><option>Wave</option><option>Orange Money</option><option>Virement bancaire</option><option>Autre</option>
            </select>
            <div className="sale-preview">
              <span>Nombre de lignes : <strong>{cartItems.length}</strong></span>
              <span>Total facture : <strong>{formatFCFA(cartItems.reduce((sum, line) => { const product = products.find((item) => item.id === line.productId); return sum + (product?.price || 0) * (Number(line.quantity) || 0) }, 0))}</strong></span>
              <span>CC générés : <strong>{cartItems.reduce((sum, line) => { const product = products.find((item) => item.id === line.productId); return sum + (product?.cc || 0) * (Number(line.quantity) || 0) }, 0).toFixed(3)} CC</strong></span>
            </div>
            <button className="accounting-primary" type="submit" disabled={products.length === 0 || cartItems.length === 0}>Enregistrer la vente et créer la facture</button>
          </form>
        </section>

        <section className="accounting-panel">
          <div className="accounting-panel-title">
            <span className="eyebrow">SUIVI DES RÈGLEMENTS</span>
            <h2>Factures et créances</h2>
            <p>Ouvre une facture pour ajouter un règlement et consulter son solde.</p>
          </div>
          {invoices.length === 0 ? <p className="accounting-empty">Aucune facture pour le moment. Les prochaines ventes créeront automatiquement une facture.</p> : (
            <div className="accounting-table-wrap">
              <table className="accounting-table">
                <thead><tr><th>Facture</th><th>Date</th><th>Client</th><th>Total</th><th>Reste dû</th><th>État</th><th></th></tr></thead>
                <tbody>{invoices.map((invoice) => {
                  const paid = invoicePayments(invoice).reduce((sum, item) => sum + item.amount, 0)
                  return <tr key={invoice.id}>
                    <td>{invoice.number}</td><td>{invoice.date}</td><td>{invoice.client}</td>
                    <td>{formatFCFA(invoice.total)}</td><td>{formatFCFA(Math.max(0, invoice.total - paid))}</td>
                    <td><span className={`invoice-status ${invoiceStatus(invoice) === 'Payée' ? 'paid' : invoiceStatus(invoice) === 'Impayée' ? 'unpaid' : 'partial'}`}>{invoiceStatus(invoice)}</span></td>
                    <td><button type="button" onClick={() => { setSelectedInvoiceId(invoice.id); setPaymentAmount('') }}>Détails</button></td>
                  </tr>
                })}</tbody>
              </table>
            </div>
          )}
        </section>

        {selectedInvoice && (
          <section className="accounting-panel accounting-history">
            <div className="accounting-panel-title invoice-actions-heading">
              <div><span className="eyebrow">DÉTAIL DE FACTURE</span><h2>{selectedInvoice.number}</h2><p>{selectedInvoice.client} · {selectedInvoice.date} · {invoiceStatus(selectedInvoice)}</p></div>
              <div className="accounting-row-actions"><button type="button" onClick={() => setReceiptOpen(true)}>Afficher le reçu animé</button><button type="button" onClick={printInvoice}>Imprimer / Enregistrer en PDF</button><button type="button" onClick={() => setSelectedInvoiceId(null)}>Fermer</button></div>
            </div>
            <div className="invoice-detail">
              <div><span>Total facture</span><strong>{formatFCFA(selectedInvoice.total)}</strong></div>
              <div><span>CC générés</span><strong>{Number(selectedInvoice.ccTotal).toFixed(3)} CC</strong></div>
              <div><span>Total réglé</span><strong>{formatFCFA(selectedPaid)}</strong></div>
              <div><span>Reste à payer</span><strong>{formatFCFA(selectedDue)}</strong></div>
            </div>
            <h3>Historique des paiements</h3>
            {invoicePayments(selectedInvoice).length === 0 ? <p className="accounting-empty">Aucun paiement enregistré.</p> : invoicePayments(selectedInvoice).map((payment) => (
              <div className="accounting-list-row" key={payment.id}><div><strong>{formatFCFA(payment.amount)}</strong><span>{payment.date} · {payment.method}</span></div></div>
            ))}
            {selectedDue > 0 && <form className="accounting-form payment-form" onSubmit={addPayment}>
              <h3>Ajouter un règlement</h3>
              <label htmlFor="payment-amount">Montant reçu (FCFA)</label>
              <input id="payment-amount" type="number" min="1" max={selectedDue} step="1" value={paymentAmount} onChange={(e) => setPaymentAmount(e.target.value)} required />
              <label htmlFor="payment-method">Mode de paiement</label>
              <select id="payment-method" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                <option>Espèces</option><option>Wave</option><option>Orange Money</option><option>Virement bancaire</option><option>Autre</option>
              </select>
              <button className="accounting-primary" type="submit">Enregistrer le règlement</button>
            </form>}
          </section>
        )}

        <section className="accounting-panel">
          <div className="accounting-panel-title"><span className="eyebrow">CHARGES</span><h2>Nouvelle dépense</h2><p>Enregistre les frais liés à ton activité.</p></div>
          <form className="accounting-form" onSubmit={saveExpense}>
            <label htmlFor="expense-label">Libellé</label><input id="expense-label" value={expenseLabel} onChange={(e) => setExpenseLabel(e.target.value)} placeholder="Ex. Livraison client" required />
            <label htmlFor="expense-category">Catégorie</label>
            <select id="expense-category" value={expenseCategory} onChange={(e) => setExpenseCategory(e.target.value)}>
              <option>Transport</option><option>Livraison</option><option>Achat de produits</option><option>Communication</option><option>Autre</option>
            </select>
            <label htmlFor="expense-amount">Montant (FCFA)</label><input id="expense-amount" type="number" min="1" step="1" value={expenseAmount} onChange={(e) => setExpenseAmount(e.target.value)} required />
            <label htmlFor="expense-date">Date</label><input id="expense-date" type="date" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} required />
            <button className="accounting-primary" type="submit">Enregistrer la dépense</button>
          </form>
        </section>

        <section className="accounting-panel accounting-history">
          <div className="accounting-panel-title"><span className="eyebrow">JOURNAL DES FACTURES</span><h2>Écritures débit / crédit</h2><p>Journal simplifié des factures et règlements. Chaque opération génère des lignes équilibrées.</p></div>
          <div className="accounting-table-wrap">
            <table className="accounting-table">
              <thead><tr><th>Date</th><th>Libellé</th><th>Compte</th><th>Débit</th><th>Crédit</th></tr></thead>
              <tbody>{journalRows.length === 0 ? <tr><td colSpan={5}>Aucune écriture : les factures créées apparaîtront ici.</td></tr> : journalRows.slice(0, 60).map((row) => (
                <tr key={row.id}><td>{row.date}</td><td>{row.label}</td><td>{row.account} · {row.accountName}</td><td>{row.debit ? formatFCFA(row.debit) : '—'}</td><td>{row.credit ? formatFCFA(row.credit) : '—'}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <p className="accounting-note">Les écritures présentées couvrent les ventes facturées et les règlements. Elles n'intègrent pas encore la TVA, les achats fournisseurs ni la valorisation du stock.</p>
        </section>

        <section className="accounting-panel accounting-history">
          <div className="accounting-panel-title"><span className="eyebrow">HISTORIQUE</span><h2>Dernières ventes</h2></div>
          {sales.length === 0 ? <p className="accounting-empty">Aucune vente enregistrée.</p> : <div className="accounting-table-wrap"><table className="accounting-table">
            <thead><tr><th>Date</th><th>Produit</th><th>Qté</th><th>Total</th><th>CC</th><th>Facture</th></tr></thead>
            <tbody>{sales.map((sale) => {
              const invoice = invoices.find((item) => item.saleId === sale.id || item.saleIds?.includes(sale.id) || invoiceLines(item).some((line) => line.saleId === sale.id))
              return <tr key={sale.id}><td>{sale.date}</td><td>{sale.productName}<small>{sale.client}</small></td><td>{sale.quantity}</td><td>{formatFCFA(sale.total)}</td><td>{Number(sale.ccTotal).toFixed(3)}</td><td>{invoice ? <button type="button" onClick={() => setSelectedInvoiceId(invoice.id)}>{invoice.number}</button> : <button type="button" className="danger-action" onClick={() => deleteSale(sale.id)}>Supprimer ancienne vente</button>}</td></tr>
            })}</tbody>
          </table></div>}
        </section>

        <section className="accounting-panel accounting-history">
          <div className="accounting-panel-title"><span className="eyebrow">HISTORIQUE</span><h2>Dernières dépenses</h2></div>
          {expenses.length === 0 ? <p className="accounting-empty">Aucune dépense enregistrée.</p> : expenses.map((expense) => (
            <div className="accounting-list-row" key={expense.id}><div><strong>{expense.label}</strong><span>{expense.date} · {expense.category}</span></div><div className="accounting-row-actions"><strong>{formatFCFA(expense.amount)}</strong><button type="button" className="danger-action" onClick={() => deleteExpense(expense.id)}>Supprimer</button></div></div>
          ))}
        </section>
      </div>

      {selectedInvoice && (
        <div className="invoice-print-area">
          <header><div><h1>{seller.name || 'SAMA FBO'}</h1>{seller.address && <p>{seller.address}</p>}{seller.phone && <p>Tél. : {seller.phone}</p>}{seller.email && <p>{seller.email}</p>}</div><div className="print-invoice-number"><h2>FACTURE</h2><strong>{selectedInvoice.number}</strong><p>Date : {selectedInvoice.date}</p></div></header>
          <hr />
          <section className="print-client"><strong>Facturé à</strong><p>{selectedInvoice.client}</p></section>
          <table><thead><tr><th>Désignation</th><th>Quantité</th><th>Prix unitaire</th><th>Total</th><th>CC</th></tr></thead><tbody>{invoiceLines(selectedInvoice).map((line) => <tr key={line.id}><td>{line.productName}</td><td>{line.quantity}</td><td>{formatFCFA(line.unitPrice)}</td><td>{formatFCFA(line.total)}</td><td>{Number(line.ccTotal).toFixed(3)}</td></tr>)}</tbody></table>
          <div className="print-total"><p>Total : <strong>{formatFCFA(selectedInvoice.total)}</strong></p><p>Déjà réglé : <strong>{formatFCFA(selectedPaid)}</strong></p><p>Reste à payer : <strong>{formatFCFA(selectedDue)}</strong></p></div>
          <p className="print-payment-status">Statut : {invoiceStatus(selectedInvoice)}</p>
          <footer>Merci pour votre confiance.</footer>
        </div>
      )}
      {receiptOpen && selectedInvoice && <InvoiceReceipt invoice={selectedInvoice} seller={seller} onClose={() => setReceiptOpen(false)} />}
    </section>
  )
}

export default Accounting
