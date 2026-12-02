import { useEffect, useRef, useState } from 'react'
import SamaLogo from './SamaLogo'
import {
  Home, Calculator, Package, CalendarDays, Users, BrainCircuit,
  ScanLine, ReceiptText, Plus, X,
} from 'lucide-react'

export type PageName =
  | 'Accueil'
  | 'Comptabilité & CC'
  | 'Stock'
  | 'Planning'
  | 'Prospects & Clients'
  | 'SAMA IA'
  | 'SAMA SCAN'
  | 'Factures'

type NavigationProps = {
  activePage: PageName
  onNavigate: (page: PageName) => void
}

const menuItems = [
  { name: 'Accueil' as PageName, icon: Home, shortName: 'Accueil' },
  { name: 'Comptabilité & CC' as PageName, icon: Calculator, shortName: 'Compta' },
  { name: 'Stock' as PageName, icon: Package, shortName: 'Stock' },
  { name: 'Planning' as PageName, icon: CalendarDays, shortName: 'Planning' },
  { name: 'Prospects & Clients' as PageName, icon: Users, shortName: 'Contacts' },
  { name: 'SAMA IA' as PageName, icon: BrainCircuit, shortName: 'SAMA IA' },
  { name: 'SAMA SCAN' as PageName, icon: ScanLine, shortName: 'SCAN' },
  { name: 'Factures' as PageName, icon: ReceiptText, shortName: 'Factures' },
]

const mobileMainItems = [menuItems[0], menuItems[1], menuItems[2], menuItems[4]]
const mobileMoreItems = [menuItems[3], menuItems[5], menuItems[6], menuItems[7]]

function Navigation({ activePage, onNavigate }: NavigationProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const activeMainIndex = mobileMainItems.findIndex((item) => item.name === activePage)
  const hasMorePageActive = mobileMoreItems.some((item) => item.name === activePage)
  const activeIndex = activeMainIndex >= 0 ? activeMainIndex : -1
  const dockRef = useRef<HTMLElement>(null)

  function handleNavigate(page: PageName) {
    onNavigate(page)
    setMenuOpen(false)
  }

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    function closeOnOutside(event: MouseEvent | TouchEvent) {
      if (menuOpen && dockRef.current && !dockRef.current.contains(event.target as Node)) {
        setMenuOpen(false)
      }
    }
    document.addEventListener('keydown', closeOnEscape)
    document.addEventListener('mousedown', closeOnOutside)
    document.addEventListener('touchstart', closeOnOutside, { passive: true })
    return () => {
      document.removeEventListener('keydown', closeOnEscape)
      document.removeEventListener('mousedown', closeOnOutside)
      document.removeEventListener('touchstart', closeOnOutside)
    }
  }, [menuOpen])

  return <>
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="brand-mark"><SamaLogo size={38} /></div>
        <div><strong>SAMA FBO</strong><span>VOTRE ESPACE</span></div>
      </div>
      <nav className="side-menu" aria-label="Navigation principale">
        <span className="menu-label">MENU PRINCIPAL</span>
        {menuItems.map((item) => {
          const Icon = item.icon
          const isActive = activePage === item.name
          return <button
            key={item.name}
            type="button"
            className={`nav-item ${isActive ? 'active' : ''}`}
            onClick={() => onNavigate(item.name)}
            aria-current={isActive ? 'page' : undefined}
          >
            <Icon size={19} aria-hidden="true" />
            <span>{item.name}</span>
          </button>
        })}
      </nav>
      <div className="sidebar-footer"><span>ÉTUDES · RIGUEUR</span><span>CROISSANCE</span></div>
    </aside>

    <nav
      ref={dockRef}
      className={`mobile-nav ${menuOpen ? 'menu-open' : ''} ${hasMorePageActive ? 'more-page-active' : ''}`}
      aria-label="Navigation mobile"
    >
      <div className={`liquid-dock ${menuOpen ? 'expanded' : ''}`}>
        <div className="nav-tabs-layer">
          <span
            className="active-pill"
            style={{ transform: activeIndex >= 0 ? `translateX(${activeIndex * 100}%)` : 'scale(0.85)', opacity: activeIndex >= 0 ? 1 : 0 }}
            aria-hidden="true"
          />
          {mobileMainItems.map((item) => {
            const Icon = item.icon
            const isActive = activePage === item.name
            return <button
              key={item.name}
              type="button"
              className={`nav-tab ${isActive ? 'active' : ''}`}
              onClick={() => handleNavigate(item.name)}
              aria-label={item.name}
              aria-current={isActive ? 'page' : undefined}
            >
              <Icon size={22} aria-hidden="true" />
              <span>{item.shortName}</span>
            </button>
          })}
        </div>

        <div className="quick-grid-layer" aria-label="Autres rubriques">
          {mobileMoreItems.map((item) => {
            const Icon = item.icon
            const isActive = activePage === item.name
            return <button
              key={item.name}
              type="button"
              className={`action-card ${isActive ? 'active' : ''}`}
              onClick={() => handleNavigate(item.name)}
              aria-current={isActive ? 'page' : undefined}
            >
              <Icon size={22} aria-hidden="true" />
              <span className="action-label">{item.shortName}</span>
            </button>
          })}
        </div>
      </div>

      <button
        className={`fab-toggle ${menuOpen ? 'is-open' : ''}`}
        type="button"
        onClick={() => setMenuOpen((open) => !open)}
        aria-expanded={menuOpen}
        aria-label={menuOpen ? 'Fermer les autres rubriques' : 'Ouvrir les autres rubriques'}
      >
        {menuOpen ? <X className="fab-icon" size={23} /> : <Plus className="fab-icon" size={23} />}
      </button>
    </nav>
  </>
}

export default Navigation
