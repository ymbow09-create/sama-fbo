import { useState, Fragment } from 'react'
import { createWorker } from 'tesseract.js'
import * as pdfjsLib from 'pdfjs-dist'
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import {
  ScanLine, Upload, FileText, Image as ImageIcon, LoaderCircle, X,
  Copy, RotateCcw, ClipboardCheck, BookOpen, CalendarDays, Receipt,
  FileSearch, Sparkles, AlertTriangle, ShoppingBag, ChevronDown,
  CheckCircle2, AlertCircle, Lightbulb, ListChecks,
} from 'lucide-react'
import {
  foreverCatalog,
  FOREVER_CATALOG_DATE,
  FOREVER_CATALOG_REGION,
} from '../data/foreverCatalog'
import './SamaScan.css'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker

type DocumentKind = 'invoice' | 'timetable' | 'course' | 'exercise' | 'forever' | 'commercial' | 'other'
type DocumentAnalysis = {
  kind: DocumentKind
  title: string
  summary: string
  suggestions: string[]
  amounts: string[]
  dates: string[]
  confidence: 'Ã‰levÃ©' | 'Moyen' | 'Faible'
}
type ReportSection = { title: string; lines: string[]; tone: 'normal' | 'warning' | 'success' | 'action' }

const API_URL =
  window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://127.0.0.1:3001/api/scan'
    : 'https://sama-fbo.onrender.com/api/scan'

function cleanOcrText(text: string): string {
  return text
    .normalize('NFC')
    .split(/\r?\n/)
    .map((line) => {
      return line
        .replace(/[«»“”‘’©®™§¤]/g, ' ')
        .replace(/[{}[\]<>~^]/g, ' ')
        .replace(/[ \t]+/g, ' ')
        .replace(/\s+([,;:.!?])/g, '$1')
        .replace(/([,;:]){2,}/g, '$1')
        .replace(/^[,;:|]+|[,;:|]+$/g, '')
        .trim()
    })
    .filter((line) => /[\p{L}\p{N}]/u.test(line))
    .join('\n')
    .trim()
}

