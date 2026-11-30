import { useState, type CSSProperties } from 'react'
import SamaLogo from './SamaLogo'
import {
  Home, Calculator, Package, CalendarDays, Users, BrainCircuit, ScanLine,
  ReceiptText, Menu, X,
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

type NavigationProps = { activePage: PageName; onNavigate: (page: PageName) => void }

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
const mobileMainItems = menuItems.slice(0, 3)
const mobileMoreItems = menuItems.slice(3)

function Navigation({ activePage, onNavigate }: NavigationProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const hasMorePageActive = mobileMoreItems.some((item) => item.name === activePage)
  const activeMobileIndex = hasMorePageActive ? 3 : Math.max(0, mobileMainItems.findIndex((item) => item.name === activePage))
  function handleNavigate(page: PageName) { onNavigate(page); setMenuOpen(false) }
  const mobilePositionStyle = { '--active-position': `${(activeMobileIndex + 0.5) * 25}%` } as CSSProperties
  const ActiveIcon = hasMorePageActive ? Menu : mobileMainItems[activeMobileIndex]?.icon ?? Home

  return <>
    <aside className="sidebar">
      <div className="sidebar-brand"><div className="brand-mark"><SamaLogo size={38} /></div><div><strong>SAMA FBO</strong><span>VOTRE ESPACE</span></div></div>
      <nav className="side-menu" aria-label="Navigation principale">
        <span className="menu-label">MENU PRINCIPAL</span>
        {menuItems.map((item) => { const Icon = item.icon; return <button key={item.name} type="button" className={`nav-item ${activePage === item.name ? 'active' : ''}`} onClick={() => onNavigate(item.name)} aria-current={activePage === item.name ? 'page' : undefined}><Icon size={19} aria-hidden="true" /><span>{item.name}</span></button> })}
      </nav>
      <div className="sidebar-footer"><span>ÉTUDES · RIGUEUR</span><span>CROISSANCE</span></div>
    </aside>
    <nav className={`mobile-nav ${menuOpen ? 'menu-open' : ''}`} aria-label="Navigation principale" style={mobilePositionStyle}>
      <span className="mobile-nav-notch" aria-hidden="true" /><span className="mobile-nav-active-medallion" aria-hidden="true"><ActiveIcon size={23} strokeWidth={2.1} /></span>
      {mobileMainItems.map((item) => { const Icon = item.icon; const isActive = activePage === item.name; return <button key={item.name} type="button" className={`mobile-nav-item ${isActive ? 'active' : ''}`} onClick={() => handleNavigate(item.name)} aria-label={item.name} aria-current={isActive ? 'page' : undefined}><Icon size={21} aria-hidden="true" /><span>{item.shortName}</span></button> })}
      <button type="button" className={`mobile-nav-item mobile-menu-toggle ${menuOpen || hasMorePageActive ? 'active' : ''}`} onClick={() => setMenuOpen((open) => !open)} aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'} aria-expanded={menuOpen}>{menuOpen ? <X size={21} /> : <Menu size={21} />}<span>Menu</span></button>
      {menuOpen && <div className="mobile-menu-panel"><span className="mobile-menu-title">AUTRES RUBRIQUES</span>{mobileMoreItems.map((item) => { const Icon = item.icon; return <button key={item.name} type="button" className={`mobile-menu-item ${activePage === item.name ? 'active' : ''}`} onClick={() => handleNavigate(item.name)} aria-current={activePage === item.name ? 'page' : undefined}><Icon size={19} aria-hidden="true" /><span>{item.name === 'Prospects & Clients' ? 'Contacts' : item.name}</span></button> })}</div>}
    </nav>
  </>
}
export default Navigation
