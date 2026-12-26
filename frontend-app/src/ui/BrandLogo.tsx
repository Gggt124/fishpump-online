/** Theme-aware Magic drum Filter logo image pair toggled via `.f[data-theme="dark"]` CSS. */
export function BrandLogo({ className, alt = '' }: { className?: string; alt?: string }) {
  const extra = className ? ` ${className}` : ''
  return (
    <>
      <img src="/icons/brand-light.png" alt={alt} width={256} height={198} className={`brand-img brand-light${extra}`} />
      <img src="/icons/brand-dark.png" alt={alt} width={256} height={198} className={`brand-img brand-dark${extra}`} />
    </>
  )
}