function classifyDocument(text: string): DocumentAnalysis {
  const normalized = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const amounts = text.match(/\d[\d\s.,]*\s?(?:fcfa|f cfa|cfa|xof|â‚¬|\$)/gi) || []
  const dates = text.match(/\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2})\b/g) || []
  const foreverNames = foreverCatalog.map((p) => p.name.toLowerCase().trim()).filter((n) => n.length > 3)
  const matchedForeverProduct = foreverNames.some((name) =>
    normalized.includes(name.normalize('NFD').replace(/[\u0300-\u036f]/g, '')),
  )
  const foreverKeywords = /forever living|forever products|aloe berry|aloe vera|forever aloe|forever.*nectar|fbo|pfc|century|cc produit|code produit/.test(normalized)
  const commercialKeywords = /publicite|promotion|offre speciale|prix client|prix distributeur|produit|catalogue|prospectus|commandez|commander|livraison|contactez|presentation commerciale/.test(normalized)

  if (matchedForeverProduct || (foreverKeywords && /aloe|forever|nectar|produit/.test(normalized))) {
    return {
      kind: 'forever', title: 'Document produit Forever identifiÃ©',
      summary: 'Le document semble concerner un produit Forever Living Products. SAMA SCAN peut comparer les rÃ©fÃ©rences avec le catalogue disponible, repÃ©rer les prix et examiner les arguments commerciaux. Les informations non confirmÃ©es seront signalÃ©es.',
      suggestions: ['VÃ©rifier le nom exact et le code du produit dans le catalogue.', 'Comparer les CC et les diffÃ©rents prix disponibles.', 'Distinguer les caractÃ©ristiques du produit des affirmations publicitaires.', 'RepÃ©rer les Ã©ventuelles allÃ©gations mÃ©dicales Ã  vÃ©rifier.', 'Confirmer le tarif actuel auprÃ¨s de la centrale locale avant une vente.'],
      amounts, dates, confidence: matchedForeverProduct ? 'Ã‰levÃ©' : 'Moyen',
    }
  }
  if (/facture|invoice|recu|receipt|ticket de caisse|montant total|total a payer/.test(normalized) && (amounts.length > 0 || /total|client|vendeur|fournisseur/.test(normalized))) {
    return {
      kind: 'invoice', title: 'Facture ou justificatif dÃ©tectÃ©',
      summary: 'Le document semble contenir des informations de facturation. SAMA SCAN peut extraire les articles, contrÃ´ler les calculs et signaler les incohÃ©rences.',
      suggestions: ['VÃ©rifier le nom du vendeur et du client.', 'ContrÃ´ler la date et le numÃ©ro de facture.', 'Comparer le total avec le dÃ©tail des articles.', 'VÃ©rifier les Ã©ventuelles remises et taxes indiquÃ©es.', 'Valider les informations avant toute saisie comptable.'],
      amounts, dates, confidence: 'Ã‰levÃ©',
    }
  }
  if (/emploi du temps|planning des cours|horaire|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche/.test(normalized) && (/\b\d{1,2}\s?h\b|\b\d{1,2}:\d{2}\b/.test(normalized))) {
    return {
      kind: 'timetable', title: 'Emploi du temps dÃ©tectÃ©',
      summary: 'Le document ressemble Ã  un emploi du temps. SAMA SCAN peut organiser les horaires et proposer un programme de rÃ©vision adaptÃ©.',
      suggestions: ['Identifier les jours, les matiÃ¨res et les horaires.', 'RepÃ©rer les chevauchements et les crÃ©neaux libres.', 'PrÃ©voir des sÃ©ances de rÃ©vision aprÃ¨s les cours.', 'RÃ©server du temps pour les exercices et les devoirs.', 'Conserver des pauses et un temps de repos.'],
      amounts, dates, confidence: 'Ã‰levÃ©',
    }
  }
  if (/exercice|application|travail a faire|probleme|calculer|determiner|question 1|question nÂ°/.test(normalized)) {
    return {
      kind: 'exercise', title: 'Exercice ou devoir dÃ©tectÃ©',
      summary: 'Le document semble contenir un exercice ou un devoir. SAMA SCAN peut identifier les consignes, expliquer la mÃ©thode et vÃ©rifier les calculs.',
      suggestions: ['RepÃ©rer les verbes de consigne.', 'Lister les donnÃ©es et les informations utiles.', 'Identifier les notions et formules Ã  utiliser.', 'RÃ©soudre les questions Ã©tape par Ã©tape.', 'VÃ©rifier les calculs et rÃ©diger une conclusion.'],
      amounts, dates, confidence: 'Ã‰levÃ©',
    }
  }
  if (/chapitre|cours|definition|introduction|conclusion|objectif|notion|principe|theorie/.test(normalized)) {
    return {
      kind: 'course', title: 'Cours ou support pÃ©dagogique dÃ©tectÃ©',
      summary: 'Le document semble Ãªtre un support pÃ©dagogique. SAMA SCAN peut organiser les notions, produire une fiche de rÃ©vision et proposer des questions.',
      suggestions: ['RepÃ©rer le thÃ¨me et les objectifs du cours.', 'Identifier les dÃ©finitions et notions essentielles.', 'Organiser les idÃ©es dans un plan logique.', 'CrÃ©er une fiche de rÃ©vision.', 'Tester les connaissances avec des questions.'],
      amounts, dates, confidence: 'Moyen',
    }
  }
  if (commercialKeywords) {
    return {
      kind: 'commercial', title: 'Document commercial ou publicitaire dÃ©tectÃ©',
      summary: 'Le document semble prÃ©senter une offre, un produit ou un service. SAMA SCAN peut extraire les informations commerciales et repÃ©rer les affirmations Ã  vÃ©rifier.',
      suggestions: ['Identifier le produit ou le service prÃ©sentÃ©.', 'Relever les prix, promotions et conditions.', 'VÃ©rifier les coordonnÃ©es et rÃ©fÃ©rences.', 'Distinguer les faits des arguments publicitaires.', 'Examiner les Ã©ventuelles promesses non justifiÃ©es.'],
      amounts, dates, confidence: 'Moyen',
    }
  }
  return {
    kind: 'other', title: 'Document Ã  examiner',
    summary: 'Le texte a Ã©tÃ© extrait. Sa catÃ©gorie ne peut pas encore Ãªtre dÃ©terminÃ©e avec suffisamment de certitude. SAMA IA rÃ©alisera une analyse plus approfondie.',
    suggestions: ['Relire le texte et corriger les erreurs OCR.', 'RepÃ©rer les noms, dates, montants et rÃ©fÃ©rences.', 'Identifier les informations importantes.', 'VÃ©rifier les Ã©ventuelles Ã©chÃ©ances et actions Ã  retenir.'],
    amounts, dates, confidence: 'Faible',
  }
}

