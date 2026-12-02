import { useEffect, useState } from 'react'
import { RotateCcw } from 'lucide-react'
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

type DashboardStats = { revenue: number; creditsCC: number; expenses: number; result: number }

function getDashboardStats(): DashboardStats {
  const date = new Date(); const offset = date.getTimezoneOffset()
  const month = new Date(date.getTime() - offset * 60000).toISOString().slice(0, 7)
  try {
    const sales = JSON.parse(localStorage.getItem('sama-fbo-sales') || '[]')
    const expenses = JSON.parse(localStorage.getItem('sama-fbo-expenses') || '[]')
    const monthlySales = Array.isArray(sales) ? sales.filter((sale) => sale.date?.startsWith(month)) : []
    const monthlyExpenses = Array.isArray(expenses) ? expenses.filter((expense) => expense.date?.startsWith(month)) : []
    const revenue = monthlySales.reduce((sum, sale) => sum + (Number(sale.total) || 0), 0)
    const creditsCC = monthlySales.reduce((sum, sale) => sum + (Number(sale.ccTotal) || 0), 0)
    const expensesTotal = monthlyExpenses.reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0)
    return { revenue, creditsCC, expenses: expensesTotal, result: revenue - expensesTotal }
  } catch { return { revenue: 0, creditsCC: 0, expenses: 0, result: 0 } }
}
function formatFCFA(value: number) { return `${new Intl.NumberFormat('fr-FR').format(value)} FCFA` }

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
  const [theme, setTheme] = useState<'dark' | 'light'>(() => localStorage.getItem('sama-fbo-theme') === 'light' ? 'light' : 'dark')

  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('sama-fbo-theme', theme) }, [theme])
  useEffect(() => { const timer = window.setTimeout(() => setShowSplash(false), 3000); return () => window.clearTimeout(timer) }, [])
  useEffect(() => {
    let active = true; let currentRun = 0
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      const run = ++currentRun; setSyncReady(false); setSyncError('')
      if (!firebaseUser) { setUser(''); setSyncReady(false); setAuthReady(true); return }
      setUser(firebaseUser.email || firebaseUser.displayName || firebaseUser.uid); setAuthReady(true)
      try {
        await syncUserData(firebaseUser.uid)
        if (!active || run !== currentRun) return
        setStats(getDashboardStats()); setSyncReady(true)
      } catch (error) {
        console.error('Erreur de synchronisation :', error)
        if (!active || run !== currentRun) return
        setSyncError(error instanceof Error ? error.message : 'Une erreur est survenue pendant la synchronisation.')
        setSyncReady(false)
      }
    })
    return () => { active = false; unsubscribe() }
  }, [syncAttempt])

  async function handleLogout() { try { await signOut(auth); setActivePage('Accueil') } catch (error) { console.error('Erreur lors de la dÃ©connexion :', error) } }

  async function handleResetWorkspace() {
    const confirmed = window.confirm(
      'ATTENTION : cette opÃ©ration va supprimer dÃ©finitivement vos produits, stocks, ventes, factures, dÃ©penses, prospects, clients, planning et mouvements de stock, sur cet appareil et dans Firebase. Votre compte, votre connexion, votre thÃ¨me et les informations du vendeur seront conservÃ©s. Continuer ?'
    )
    if (!confirmed) return

    const typedConfirmation = window.prompt('Pour confirmer la remise Ã  zÃ©ro, Ã©crivez exactement : RESET')
    if (typedConfirmation !== 'RESET') {
      if (typedConfirmation !== null) window.alert('Confirmation incorrecte. Aucune donnÃ©e nâ€™a Ã©tÃ© supprimÃ©e.')
      return
    }

    const uid = auth.currentUser?.uid
    if (!uid) {
      window.alert('Votre session nâ€™est plus active. Reconnectez-vous.')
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
      window.alert('Votre espace de travail a Ã©tÃ© rÃ©initialisÃ©. Votre compte et vos paramÃ¨tres ont Ã©tÃ© conservÃ©s.')
    } catch (error) {
      console.error('Erreur pendant la rÃ©initialisation :', error)
      window.alert(error instanceof Error
        ? `La rÃ©initialisation nâ€™a pas pu Ãªtre terminÃ©e : ${error.message}`
        : 'La rÃ©initialisation a Ã©chouÃ©. Vos donnÃ©es locales ont Ã©tÃ© conservÃ©es.')
    } finally {
      setIsResetting(false)
    }
  }
  function navigateToPage(page: PageName) { if (page === 'Accueil') setStats(getDashboardStats()); setActivePage(page) }

  if (showSplash || !authReady) return <Splash />
  if (!user) return <Login onLogin={setUser} />
  if (!syncReady) return <main className="dashboard"><section className="module-page"><span className="eyebrow">SAMA FBO</span><h1>{syncError ? 'Synchronisation interrompue' : 'PrÃ©paration de votre espace'}</h1>{syncError ? <><p>Impossible de synchroniser les donnÃ©es de votre compte. Vos donnÃ©es locales n'ont pas Ã©tÃ© supprimÃ©es.</p><p>{syncError}</p><button onClick={() => setSyncAttempt((value) => value + 1)}>RÃ©essayer la synchronisation</button><button onClick={handleLogout}>DÃ©connexion</button></> : <p>Nous rÃ©cupÃ©rons vos donnÃ©es personnelles. Veuillez patienter.</p>}</section></main>

  const pageDescriptions: Record<PageName, string> = {
    Accueil: 'Votre espace de gestion et de suivi.',
    'Comptabilité & CC': 'Suivez vos ventes, dÃ©penses, bÃ©nÃ©fices et crÃ©dits CC.',
    Stock: 'ContrÃ´lez vos produits, vos entrÃ©es et vos sorties.',
    Planning: 'Organisez vos cours, votre travail et vos activitÃ©s.',
    'Prospects & Clients': 'GÃ©rez vos contacts, vos clients et vos relances.',
    'SAMA IA': 'Votre assistant intelligent pour apprendre et progresser.',
    'SAMA SCAN': 'Analysez vos factures, emplois du temps, cours et documents.',
    Factures: 'Consultez vos factures et suivez les rÃ¨glements.',
  }

  return <>
    <Navigation activePage={activePage} onNavigate={navigateToPage} />
    <main className="dashboard">
      <header className="topbar"><div className="brand"><div className="brand-mark"><SamaLogo size={38} /></div><div><h2>SAMA FBO</h2><span>Ã‰TUDES Â· RIGUEUR Â· CROISSANCE</span></div></div>
        <div className="profile"><span>{user}</span><div className="avatar">{user.charAt(0).toUpperCase()}</div><ThemeToggle theme={theme} onChange={setTheme} /><button className="reset-workspace-button" onClick={handleResetWorkspace} disabled={isResetting} title="Effacer les donnÃ©es de travail">{isResetting ? "RÃ©initialisationâ€¦" : <><RotateCcw size={15} /><span>RÃ©initialiser</span></>}</button><button className="logout-button" onClick={handleLogout}>DÃ©connexion</button></div>
      </header>
      {activePage === 'Accueil' ? <>
        <section className="welcome"><span className="eyebrow">VOTRE ESPACE PERSONNEL</span><h1>Construisez votre rÃ©ussite.</h1><p>Organisez vos Ã©tudes, dÃ©veloppez votre activitÃ© Forever et avancez vers vos objectifs.</p></section>
        <section className="stats"><article className="stat-card"><span>Chiffre d'affaires</span><strong>{formatFCFA(stats.revenue)}</strong><small>Ce mois-ci</small></article><article className="stat-card"><span>CrÃ©dits CC</span><strong>{stats.creditsCC.toFixed(3)} CC</strong><small>Ce mois-ci</small></article><article className="stat-card"><span>DÃ©penses</span><strong>{formatFCFA(stats.expenses)}</strong><small>Ce mois-ci</small></article><article className="stat-card"><span>RÃ©sultat estimÃ©</span><strong>{formatFCFA(stats.result)}</strong><small>Ventes moins dÃ©penses</small></article></section>
        <section className="section-heading"><div><span className="eyebrow">VOTRE ORGANISATION</span><h2>AccÃ¨s rapide</h2></div></section>
        <section className="quick-grid">{([['Comptabilité & CC', 'Suivez vos ventes, dÃ©penses, bÃ©nÃ©fices et crÃ©dits CC.'], ['Factures', 'Consultez les factures, les paiements et les crÃ©ances.'], ['Stock', 'Suivez vos produits et vos mouvements de stock.'], ['Planning', 'Organisez vos cours, votre travail et vos activitÃ©s.'], ['Prospects & Clients', 'GÃ©rez vos contacts et vos relances commerciales.'], ['SAMA IA', 'Votre assistant intelligent pour apprendre et progresser.'], ['SAMA SCAN', 'Scannez et analysez vos factures, cours et documents.']] as [PageName, string][]).map(([page, description], index) => <button className="quick-card" key={page} onClick={() => navigateToPage(page)}><span className="quick-number">{String(index + 1).padStart(2, '0')}</span><h3>{page}</h3><p>{description}</p></button>)}</section>
      </> : activePage === 'Comptabilité & CC' ? <Accounting /> : activePage === 'Factures' ? <Factures /> : activePage === 'Stock' ? <Stock /> : activePage === 'Prospects & Clients' ? <Prospects /> : activePage === 'Planning' ? <Planning /> : activePage === 'SAMA IA' ? <SamaAI /> : activePage === 'SAMA SCAN' ? <SamaScan /> : <section className="module-page"><span className="eyebrow">ESPACE DE TRAVAIL</span><h1>{activePage}</h1><p>{pageDescriptions[activePage]}</p><div className="module-placeholder"><h2>Votre espace est en prÃ©paration</h2><p>Nous allons construire les fonctionnalitÃ©s de cette rubrique progressivement.</p><button onClick={() => navigateToPage('Accueil')}>Retour Ã  l'accueil</button></div></section>}
      <footer>SAMA FBO Â· Ã‰tudes Â· Rigueur Â· Croissance</footer>
    </main>
  </>
}
export default App



