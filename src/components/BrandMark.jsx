export function BrandMark({ logoUrl, companyName = 'AYN Studios', size = 36 }) {
  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={`${companyName} logo`}
        referrerPolicy="no-referrer"
        style={{ width: size, height: size }}
        className="rounded-lg object-cover border border-white/15 shrink-0 bg-white"
      />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-label={`${companyName} mark`}
    >
      <rect width="40" height="40" rx="8" fill="#b7f000" />
      <path
        d="M11 29L17.4 11H21.2L27.6 29H23.7L22.3 24.7H16.3L14.9 29H11ZM17.3 21.5H21.3L19.3 15.2L17.3 21.5Z"
        fill="#222222"
      />
      <rect x="27" y="11" width="3" height="18" fill="#222222" />
    </svg>
  );
}
