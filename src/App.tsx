
import { useEffect, useRef, useState } from 'react'
import { Camera, RotateCcw, X } from 'lucide-react'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import { auth } from './lib/firebase'
import { syncUserData } from './lib/sync'
import { resetUserWorkspaceInCloud } from './lib/cloudSync'
import SamaLogo from './components/SamaLogo'
import Login from './components/Login'
import Navigation, { type PageName } from './components/Navigation'
import Accounting from './components/Accounting'
import Factures from './components/Factures'
import Stock from './components/Stock'
import Prospects from './components/Prospects'
import Planning from './components/Planning'
import SamaAI from './components/SamaAI'
import SamaScan from './components/SamaScan'
import Splash from './components/Splash'
import ThemeToggle from './components/ThemeToggle'
import './App.css'
import './components/Navigation.css'
import './theme.css'

type DashboardStats = {
  revenue: number
  creditsCC: number
  expenses: number
  result: number
}

function getDashboardStats(): DashboardStats {
  const date = new Date()
  const offset = date.getTimezoneOffset()
  const month = new Date(date.getTime() - offset * 60000)
    .toISOString()
    .slice(0, 7)

  try {
    const sales = JSON.parse(localStorage.getItem('sama-fbo-sales') || '[]')
    const expenses = JSON.parse(localStorage.getItem('sama-fbo-expenses') || '[]')

    const monthlySales = Array.isArray(sales)
      ? sales.filter((sale) => sale.date?.startsWith(month))
      : []

    const monthlyExpenses = Array.isArray(expenses)
      ? expenses.filter((expense) => expense.date?.startsWith(month))
      : []

    const revenue = monthlySales.reduce(
      (sum, sale) => sum + (Number(sale.total) || 0),
      0
    )

    const creditsCC = monthlySales.reduce(
      (sum, sale) => sum + (Number(sale.ccTotal) || 0),
      0
    )

    const expensesTotal = monthlyExpenses.reduce(
      (sum, expense) => sum + (Number(expense.amount) || 0),
      0
    )

    return {
      revenue,
      creditsCC,
      expenses: expensesTotal,
      result: revenue - expensesTotal,
    }
  } catch {
    return { revenue: 0, creditsCC: 0, expenses: 0, result: 0 }
  }
}

function formatFCFA(value: number) {
  return `${new Intl.NumberFormat('fr-FR').format(value)} FCFA`
}

