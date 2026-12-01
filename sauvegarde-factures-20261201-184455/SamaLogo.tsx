import { useId } from 'react'

type SamaLogoProps = {
  size?: number
  className?: string
  withBackground?: boolean
  title?: string
}

function SamaLogo({
  size = 64,
  className = '',
  withBackground = true,
  title = 'Emblème SAMA FBO',
}: SamaLogoProps) {
  const gradientId = useId().replace(/:/g, '')
  const gold = `${gradientId}-gold`
  const green = `${gradientId}-green`
  const shadow = `${gradientId}-shadow`

  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={title}
      focusable="false"
    >
      <defs>
        <linearGradient id={gold} x1="24" y1="12" x2="104" y2="118" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFF4CF" />
          <stop offset=".28" stopColor="#E9D49A" />
          <stop offset=".58" stopColor="#C99B45" />
          <stop offset=".82" stopColor="#F2DDA7" />
          <stop offset="1" stopColor="#8C642E" />
        </linearGradient>
        <linearGradient id={green} x1="28" y1="20" x2="104" y2="112" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0C382B" />
          <stop offset=".55" stopColor="#087653" />
          <stop offset="1" stopColor="#03271E" />
        </linearGradient>
        <filter id={shadow} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.4" />
        </filter>
      </defs>

      {withBackground && (
        <>
          <rect x="2" y="2" width="124" height="124" rx="31" fill="#05251C" />
          <rect x="2.5" y="2.5" width="123" height="123" rx="30.5" stroke="#D6AD65" strokeOpacity=".35" />
        </>
      )}

      <path fill="none"
        d="M89 14C69 8 43 15 34 34C24 55 39 66 60 74C78 81 91 88 88 103C85 119 62 125 43 116C32 111 26 101 24 91"
        stroke="#8B672F" strokeWidth="12" strokeLinecap="round" opacity=".28" filter={`url(#${shadow})`}
      />
      <path fill="none"
        d="M89 14C69 8 43 15 34 34C24 55 39 66 60 74C78 81 91 88 88 103C85 119 62 125 43 116C32 111 26 101 24 91"
        stroke={`url(#${green})`} strokeWidth="10" strokeLinecap="round"
      />
      <path fill="none"
        d="M89 14C69 8 43 15 34 34C24 55 39 66 60 74C78 81 91 88 88 103C85 119 62 125 43 116C32 111 26 101 24 91"
        stroke={`url(#${gold})`} strokeWidth="4.2" strokeLinecap="round"
      />
      <path fill="none" d="M91 15C101 32 94 49 80 63C66 77 57 88 54 106" stroke={`url(#${gold})`} strokeWidth="3.4" strokeLinecap="round" />
      <path d="M17 58C34 58 49 65 57 78C63 87 63 96 59 105C51 91 39 83 25 78C19 73 16 66 17 58Z" fill={`url(#${green})`} stroke={`url(#${gold})`} strokeWidth="2.2" strokeLinejoin="round" />
      <path fill="none" d="M22 63C36 69 47 78 57 94" stroke="#E9D8A9" strokeWidth="1.8" strokeLinecap="round" />
      <path fill="none" d="M31 69L27 63M39 75L37 67M47 83L48 75M53 90L58 84" stroke="#E9D8A9" strokeWidth="1.3" strokeLinecap="round" />
      <path fill="none" d="M94 16C101 30 100 44 92 57" stroke="#FFF1C7" strokeWidth="1.2" strokeLinecap="round" opacity=".8" />
      <path fill="none" d="M28 91C31 105 43 115 57 117" stroke="#FFF1C7" strokeWidth="1.1" strokeLinecap="round" opacity=".7" />
    </svg>
  )
}

export default SamaLogo
