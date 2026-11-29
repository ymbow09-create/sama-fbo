
import { useState, Fragment } from 'react'
import { createWorker } from 'tesseract.js'
import * as pdfjsLib from 'pdfjs-dist'
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import {
  ScanLine,
  Upload,
  FileText,
  Image as ImageIcon,
  LoaderCircle,
  X,
  Copy,
  RotateCcw,
  ClipboardCheck,
  BookOpen,
  CalendarDays,
  Receipt,
  FileSearch,
  Sparkles,
  AlertTriangle,
  ShoppingBag,
} from 'lucide-react'
import {
  foreverCatalog,
  FOREVER_CATALOG_DATE,
  FOREVER_CATALOG_REGION,
} from '../data/foreverCatalog'
import './SamaScan.css'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker

type DocumentKind =
  | 'invoice'
  | 'timetable'
  | 'course'
  | 'exercise'
  | 'forever'
  | 'commercial'
  | 'other'

type DocumentAnalysis = {
  kind: DocumentKind
  title: string
  summary: string
  suggestions: string[]
  amounts: string[]
  dates: string[]
  confidence: 'Élevé' | 'Moyen' | 'Faible'
}

const API_URL =
  window.location.hostname === 'localhost' ||
  window.location.hostname === '127.0.0.1'
    ? 'http://127.0.0.1:3001/api/scan'
    : 'https://sama-fbo.onrender.com/api/scan'