function App() {
  const [showSplash, setShowSplash] = useState(true)
  const [user, setUser] = useState('')
  const [authReady, setAuthReady] = useState(false)
  const [syncReady, setSyncReady] = useState(false)
  const [syncError, setSyncError] = useState('')
  const [syncAttempt, setSyncAttempt] = useState(0)
  const [isResetting, setIsResetting] = useState(false)
  const [activePage, setActivePage] = useState<PageName>('Accueil')
  const [stats, setStats] = useState<DashboardStats>(getDashboardStats)
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    localStorage.getItem('sama-fbo-theme') === 'light' ? 'light' : 'dark'
  )
  const [profilePhoto, setProfilePhoto] = useState('')
  const profilePhotoInput = useRef<HTMLInputElement>(null)
  const profilePhotoKey = `sama-fbo-profile-photo:${auth.currentUser?.uid || 'local'}`

  useEffect(() => {
    try {
      setProfilePhoto(localStorage.getItem(profilePhotoKey) || '')
    } catch (error) {
      console.warn('Photo de profil indisponible sur cet appareil :', error)
    }
  }, [profilePhotoKey])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('sama-fbo-theme', theme)
  }, [theme])

  useEffect(() => {
    const timer = window.setTimeout(() => setShowSplash(false), 3000)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    let active = true
    let currentRun = 0

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      const run = ++currentRun

      setSyncReady(false)
      setSyncError('')

      if (!firebaseUser) {
        setUser('')
        setSyncReady(false)
        setAuthReady(true)
        return
      }

      setUser(firebaseUser.email || firebaseUser.displayName || firebaseUser.uid)
      setAuthReady(true)

      try {
        await syncUserData(firebaseUser.uid)

        if (!active || run !== currentRun) return

        setStats(getDashboardStats())
        setSyncReady(true)
      } catch (error) {
        console.error('Erreur de synchronisation :', error)

        if (!active || run !== currentRun) return

        setSyncError(
          error instanceof Error
            ? error.message
            : 'Une erreur est survenue pendant la synchronisation.'
        )

        setSyncReady(false)
      }
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [syncAttempt])


  function handleProfilePhotoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      window.alert('Choisissez un fichier image valide.')
      event.target.value = ''
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      window.alert('Cette image est trop volumineuse. Choisissez une image de moins de 10 Mo.')
      event.target.value = ''
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      const image = new Image()
      image.onload = () => {
        const canvas = document.createElement('canvas')
        const maxSize = 512
        const scale = Math.min(1, maxSize / Math.max(image.width, image.height))
        canvas.width = Math.max(1, Math.round(image.width * scale))
        canvas.height = Math.max(1, Math.round(image.height * scale))
        const context = canvas.getContext('2d')
        if (!context) {
          window.alert('Impossible de préparer cette image. Réessayez avec une autre photo.')
          return
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height)
        const compressedPhoto = canvas.toDataURL('image/jpeg', 0.78)
        try {
          localStorage.setItem(profilePhotoKey, compressedPhoto)
          setProfilePhoto(compressedPhoto)
        } catch {
          window.alert('Le stockage de cette photo a échoué. Choisissez une image plus légère.')
        }
      }
      image.onerror = () => window.alert('Cette image ne peut pas être ouverte.')
      image.src = String(reader.result)
    }
    reader.onerror = () => window.alert('La lecture de la photo a échoué.')
    reader.readAsDataURL(file)
    event.target.value = ''
  }

  function removeProfilePhoto() {
    try {
      localStorage.removeItem(profilePhotoKey)
      setProfilePhoto('')
    } catch (error) {
      console.error('Impossible de retirer la photo de profil :', error)
    }
  }

  async function handleLogout() {
    try {
      await signOut(auth)
      setActivePage('Accueil')
    } catch (error) {
      console.error('Erreur lors de la déconnexion :', error)
    }
  }

  async function handleResetWorkspace() {
    const confirmed = window.confirm(
      'ATTENTION : cette opération va supprimer définitivement vos produits, stocks, ventes, factures, dépenses, prospects, clients, planning et mouvements de stock, sur cet appareil et dans Firebase. Votre compte, votre connexion, votre thème et les informations du vendeur seront conservés. Continuer ?'
    )

    if (!confirmed) return

    const typedConfirmation = window.prompt(
      'Pour confirmer la remise à zéro, écrivez exactement : RESET'
    )

    if (typedConfirmation !== 'RESET') {
      if (typedConfirmation !== null) {
        window.alert('Confirmation incorrecte. Aucune donnée n’a été supprimée.')
      }
      return
    }

    const uid = auth.currentUser?.uid

    if (!uid) {
      window.alert('Votre session n’est plus active. Reconnectez-vous.')
      return
    }

    setIsResetting(true)

    try {
      await resetUserWorkspaceInCloud(uid)

      const dataKeys = [
        'sama-fbo-products',
        'sama-fbo-sales',
        'sama-fbo-expenses',
        'sama-fbo-invoices',
        'sama-fbo-stock-movements',
        'sama-fbo-planning',
        'sama-fbo-contacts',
      ]

      dataKeys.forEach((key) => localStorage.setItem(key, '[]'))

      setStats({ revenue: 0, creditsCC: 0, expenses: 0, result: 0 })
      setActivePage('Accueil')

      window.alert(
        'Votre espace de travail a été réinitialisé. Votre compte et vos paramètres ont été conservés.'
      )
    } catch (error) {
      console.error('Erreur pendant la réinitialisation :', error)

      window.alert(
        error instanceof Error
          ? `La réinitialisation n’a pas pu être terminée : ${error.message}`
          : 'La réinitialisation a échoué. Vos données locales ont été conservées.'
      )
    } finally {
      setIsResetting(false)
    }
  }

  function navigateToPage(page: PageName) {
    if (page === 'Accueil') setStats(getDashboardStats())
    setActivePage(page)
  }

  if (showSplash || !authReady) return <Splash />

  if (!user) return <Login onLogin={setUser} />

  if (!syncReady) {
    return (
      <main className="dashboard">
        <section className="module-page">
          <span className="eyebrow">SAMA FBO</span>
          <h1>
            {syncError
              ? 'Synchronisation interrompue'
              : 'Préparation de votre espace'}
          </h1>

          {syncError ? (
            <>
              <p>
                Impossible de synchroniser les données de votre compte.
                Vos données locales n'ont pas été supprimées.
              </p>
              <p>{syncError}</p>
              <button onClick={() => setSyncAttempt((value) => value + 1)}>
                Réessayer la synchronisation
              </button>
              <button onClick={handleLogout}>Déconnexion</button>
            </>
          ) : (
            <p>
              Nous récupérons vos données personnelles. Veuillez patienter.
            </p>
          )}
        </section>
      </main>
    )
  }

  const pageDescriptions: Record<PageName, string> = {
    Accueil: 'Votre espace de gestion et de suivi.',
    'Comptabilité & CC':
      'Suivez vos ventes, dépenses, bénéfices et crédits CC.',
    Stock: 'Contrôlez vos produits, vos entrées et vos sorties.',
    Planning: 'Organisez vos cours, votre travail et vos activités.',
    'Prospects & Clients':
      'Gérez vos contacts, vos clients et vos relances.',
    'SAMA IA': 'Votre assistant intelligent pour apprendre et progresser.',
    'SAMA SCAN':
      'Analysez vos factures, emplois du temps, cours et documents.',
    Factures: 'Consultez vos factures et suivez les règlements.',
  }

  return (
    <>
      <Navigation activePage={activePage} onNavigate={navigateToPage} />

      <main className="dashboard">
        <header className="topbar">
          <div className="brand">
            <div className="brand-mark">
              <SamaLogo size={34} />
            </div>
            <div className="brand-copy">
              <h2>SAMA FBO</h2>
              <span>ÉTUDES · RIGUEUR · CROISSANCE</span>
              <small className="topbar-current-page">{activePage}</small>
            </div>
          </div>

          <div className="profile">
            <span className="profile-user">{user}</span>
            <div className="profile-photo-wrap">
              <button
                type="button"
                className="avatar profile-photo-button"
                onClick={() => profilePhotoInput.current?.click()}
                title="Choisir une photo de profil"
                aria-label="Choisir une photo de profil"
              >
                {profilePhoto ? (
                  <img src={profilePhoto} alt="Photo de profil" />
                ) : (
                  <span>{user.charAt(0).toUpperCase()}</span>
                )}
                <span className="profile-photo-camera"><Camera size={13} /></span>
              </button>
              <input
                ref={profilePhotoInput}
                className="profile-photo-input"
                type="file"
                accept="image/*"
                onChange={handleProfilePhotoChange}
                aria-label="Sélectionner une photo depuis votre appareil"
              />
              {profilePhoto && (
                <button
                  type="button"
                  className="profile-photo-remove"
                  onClick={removeProfilePhoto}
                  title="Retirer la photo de profil"
                  aria-label="Retirer la photo de profil"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <ThemeToggle theme={theme} onChange={setTheme} />

            <button
              className="reset-workspace-button"
              onClick={handleResetWorkspace}
              disabled={isResetting}
              title="Effacer les données de travail"
            >
              {isResetting ? (
                'Réinitialisation…'
              ) : (
                <>
                  <RotateCcw size={15} />
                  <span>Réinitialiser</span>
                </>
              )}
            </button>

            <button className="logout-button" onClick={handleLogout}>
              Déconnexion
            </button>
          </div>
        </header>

        {activePage === 'Accueil' ? (
          <>
            <section className="welcome">
              <span className="eyebrow">VOTRE ESPACE PERSONNEL</span>
              <h1>Construisez votre réussite.</h1>
              <p>
                Organisez vos études, développez votre activité Forever et
                avancez vers vos objectifs.
              </p>
            </section>

            <section className="stats">
              <article className="stat-card">
                <span>Chiffre d'affaires</span>
                <strong>{formatFCFA(stats.revenue)}</strong>
                <small>Ce mois-ci</small>
              </article>

              <article className="stat-card">
                <span>Crédits CC</span>
                <strong>{stats.creditsCC.toFixed(3)} CC</strong>
                <small>Ce mois-ci</small>
              </article>

              <article className="stat-card">
                <span>Dépenses</span>
                <strong>{formatFCFA(stats.expenses)}</strong>
                <small>Ce mois-ci</small>
              </article>

              <article className="stat-card">
                <span>Résultat estimé</span>
                <strong>{formatFCFA(stats.result)}</strong>
                <small>Ventes moins dépenses</small>
              </article>
            </section>

            <section className="section-heading">
              <div>
                <span className="eyebrow">VOTRE ORGANISATION</span>
                <h2>Accès rapide</h2>
              </div>
            </section>

            <section className="quick-grid">
              {(
                [
                  [
                    'Comptabilité & CC',
                    'Suivez vos ventes, dépenses, bénéfices et crédits CC.',
                  ],
                  [
                    'Factures',
                    'Consultez les factures, les paiements et les créances.',
                  ],
                  [
                    'Stock',
                    'Suivez vos produits et vos mouvements de stock.',
                  ],
                  [
                    'Planning',
                    'Organisez vos cours, votre travail et vos activités.',
                  ],
                  [
                    'Prospects & Clients',
                    'Gérez vos contacts et vos relances commerciales.',
                  ],
                  [
                    'SAMA IA',
                    'Votre assistant intelligent pour apprendre et progresser.',
                  ],
                  [
                    'SAMA SCAN',
                    'Scannez et analysez vos factures, cours et documents.',
                  ],
                ] as [PageName, string][]
              ).map(([page, description], index) => (
                <button
                  className="quick-card"
                  key={page}
                  onClick={() => navigateToPage(page)}
                >
                  <span className="quick-number">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <h3>{page}</h3>
                  <p>{description}</p>
                </button>
              ))}
            </section>
          </>
        ) : activePage === 'Comptabilité & CC' ? (
          <Accounting />
        ) : activePage === 'Factures' ? (
          <Factures />
        ) : activePage === 'Stock' ? (
          <Stock />
        ) : activePage === 'Prospects & Clients' ? (
          <Prospects />
        ) : activePage === 'Planning' ? (
          <Planning />
        ) : activePage === 'SAMA IA' ? (
          <SamaAI />
        ) : activePage === 'SAMA SCAN' ? (
          <SamaScan />
        ) : (
          <section className="module-page">
            <span className="eyebrow">ESPACE DE TRAVAIL</span>
            <h1>{activePage}</h1>
            <p>{pageDescriptions[activePage]}</p>

            <div className="module-placeholder">
              <h2>Votre espace est en préparation</h2>
              <p>
                Nous allons construire les fonctionnalités de cette rubrique
                progressivement.
              </p>
              <button onClick={() => navigateToPage('Accueil')}>
                Retour à l'accueil
              </button>
            </div>
          </section>
        )}

        <footer>SAMA FBO · Études · Rigueur · Croissance</footer>
      </main>
    </>
  )
}

export default App
