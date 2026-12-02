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
  return (
    <img
      src="/sama-fbo-embleme.webp"
      width={size}
      height={size}
      className={className}
      alt={title}
      title={title}
      draggable={false}
      style={{
        width: size,
        height: size,
        display: 'block',
        objectFit: 'contain',
        borderRadius: withBackground ? '22%' : '0',
        flexShrink: 0,
      }}
    />
  )
}

export default SamaLogo
