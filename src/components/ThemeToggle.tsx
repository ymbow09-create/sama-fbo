import { useRef, type PointerEvent } from 'react'
import { Moon, Sun } from 'lucide-react'
import './ThemeToggle.css'

type Props = { theme: 'dark' | 'light'; onChange: (theme: 'dark' | 'light') => void }

export default function ThemeToggle({ theme, onChange }: Props) {
  const startX = useRef<number | null>(null)
  const dragged = useRef(false)
  const current = theme === 'light'

  function onPointerDown(event: PointerEvent<HTMLButtonElement>) {
    startX.current = event.clientX
    dragged.current = false
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function onPointerMove(event: PointerEvent<HTMLButtonElement>) {
    if (startX.current === null) return
    const delta = event.clientX - startX.current
    if (Math.abs(delta) > 8) dragged.current = true
    if (dragged.current) onChange(delta > 0 ? 'light' : 'dark')
  }

  function onPointerUp() { startX.current = null }

  return (
    <button
      type="button"
      className={`sama-glass-theme ${current ? 'is-light' : 'is-dark'}`}
      role="switch"
      aria-checked={current}
      aria-label={current ? 'Mode clair activé' : 'Mode sombre activé'}
      title={current ? 'Mode sombre' : 'Mode clair'}
      onClick={() => { if (!dragged.current) onChange(current ? 'dark' : 'light'); dragged.current = false }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <span className="sama-glass-track" aria-hidden="true">
        <span className="sama-glass-icon sama-sun"><Sun size={17} /></span>
        <span className="sama-glass-icon sama-moon"><Moon size={17} /></span>
        <span className="sama-glass-thumb" />
      </span>
    </button>
  )
}
