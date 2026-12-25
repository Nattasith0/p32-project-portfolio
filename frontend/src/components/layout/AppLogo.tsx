export default function AppLogo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="currentColor" aria-hidden="true" focusable="false">
      <path fillRule="evenodd" d="M2 3H21A11 11 0 0 1 21 25H15V18H21A4 4 0 0 0 21 10H9V28L2 34Z" />
      <path d="M12 13H24L20 17H16V28L12 32Z" opacity=".58" />
    </svg>
  )
}