function classifyDocument(text: string): DocumentAnalysis {
  const normalized = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

  const amounts =
    text.match(/\d[\d\s.,]*\s?(?:fcfa|f cfa|cfa|xof|€|\$)/gi) || []

  const dates =
    text.match(/\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2})\b/g) || []

  const foreverNames = foreverCatalog
    .map((product) => product.name.toLowerCase().trim())
    .filter((name) => name.length > 3)

  const matchedForeverProduct = foreverNames.some((name) =>
    normalized.includes(
      name.normalize('NFD').replace(/[\u0300-\u036f]/g, ''),
    ),
  )

  const foreverKeywords =
    /forever living|forever products|aloe berry|aloe vera|forever aloe|forever.*nectar|fbo|pfc|century|cc produit|code produit/.test(
      normalized,
    )

  const commercialKeywords =
    /publicite|promotion|offre speciale|prix client|prix distributeur|produit|catalogue|prospectus|commandez|commander|livraison|contactez|presentation commerciale/.test(
      normalized,
    )

  if (
    matchedForeverProduct ||
    (foreverKeywords && /aloe|forever|nectar|produit/.test(normalized))
  ) {
    return {
      kind: 'forever',
      title: 'Document produit Forever identifié',
      summary:
        'Le document semble concerner un produit Forever Living Products. SAMA SCAN peut comparer les références avec le catalogue disponible, repérer les prix et examiner les arguments commerciaux. Les informations non confirmées seront signalées.',
      suggestions: [
        'Vérifier le nom exact et le code du produit dans le catalogue.',
        'Comparer les CC et les différents prix disponibles.',
        'Distinguer les caractéristiques du produit des affirmations publicitaires.',
        'Repérer les éventuelles allégations médicales à vérifier.',
        'Confirmer le tarif actuel auprès de la centrale locale avant une vente.',
      ],
      amounts,
      dates,
      confidence: matchedForeverProduct ? 'Élevé' : 'Moyen',
    }
  }

  if (
    /facture|invoice|recu|receipt|ticket de caisse|montant total|total a payer/.test(
      normalized,
    ) &&
    (amounts.length > 0 ||
      /total|client|vendeur|fournisseur/.test(normalized))
  ) {
    return {
      kind: 'invoice',
      title: 'Facture ou justificatif détecté',
      summary:
        'Le document semble contenir des informations de facturation. SAMA SCAN peut extraire les articles, contrôler les calculs et signaler les incohérences.',
      suggestions: [
        'Vérifier le nom du vendeur et du client.',
        'Contrôler la date et le numéro de facture.',
        'Comparer le total avec le détail des articles.',
        'Vérifier les éventuelles remises et taxes indiquées.',
        'Valider les informations avant toute saisie comptable.',
      ],
      amounts,
      dates,
      confidence: 'Élevé',
    }
  }

  if (
    /emploi du temps|planning des cours|horaire|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche/.test(
      normalized,
    ) &&
    (/\b\d{1,2}\s?h\b|\b\d{1,2}:\d{2}\b/.test(normalized))
  ) {
    return {
      kind: 'timetable',
      title: 'Emploi du temps détecté',
      summary:
        'Le document ressemble à un emploi du temps. SAMA SCAN peut organiser les horaires et proposer un programme de révision adapté.',
      suggestions: [
        'Identifier les jours, les matières et les horaires.',
        'Repérer les chevauchements et les créneaux libres.',
        'Prévoir des séances de révision après les cours.',
        'Réserver du temps pour les exercices et les devoirs.',
        'Conserver des pauses et un temps de repos.',
      ],
      amounts,
      dates,
      confidence: 'Élevé',
    }
  }

  if (
    /exercice|application|travail a faire|probleme|calculer|determiner|question 1|question n°/.test(
      normalized,
    )
  ) {
    return {
      kind: 'exercise',
      title: 'Exercice ou devoir détecté',
      summary:
        'Le document semble contenir un exercice ou un devoir. SAMA SCAN peut identifier les consignes, expliquer la méthode et vérifier les calculs.',
      suggestions: [
        'Repérer les verbes de consigne.',
        'Lister les données et les informations utiles.',
        'Identifier les notions et formules à utiliser.',
        'Résoudre les questions étape par étape.',
        'Vérifier les calculs et rédiger une conclusion.',
      ],
      amounts,
      dates,
      confidence: 'Élevé',
    }
  }

  if (
    /chapitre|cours|definition|introduction|conclusion|objectif|notion|principe|theorie/.test(
      normalized,
    )
  ) {
    return {
      kind: 'course',
      title: 'Cours ou support pédagogique détecté',
      summary:
        'Le document semble être un support pédagogique. SAMA SCAN peut organiser les notions, produire une fiche de révision et proposer des questions.',
      suggestions: [
        'Repérer le thème et les objectifs du cours.',
        'Identifier les définitions et notions essentielles.',
        'Organiser les idées dans un plan logique.',
        'Créer une fiche de révision.',
        'Tester les connaissances avec des questions.',
      ],
      amounts,
      dates,
      confidence: 'Moyen',
    }
  }

  if (commercialKeywords) {
    return {
      kind: 'commercial',
      title: 'Document commercial ou publicitaire détecté',
      summary:
        'Le document semble présenter une offre, un produit ou un service. SAMA SCAN peut extraire les informations commerciales et repérer les affirmations à vérifier.',
      suggestions: [
        'Identifier le produit ou le service présenté.',
        'Relever les prix, promotions et conditions.',
        'Vérifier les coordonnées et références.',
        'Distinguer les faits des arguments publicitaires.',
        'Examiner les éventuelles promesses non justifiées.',
      ],
      amounts,
      dates,
      confidence: 'Moyen',
    }
  }

  return {
    kind: 'other',
    title: 'Document à examiner',
    summary:
      'Le texte a été extrait. Sa catégorie ne peut pas encore être déterminée avec suffisamment de certitude. SAMA IA réalisera une analyse plus approfondie.',
    suggestions: [
      'Relire le texte et corriger les erreurs OCR.',
      'Repérer les noms, dates, montants et références.',
      'Identifier les informations importantes.',
      'Vérifier les éventuelles échéances et actions à retenir.',
    ],
    amounts,
    dates,
    confidence: 'Faible',
  }
}

function getKindIcon(kind: DocumentKind) {
  switch (kind) {
    case 'invoice':
      return Receipt
    case 'timetable':
      return CalendarDays
    case 'course':
      return BookOpen
    case 'exercise':
      return ClipboardCheck
    case 'forever':
      return ShoppingBag
    case 'commercial':
      return ShoppingBag
    default:
      return FileSearch
  }
}

function renderInlineMarkdown(text: string) {
  const normalized = text.replace(/\\([#*_`])/g, '$1')
  const parts = normalized.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g)

  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={index}>{part.slice(2, -2)}</strong>
    }

    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={index}>{part.slice(1, -1)}</em>
    }

    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={index}>{part.slice(1, -1)}</code>
    }

    return <Fragment key={index}>{part}</Fragment>
  })
}

