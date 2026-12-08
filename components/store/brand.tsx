export function Brand({href = '/', compact = false}: {href?: string; compact?: boolean}) {
  return <a className={'brand' + (compact ? ' brand-compact' : '')} href={href} aria-label="Acli Fit, página inicial">
    <span className="brand-script">Acli</span>
    <strong>FIT</strong>
  </a>;
}
