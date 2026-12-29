/** yagram's logo, beside its name. It keeps its own colors in every project's look. */
export function Logo() {
  return (
    <svg viewBox="0 0 96 96" aria-hidden="true">
      <path
        d="M24 32V26Q24 14 36 14H60Q74 14 74 28V34Q74 47 60 47H54Q48 47 48 54V58"
        fill="none"
        stroke="#1fa877"
        strokeWidth="11"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="12" y="26" width="24" height="20" rx="7" fill="#ffbf3c" />
      <path d="M35 55H61L48 70Z" fill="#1fa877" />
      <rect x="37" y="74" width="22" height="18" rx="6" fill="#ff7a5c" />
    </svg>
  );
}