function getKindIcon(kind: DocumentKind) {
  switch (kind) {
    case 'invoice': return Receipt
    case 'timetable': return CalendarDays
    case 'course': return BookOpen
    case 'exercise': return ClipboardCheck
    case 'forever':
    case 'commercial': return ShoppingBag
    default: return FileSearch
  }
}

function inlineMarkdown(text: string) {
  const normalized = text.replace(/\\([#*_`])/g, '$1')
  return normalized.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>
    if (part.startsWith('*') && part.endsWith('*')) return <em key={i}>{part.slice(1, -1)}</em>
    if (part.startsWith('`') && part.endsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>
    return <Fragment key={i}>{part}</Fragment>
  })
}

function splitReport(content: string): ReportSection[] {
  const lines = content.replace(/\r\n/g, '\n').replace(/\\([#*_`])/g, '$1').split('\n')
  const sections: ReportSection[] = []
  let current: ReportSection = { title: 'SynthÃ¨se de lâ€™analyse', lines: [], tone: 'normal' }
  const push = () => {
    if (current.lines.some((line) => line.trim())) sections.push(current)
  }
  for (const raw of lines) {
    const line = raw.trim().replace(/^\s*>\s?/, '')
    if (!line) continue
    const heading = line.match(/^#{1,4}\s+(.+)$/) || line.match(/^\*\*(.{3,90})\*\*:?\s*$/)
    if (heading) {
      push()
      const title = heading[1].replace(/\*\*/g, '').replace(/:$/, '').trim()
      const key = title.toLowerCase()
      const tone: ReportSection['tone'] =
        /alerte|risque|erreur|incoher|attention|limite|manquant|a verifier/.test(key) ? 'warning' :
        /recommand|action|priorite|prochaine etape|a faire|plan/.test(key) ? 'action' :
        /point fort|element confirme|constat positif|conforme/.test(key) ? 'success' : 'normal'
      current = { title, lines: [], tone }
    } else {
      current.lines.push(line)
    }
  }
  push()
  return sections.length ? sections : [{ title: 'Rapport de SAMA IA', lines: [content], tone: 'normal' }]
}

function ReportLine({ line }: { line: string }) {
  const bullet = line.match(/^[-*â€¢]\s+(.+)$/)
  const numbered = line.match(/^(\d+)[.)]\s+(.+)$/)
  if (bullet) return <div className="scan-report-bullet"><span /> <p>{inlineMarkdown(bullet[1])}</p></div>
  if (numbered) return <div className="scan-report-number"><b>{numbered[1].padStart(2, '0')}</b><p>{inlineMarkdown(numbered[2])}</p></div>
  return <p className="scan-report-paragraph">{inlineMarkdown(line)}</p>
}

function ReportView({ content }: { content: string }) {
  const sections = splitReport(content)
  return (
    <div className="scan-report-sections">
      {sections.map((section, index) => {
        const Icon = section.tone === 'warning' ? AlertTriangle : section.tone === 'action' ? ListChecks : section.tone === 'success' ? CheckCircle2 : FileText
        return (
          <article className={`scan-report-section tone-${section.tone}`} key={`${section.title}-${index}`}>
            <div className="scan-report-section-title"><span><Icon size={17} /></span><h3>{section.title}</h3></div>
            <div className="scan-report-section-body">{section.lines.map((line, i) => <ReportLine key={i} line={line} />)}</div>
          </article>
        )
      })}
    </div>
  )
}

function SamaScan() {
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [extractedText, setExtractedText] = useState('')
  const [analysis, setAnalysis] = useState<DocumentAnalysis | null>(null)
  const [aiAnalysis, setAiAnalysis] = useState('')
  const [aiModel, setAiModel] = useState('')
  const [aiError, setAiError] = useState('')
  const [loading, setLoading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [textModified, setTextModified] = useState(false)

  function handleFileChange(selectedFile?: File) {
    if (!selectedFile) return
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(selectedFile.type)) {
      setError('Format non pris en charge. Choisis une image JPG, PNG, WebP ou un PDF.')
      return
    }
    if (selectedFile.size > 15 * 1024 * 1024) {
      setError('Le fichier est trop volumineux. La limite est de 15 Mo.')
      return
    }
    if (preview) URL.revokeObjectURL(preview)
    setFile(selectedFile)
    setExtractedText('')
    setAnalysis(null)
    setAiAnalysis('')
    setAiModel('')
    setAiError('')
    setError('')
    setProgress(0)
    setTextModified(false)
    setStatus('Document prÃªt Ã  Ãªtre analysÃ©.')
    setPreview(selectedFile.type.startsWith('image/') ? URL.createObjectURL(selectedFile) : '')
  }

  async function extractPdfText(selectedFile: File): Promise<string> {
    const bytes = await selectedFile.arrayBuffer()
    const pdf = await pdfjsLib.getDocument({ data: bytes }).promise
    const pageTexts: string[] = []
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      setStatus(`Lecture de la page ${pageNumber} sur ${pdf.numPages}...`)
      const page = await pdf.getPage(pageNumber)
      const content = await page.getTextContent()
      pageTexts.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '))
    }
    const fullText = pageTexts.join('\n\n').trim()
    if (fullText.length > 20) return fullText
    setStatus('PDF numÃ©risÃ© dÃ©tectÃ©. Reconnaissance de la premiÃ¨re page...')
    const firstPage = await pdf.getPage(1)
    const viewport = firstPage.getViewport({ scale: 2 })
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Impossible de prÃ©parer la page PDF pour la reconnaissance.')
    await firstPage.render({ canvas, canvasContext: context, viewport }).promise
    return recognizeImage(canvas)
  }

  async function recognizeImage(image: File | HTMLCanvasElement): Promise<string> {
    setStatus('Chargement du moteur de reconnaissance en franÃ§ais...')
    const worker = await createWorker('fra+eng', 1, {
      logger: (message) => {
        if (message.status) setStatus(message.status)
        if (typeof message.progress === 'number') setProgress(Math.round(message.progress * 100))
      },
    })
    try {
      setStatus('Lecture du document...')
      const result = await worker.recognize(image)
      return cleanOcrText(result.data.text)
    } finally {
      await worker.terminate()
    }
  }

  async function requestAiAnalysis(text: string) {
    setStatus('Transmission du texte Ã  SAMA IA pour analyse professionnelle...')
    setAiError('')
    setAiAnalysis('')
    setAiModel('')
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 90000)
    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: text.slice(0, 60000),
          catalog: foreverCatalog,
          catalogDate: FOREVER_CATALOG_DATE,
          catalogRegion: FOREVER_CATALOG_REGION,
        }),
        signal: controller.signal,
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.diagnostic || result.error || `Erreur du serveur (${response.status}).`)
      if (typeof result.analysis !== 'string' || !result.analysis.trim()) throw new Error('Le serveur a rÃ©pondu, mais aucune analyse exploitable nâ€™a Ã©tÃ© reÃ§ue.')
      setAiAnalysis(result.analysis)
      setAiModel(result.model || 'Gemini')
      setStatus('Analyse intelligente terminÃ©e.')
    } finally {
      window.clearTimeout(timeout)
    }
  }

  async function analyzeDocument() {
    if (!file) return
    setLoading(true); setError(''); setAiError(''); setAiAnalysis(''); setAiModel('')
    setProgress(0); setAnalysis(null); setExtractedText(''); setTextModified(false)
    try {
      const text = file.type === 'application/pdf' ? await extractPdfText(file) : await recognizeImage(file)
      if (!text.trim()) throw new Error('Aucun texte lisible dÃ©tectÃ©. Essaie avec une image plus nette.')
      setExtractedText(text)
      setAnalysis(classifyDocument(text))
      setProgress(85)
      try {
        await requestAiAnalysis(text)
      } catch (failure) {
        console.error('Erreur SAMA SCAN Gemini :', failure)
        setAiError(failure instanceof Error ? (failure.name === 'AbortError' ? 'Le dÃ©lai de rÃ©ponse de SAMA IA a Ã©tÃ© dÃ©passÃ©. Le texte extrait reste disponible.' : failure.message) : 'SAMA IA est temporairement indisponible. Le rÃ©sultat local reste accessible.')
        setStatus('Extraction terminÃ©e. Analyse locale disponible.')
      }
      setProgress(100)
    } catch (caught) {
      console.error('Erreur SAMA SCAN :', caught)
      setError(caught instanceof Error ? caught.message : 'Une erreur est survenue pendant la lecture du document.')
      setStatus('')
    } finally {
      setLoading(false)
    }
  }

  function updateExtractedText(value: string) {
    setExtractedText(value)
    setAnalysis(value.trim() ? classifyDocument(value) : null)
    setAiAnalysis(''); setAiModel(''); setTextModified(true)
    setAiError(value.trim() ? 'Le texte a Ã©tÃ© modifiÃ©. Relance lâ€™analyse pour actualiser le rapport de SAMA IA.' : '')
  }

  async function reanalyzeEditedText() {
    if (!extractedText.trim()) { setAiError('Le texte est vide. Ajoute du contenu avant de lancer lâ€™analyse.'); return }
    setLoading(true); setError(''); setAiError('')
    setAnalysis(classifyDocument(extractedText))
    try { await requestAiAnalysis(extractedText); setTextModified(false) }
    catch (caught) {
      console.error('Erreur de rÃ©analyse SAMA SCAN :', caught)
      setAiError(caught instanceof Error ? (caught.name === 'AbortError' ? 'Le dÃ©lai de rÃ©ponse a Ã©tÃ© dÃ©passÃ©. RÃ©essaie dans quelques instants.' : caught.message) : 'Impossible de relancer lâ€™analyse intelligente.')
    } finally { setLoading(false) }
  }

  function clearDocument() {
    if (preview) URL.revokeObjectURL(preview)
    setFile(null); setPreview(''); setExtractedText(''); setAnalysis(null)
    setAiAnalysis(''); setAiModel(''); setAiError(''); setError(''); setStatus('')
    setProgress(0); setTextModified(false)
  }

  async function copyText() {
    try { await navigator.clipboard.writeText(extractedText); setStatus('Texte copiÃ© dans le presse-papiers.') }
    catch { setError('La copie automatique nâ€™est pas disponible sur cet appareil.') }
  }

  const KindIcon = analysis ? getKindIcon(analysis.kind) : FileSearch

  return (
    <section className="sama-scan">
      <header className="scan-heading">
        <div className="scan-heading-icon"><ScanLine size={25} /></div>
        <div><span className="eyebrow">INTELLIGENCE DOCUMENTAIRE</span><h1>SAMA SCAN</h1><p>Scanne tes documents, extrais les informations et transforme-les en analyses et actions utiles.</p></div>
      </header>

      <section className="scan-upload-card">
        <div className="scan-upload-title"><div><span className="eyebrow">NOUVELLE ANALYSE</span><h2>Importer un document</h2></div><FileText size={24} /></div>
        {!file ? (
          <label className="scan-dropzone">
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" capture="environment" onChange={(event) => handleFileChange(event.target.files?.[0])} />
            <span className="scan-upload-icon"><Upload size={28} /></span>
            <strong>Choisir un document ou prendre une photo</strong>
            <span>PDF, JPG, PNG ou WebP Â· 15 Mo maximum</span>
            <span className="scan-upload-button">SÃ©lectionner un fichier</span>
          </label>
        ) : (
          <div className="scan-selected-file">
            {preview ? <img src={preview} alt="AperÃ§u du document importÃ©" /> : <div className="scan-pdf-preview"><FileText size={34} /><span>DOCUMENT PDF</span></div>}
            <div className="scan-file-info"><strong>{file.name}</strong><span>{(file.size / 1024 / 1024).toFixed(2)} Mo</span><span>{file.type === 'application/pdf' ? 'Document PDF' : 'Image'}</span></div>
            <button className="scan-icon-button" onClick={clearDocument} aria-label="Retirer le document" disabled={loading}><X size={19} /></button>
          </div>
        )}
        {file && <button className="scan-primary-button" onClick={analyzeDocument} disabled={loading}>{loading ? <><LoaderCircle className="scan-spinner" size={19} /> Analyse en cours...</> : <><Sparkles size={19} /> Analyser avec SAMA IA</>}</button>}
        {loading && <div className="scan-progress"><div className="scan-progress-top"><span>{status || 'PrÃ©paration...'}</span><strong>{progress}%</strong></div><div className="scan-progress-track"><div style={{ width: `${progress}%` }} /></div><small>La reconnaissance du document et son analyse intelligente peuvent prendre quelques instants.</small></div>}
        {error && <div className="scan-error"><AlertCircle size={17} />{error}</div>}
      </section>

      {analysis && (
        <section className="scan-local-overview">
          <div className="scan-overview-top"><div className="scan-result-icon"><KindIcon size={22} /></div><div className="scan-overview-copy"><span className="eyebrow">IDENTIFICATION DU DOCUMENT</span><h2>{analysis.title}</h2><p>{analysis.summary}</p></div><span className={`scan-confidence confidence-${analysis.confidence.toLowerCase()}`}>{analysis.confidence}</span></div>
          <div className="scan-overview-metrics">
            <article><span>Montants repÃ©rÃ©s</span><strong>{analysis.amounts.length}</strong><small>Dans le texte OCR</small></article>
            <article><span>Dates repÃ©rÃ©es</span><strong>{analysis.dates.length}</strong><small>Dans le texte OCR</small></article>
            <article><span>Type dÃ©tectÃ©</span><strong className="scan-kind-value">{analysis.kind === 'forever' ? 'Forever' : analysis.kind === 'invoice' ? 'Facture' : analysis.kind === 'timetable' ? 'Planning' : analysis.kind === 'course' ? 'Cours' : analysis.kind === 'exercise' ? 'Exercice' : analysis.kind === 'commercial' ? 'Commercial' : 'Autre'}</strong><small>Classification locale</small></article>
          </div>
          {(analysis.amounts.length > 0 || analysis.dates.length > 0) && <div className="scan-detected-values">
            {analysis.amounts.length > 0 && <div><h3>Montants reconnus</h3><div className="scan-tags">{analysis.amounts.map((v, i) => <span key={`${v}-${i}`}>{v.trim()}</span>)}</div></div>}
            {analysis.dates.length > 0 && <div><h3>Dates reconnues</h3><div className="scan-tags">{analysis.dates.map((v, i) => <span key={`${v}-${i}`}>{v}</span>)}</div></div>}
          </div>}
          <details className="scan-details"><summary><span><Lightbulb size={17} /> Guide de vÃ©rification</span><ChevronDown size={18} /></summary><div className="scan-details-content">{analysis.suggestions.map((s, i) => <div className="scan-suggestion" key={s}><b>{String(i + 1).padStart(2, '0')}</b><p>{s}</p></div>)}</div></details>
          {analysis.kind === 'invoice' && <div className="scan-caution"><AlertTriangle size={17} /><p>Les montants reconnus par OCR peuvent contenir des erreurs. Aucune vente ou dÃ©pense n'a Ã©tÃ© enregistrÃ©e.</p></div>}
          {analysis.kind === 'forever' && <div className="scan-caution"><AlertTriangle size={17} /><p>Les rÃ©fÃ©rences et tarifs du catalogue sont historiques. Les caractÃ©ristiques et allÃ©gations de santÃ© doivent Ãªtre vÃ©rifiÃ©es auprÃ¨s de sources officielles.</p></div>}
        </section>
      )}

      {aiAnalysis && (
        <section className="scan-ai-report">
          <div className="scan-ai-report-heading"><div className="scan-ai-icon"><Sparkles size={22} /></div><div><span className="eyebrow">RAPPORT INTELLIGENT</span><h2>Les conclusions de SAMA IA</h2><p>{aiModel ? `Analyse rÃ©alisÃ©e avec ${aiModel}` : 'Analyse terminÃ©e'}</p></div><span className="scan-report-status"><CheckCircle2 size={14} /> TerminÃ©</span></div>
          <div className="scan-report-intro"><span>Ã€ RETENIR</span><p>Les Ã©lÃ©ments ci-dessous sont organisÃ©s Ã  partir du rapport gÃ©nÃ©rÃ©. VÃ©rifie les donnÃ©es importantes sur le document original.</p></div>
          <ReportView content={aiAnalysis} />
          <details className="scan-details scan-full-report"><summary><span><FileText size={17} /> Consulter le rapport intÃ©gral</span><ChevronDown size={18} /></summary><div className="scan-raw-report">{aiAnalysis}</div></details>
          <div className="scan-caution"><AlertTriangle size={17} /><p>Une analyse gÃ©nÃ©rÃ©e par IA peut comporter des erreurs. VÃ©rifie les informations importantes avant toute dÃ©cision ou saisie comptable.</p></div>
          <div className="scan-caution scan-caution-neutral"><AlertCircle size={17} /><p>Les tarifs du catalogue Forever correspondent Ã  la grille historique de {FOREVER_CATALOG_DATE} pour {FOREVER_CATALOG_REGION}. Ils ne confirment pas les tarifs actuellement en vigueur.</p></div>
        </section>
      )}

      {aiError && <div className="scan-warning"><AlertTriangle size={17} /><span>Analyse intelligente : {aiError} L'extraction du document et la premiÃ¨re lecture restent disponibles.</span></div>}

      {extractedText && (
        <section className="scan-text-card">
          <details className="scan-details scan-ocr-details">
            <summary><span><FileSearch size={17} /> Texte reconnu et correction OCR</span><ChevronDown size={18} /></summary>
            <div className="scan-ocr-content">
              <div className="scan-text-toolbar"><p>Corrige les erreurs de lecture avant de relancer l'analyse.</p><button className="scan-secondary-button" onClick={copyText}><Copy size={15} /> Copier</button></div>
              <textarea value={extractedText} onChange={(event) => updateExtractedText(event.target.value)} rows={12} aria-label="Texte reconnu, modifiable" />
              <button className="scan-primary-button" onClick={reanalyzeEditedText} disabled={loading || !extractedText.trim()}>{loading ? <><LoaderCircle className="scan-spinner" size={19} /> Analyse en cours...</> : <><Sparkles size={18} /> {textModified ? 'Analyser le texte corrigÃ©' : 'Relancer lâ€™analyse intelligente'}</>}</button>
            </div>
          </details>
        </section>
      )}

      {!file && !analysis && (
        <section className="scan-capabilities"><div className="scan-section-heading"><span className="eyebrow">UN ASSISTANT POLYVALENT</span><h2>Ce que SAMA SCAN peut analyser</h2></div><div className="scan-capability-grid">
          <article><Receipt size={22} /><h3>Factures et reÃ§us</h3><p>ContrÃ´le des montants, des articles et des informations de facturation.</p></article>
          <article><CalendarDays size={22} /><h3>Emplois du temps</h3><p>Organisation des horaires, rÃ©visions et Ã©chÃ©ances.</p></article>
          <article><BookOpen size={22} /><h3>Cours et leÃ§ons</h3><p>Explications, synthÃ¨ses et accompagnement des rÃ©visions.</p></article>
          <article><ClipboardCheck size={22} /><h3>Exercices et devoirs</h3><p>MÃ©thodes de rÃ©solution et accompagnement pÃ©dagogique.</p></article>
          <article><ShoppingBag size={22} /><h3>Produits Forever</h3><p>Identification des produits, rÃ©fÃ©rences, CC et prix du catalogue.</p></article>
          <article><FileSearch size={22} /><h3>Documents commerciaux</h3><p>Analyse des offres, conditions, informations et arguments publicitaires.</p></article>
        </div></section>
      )}

      {status && !loading && <p className="scan-status"><RotateCcw size={14} />{status}</p>}
      <div className="scan-privacy"><ImageIcon size={17} /><p>La reconnaissance OCR est effectuÃ©e dans ton navigateur. Pour l'analyse intelligente, le texte extrait est transmis Ã  ton serveur SAMA FBO puis Ã  Gemini. Le fichier original n'est pas envoyÃ© par cette fonction. Aucune opÃ©ration comptable n'est crÃ©Ã©e automatiquement. Les tarifs Forever proviennent du catalogue historique {FOREVER_CATALOG_DATE} pour la rÃ©gion {FOREVER_CATALOG_REGION}. VÃ©rifie toujours les tarifs actuels avant une vente.</p></div>
    </section>
  )
}

export default SamaScan