function MarkdownReport({ content }: { content: string }) {
  const normalized = content
    .replace(/\\([#*_`])/g, '$1')
    .replace(/\r\n/g, '\n')
    .replace(/^(\d+)\*\*(Priorité[^*]+)\*\*/gim, '$1. **$2**')
    .replace(/^\s*>\s?/gm, '')

  const lines = normalized.split('\n')

  return (
    <div className="scan-markdown-report">
      {lines.map((line, index) => {
        const trimmed = line.trim()

        if (!trimmed) {
          return <div key={index} className="scan-md-space" />
        }

        const heading = trimmed.match(/^(#{1,4})\s+(.+)$/)

        if (heading) {
          const level = heading[1].length
          const headingContent = renderInlineMarkdown(heading[2])

          if (level === 1) return <h2 key={index}>{headingContent}</h2>
          if (level === 2) return <h3 key={index}>{headingContent}</h3>
          return <h4 key={index}>{headingContent}</h4>
        }

        const bullet = trimmed.match(/^[-*•]\s+(.+)$/)

        if (bullet) {
          return (
            <div className="scan-md-list-item" key={index}>
              <span className="scan-md-bullet" />
              <span>{renderInlineMarkdown(bullet[1])}</span>
            </div>
          )
        }

        const numbered = trimmed.match(/^(\d+)[.)]\s+(.+)$/)

        if (numbered) {
          return (
            <div className="scan-md-numbered" key={index}>
              <span className="scan-md-number">{numbered[1]}</span>
              <span>{renderInlineMarkdown(numbered[2])}</span>
            </div>
          )
        }

        return <p key={index}>{renderInlineMarkdown(trimmed)}</p>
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

    if (
      ![
        'application/pdf',
        'image/jpeg',
        'image/png',
        'image/webp',
      ].includes(selectedFile.type)
    ) {
      setError(
        'Format non pris en charge. Choisis une image JPG, PNG, WebP ou un PDF.',
      )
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
    setStatus('Document prêt à être analysé.')

    if (selectedFile.type.startsWith('image/')) {
      setPreview(URL.createObjectURL(selectedFile))
    } else {
      setPreview('')
    }
  }

  async function extractPdfText(selectedFile: File): Promise<string> {
    const bytes = await selectedFile.arrayBuffer()
    const pdf = await pdfjsLib.getDocument({ data: bytes }).promise
    const pageTexts: string[] = []

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      setStatus(`Lecture de la page ${pageNumber} sur ${pdf.numPages}...`)

      const page = await pdf.getPage(pageNumber)
      const content = await page.getTextContent()

      const pageText = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')

      pageTexts.push(pageText)
    }

    const fullText = pageTexts.join('\n\n').trim()

    if (fullText.length > 20) return fullText

    setStatus('PDF numérisé détecté. Reconnaissance de la première page...')

    const firstPage = await pdf.getPage(1)
    const viewport = firstPage.getViewport({ scale: 2 })
    const canvas = document.createElement('canvas')

    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)

    const context = canvas.getContext('2d')

    if (!context) {
      throw new Error(
        'Impossible de préparer la page PDF pour la reconnaissance.',
      )
    }

    await firstPage.render({
      canvas,
      canvasContext: context,
      viewport,
    }).promise

    return recognizeImage(canvas)
  }

  async function recognizeImage(
    image: File | HTMLCanvasElement,
  ): Promise<string> {
    setStatus('Chargement du moteur de reconnaissance en français...')

    const worker = await createWorker('fra+eng', 1, {
      logger: (message) => {
        if (message.status) setStatus(message.status)

        if (typeof message.progress === 'number') {
          setProgress(Math.round(message.progress * 100))
        }
      },
    })

    try {
      setStatus('Lecture du document...')
      const result = await worker.recognize(image)
      return result.data.text.trim()
    } finally {
      await worker.terminate()
    }
  }

  async function requestAiAnalysis(text: string) {
    setStatus('Transmission du texte à SAMA IA pour analyse professionnelle...')
    setAiError('')
    setAiAnalysis('')
    setAiModel('')

    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 90000)

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text: text.slice(0, 60000),
          catalog: foreverCatalog,
          catalogDate: FOREVER_CATALOG_DATE,
          catalogRegion: FOREVER_CATALOG_REGION,
        }),
        signal: controller.signal,
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(
          result.diagnostic ||
            result.error ||
            `Erreur du serveur (${response.status}).`,
        )
      }

      if (
        typeof result.analysis !== 'string' ||
        !result.analysis.trim()
      ) {
        throw new Error(
          'Le serveur a répondu, mais aucune analyse exploitable n’a été reçue.',
        )
      }

      setAiAnalysis(result.analysis)
      setAiModel(result.model || 'Gemini')
      setStatus('Analyse intelligente terminée.')
    } finally {
      window.clearTimeout(timeout)
    }
  }

  async function analyzeDocument() {
    if (!file) return

    setLoading(true)
    setError('')
    setAiError('')
    setAiAnalysis('')
    setAiModel('')
    setProgress(0)
    setAnalysis(null)
    setExtractedText('')
    setTextModified(false)

    try {
      let text = ''

      if (file.type === 'application/pdf') {
        text = await extractPdfText(file)
      } else {
        text = await recognizeImage(file)
      }

      if (!text.trim()) {
        throw new Error(
          'Aucun texte lisible détecté. Essaie avec une image plus nette.',
        )
      }

      setExtractedText(text)
      setAnalysis(classifyDocument(text))
      setProgress(85)

      try {
        await requestAiAnalysis(text)
      } catch (aiFailure) {
        console.error('Erreur SAMA SCAN Gemini :', aiFailure)

        setAiError(
          aiFailure instanceof Error
            ? aiFailure.name === 'AbortError'
              ? 'Le délai de réponse de SAMA IA a été dépassé. Le texte extrait reste disponible.'
              : aiFailure.message
            : 'SAMA IA est temporairement indisponible. Le résultat local reste accessible.',
        )

        setStatus('Extraction terminée. Analyse locale disponible.')
      }

      setProgress(100)
    } catch (caught) {
      console.error('Erreur SAMA SCAN :', caught)

      setError(
        caught instanceof Error
          ? caught.message
          : 'Une erreur est survenue pendant la lecture du document.',
      )

      setStatus('')
    } finally {
      setLoading(false)
    }
  }

  function updateExtractedText(value: string) {
    setExtractedText(value)
    setAnalysis(value.trim() ? classifyDocument(value) : null)
    setAiAnalysis('')
    setAiModel('')
    setTextModified(true)

    setAiError(
      value.trim()
        ? 'Le texte a été modifié. Relance l’analyse pour actualiser le rapport de SAMA IA.'
        : '',
    )
  }

  async function reanalyzeEditedText() {
    if (!extractedText.trim()) {
      setAiError(
        'Le texte est vide. Ajoute du contenu avant de lancer l’analyse.',
      )
      return
    }

    setLoading(true)
    setError('')
    setAiError('')
    setAnalysis(classifyDocument(extractedText))

    try {
      await requestAiAnalysis(extractedText)
      setTextModified(false)
    } catch (caught) {
      console.error('Erreur de réanalyse SAMA SCAN :', caught)

      setAiError(
        caught instanceof Error
          ? caught.name === 'AbortError'
            ? 'Le délai de réponse a été dépassé. Réessaie dans quelques instants.'
            : caught.message
          : 'Impossible de relancer l’analyse intelligente.',
      )
    } finally {
      setLoading(false)
    }
  }

  function clearDocument() {
    if (preview) URL.revokeObjectURL(preview)

    setFile(null)
    setPreview('')
    setExtractedText('')
    setAnalysis(null)
    setAiAnalysis('')
    setAiModel('')
    setAiError('')
    setError('')
    setStatus('')
    setProgress(0)
    setTextModified(false)
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(extractedText)
      setStatus('Texte copié dans le presse-papiers.')
    } catch {
      setError(
        'La copie automatique n’est pas disponible sur cet appareil.',
      )
    }
  }

  const KindIcon = analysis
    ? getKindIcon(analysis.kind)
    : FileSearch

  return (
    <section className="sama-scan">
      <div className="scan-heading">
        <div className="scan-heading-icon">
          <ScanLine size={25} />
        </div>

        <div>
          <span className="eyebrow">INTELLIGENCE DOCUMENTAIRE</span>
          <h1>SAMA SCAN</h1>
          <p>
            Scanne tes documents, extrais les informations et transforme-les
            en analyses et actions utiles.
          </p>
        </div>
      </div>

      <div className="scan-upload-card">
        <div className="scan-upload-title">
          <div>
            <span className="eyebrow">NOUVELLE ANALYSE</span>
            <h2>Importer un document</h2>
          </div>

          <FileText size={24} />
        </div>

        {!file ? (
          <label className="scan-dropzone">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              capture="environment"
              onChange={(event) =>
                handleFileChange(event.target.files?.[0])
              }
            />

            <span className="scan-upload-icon">
              <Upload size={28} />
            </span>

            <strong>Choisir un document ou prendre une photo</strong>
            <span>PDF, JPG, PNG ou WebP · 15 Mo maximum</span>
            <span className="scan-upload-button">
              Sélectionner un fichier
            </span>
          </label>
        ) : (
          <div className="scan-selected-file">
            {preview ? (
              <img
                src={preview}
                alt="Aperçu du document importé"
              />
            ) : (
              <div className="scan-pdf-preview">
                <FileText size={38} />
                <span>DOCUMENT PDF</span>
              </div>
            )}

            <div className="scan-file-info">
              <strong>{file.name}</strong>
              <span>
                {(file.size / 1024 / 1024).toFixed(2)} Mo
              </span>
              <span>
                {file.type === 'application/pdf'
                  ? 'Document PDF'
                  : 'Image'}
              </span>
            </div>

            <button
              className="scan-icon-button"
              onClick={clearDocument}
              aria-label="Retirer le document"
              disabled={loading}
            >
              <X size={19} />
            </button>
          </div>
        )}

        {file && (
          <button
            className="scan-primary-button"
            onClick={analyzeDocument}
            disabled={loading}
          >
            {loading ? (
              <>
                <LoaderCircle className="scan-spinner" size={19} />
                Analyse en cours...
              </>
            ) : (
              <>
                <Sparkles size={19} />
                Analyser avec SAMA IA
              </>
            )}
          </button>
        )}

        {loading && (
          <div className="scan-progress">
            <div className="scan-progress-top">
              <span>{status || 'Préparation...'}</span>
              <strong>{progress}%</strong>
            </div>

            <div className="scan-progress-track">
              <div style={{ width: `${progress}%` }} />
            </div>

            <small>
              La reconnaissance du document et son analyse intelligente
              peuvent prendre quelques instants.
            </small>
          </div>
        )}

        {error && <div className="scan-error">{error}</div>}
      </div>

      {analysis && (
        <div className="scan-result-card">
          <div className="scan-result-header">
            <div className="scan-result-icon">
              <KindIcon size={23} />
            </div>

            <div>
              <span className="eyebrow">PREMIÈRE LECTURE</span>
              <h2>{analysis.title}</h2>
              <small>
                Confiance de classification : {analysis.confidence}
              </small>
            </div>
          </div>

          <p className="scan-summary">{analysis.summary}</p>

          {analysis.amounts.length > 0 && (
            <div className="scan-extracted-data">
              <h3>Montants repérés</h3>
              <div className="scan-tags">
                {analysis.amounts.map((amount, index) => (
                  <span key={`${amount}-${index}`}>
                    {amount.trim()}
                  </span>
                ))}
              </div>
            </div>
          )}

          {analysis.dates.length > 0 && (
            <div className="scan-extracted-data">
              <h3>Dates repérées</h3>
              <div className="scan-tags">
                {analysis.dates.map((date, index) => (
                  <span key={`${date}-${index}`}>{date}</span>
                ))}
              </div>
            </div>
          )}

          <div className="scan-suggestions">
            <h3>Guide d'accompagnement</h3>

            {analysis.suggestions.map((suggestion, index) => (
              <div className="scan-suggestion" key={suggestion}>
                <span>{String(index + 1).padStart(2, '0')}</span>
                <p>{suggestion}</p>
              </div>
            ))}
          </div>

          {analysis.kind === 'invoice' && (
            <div className="scan-warning">
              Vérification nécessaire : les montants reconnus par OCR
              peuvent contenir des erreurs. Aucune vente ou dépense
              n'a été enregistrée.
            </div>
          )}

          {analysis.kind === 'forever' && (
            <div className="scan-warning">
              Les références et tarifs du catalogue sont historiques.
              Les caractéristiques et allégations de santé doivent
              être vérifiées auprès de sources officielles.
            </div>
          )}
        </div>
      )}

      {aiAnalysis && (
        <div className="scan-result-card scan-ai-card">
          <div className="scan-result-header">
            <div className="scan-result-icon">
              <Sparkles size={23} />
            </div>

            <div>
              <span className="eyebrow">ANALYSE INTELLIGENTE</span>
              <h2>Rapport de SAMA IA</h2>
              {aiModel && <small>Modèle : {aiModel}</small>}
            </div>
          </div>

          <MarkdownReport content={aiAnalysis} />

          <div className="scan-warning">
            Analyse générée par IA : vérifie les informations importantes
            sur le document original avant toute décision ou saisie comptable.
          </div>

          <div className="scan-warning" style={{ marginTop: '12px' }}>
            Les tarifs du catalogue Forever utilisés correspondent à
            la grille historique de {FOREVER_CATALOG_DATE} pour{' '}
            {FOREVER_CATALOG_REGION}. Ils ne constituent pas une
            confirmation des tarifs actuellement en vigueur.
          </div>
        </div>
      )}

      {aiError && (
        <div
          className="scan-warning"
          style={{ marginTop: '16px' }}
        >
          <AlertTriangle size={17} />
          <span>
            Analyse intelligente : {aiError}{' '}
            L'extraction du document et la première lecture restent
            disponibles.
          </span>
        </div>
      )}

      {extractedText && (
        <div className="scan-text-card">
          <div className="scan-text-header">
            <div>
              <span className="eyebrow">TEXTE RECONNU</span>
              <h2>Contenu du document</h2>
            </div>

            <button
              className="scan-secondary-button"
              onClick={copyText}
            >
              <Copy size={16} />
              Copier
            </button>
          </div>

          <textarea
            value={extractedText}
            onChange={(event) =>
              updateExtractedText(event.target.value)
            }
            rows={12}
            aria-label="Texte reconnu, modifiable"
          />

          <p className="scan-hint">
            Corrige les erreurs de reconnaissance puis relance l'analyse
            intelligente directement sur le texte corrigé.
          </p>

          <button
            className="scan-primary-button"
            onClick={reanalyzeEditedText}
            disabled={loading || !extractedText.trim()}
          >
            {loading ? (
              <>
                <LoaderCircle className="scan-spinner" size={19} />
                Analyse en cours...
              </>
            ) : (
              <>
                <Sparkles size={19} />
                {textModified
                  ? 'Analyser le texte corrigé'
                  : 'Relancer l’analyse intelligente'}
              </>
            )}
          </button>
        </div>
      )}

      {!file && !analysis && (
        <div className="scan-capabilities">
          <h2>Ce que SAMA SCAN peut analyser</h2>

          <div className="scan-capability-grid">
            <article>
              <Receipt size={22} />
              <h3>Factures et reçus</h3>
              <p>
                Contrôle des montants, des articles et des informations
                de facturation.
              </p>
            </article>

            <article>
              <CalendarDays size={22} />
              <h3>Emplois du temps</h3>
              <p>
                Organisation des horaires, révisions et échéances.
              </p>
            </article>

            <article>
              <BookOpen size={22} />
              <h3>Cours et leçons</h3>
              <p>
                Explications, synthèses et accompagnement des révisions.
              </p>
            </article>

            <article>
              <ClipboardCheck size={22} />
              <h3>Exercices et devoirs</h3>
              <p>
                Méthodes de résolution et accompagnement pédagogique.
              </p>
            </article>

            <article>
              <ShoppingBag size={22} />
              <h3>Produits Forever</h3>
              <p>
                Identification des produits, références, CC et prix
                du catalogue.
              </p>
            </article>

            <article>
              <FileSearch size={22} />
              <h3>Documents commerciaux</h3>
              <p>
                Analyse des offres, conditions, informations et arguments
                publicitaires.
              </p>
            </article>
          </div>
        </div>
      )}

      {status && !loading && (
        <p className="scan-status">
          <RotateCcw size={14} />
          {status}
        </p>
      )}

      <div className="scan-privacy">
        <ImageIcon size={17} />
        <p>
          La reconnaissance OCR est effectuée dans ton navigateur.
          Pour l'analyse intelligente, le texte extrait est transmis
          à ton serveur SAMA FBO puis à Gemini. Le fichier original
          n'est pas envoyé par cette fonction. Aucune opération
          comptable n'est créée automatiquement. Les tarifs Forever
          proviennent du catalogue historique {FOREVER_CATALOG_DATE}
          pour la région {FOREVER_CATALOG_REGION}. Vérifie toujours
          les tarifs actuels avant une vente.
        </p>
      </div>
    </section>
  )
}

export default SamaScan
