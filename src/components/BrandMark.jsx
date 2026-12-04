import defaultLogo from '../assets/icon.png';

export function BrandMark({ logoUrl, companyName = 'AYN Studios', size = 36, className = '' }) {
  const src = logoUrl || defaultLogo;

  return (
    <div
      style={{ width: size, height: size }}
      className={`rounded-xl overflow-hidden shrink-0 bg-white/95 dark:bg-[#22251e] border border-[#e4e5df] dark:border-white/15 flex items-center justify-center p-1 shadow-xs ${className}`}
    >
      <img
        src={src}
        alt={`${companyName} logo`}
        referrerPolicy="no-referrer"
        className="w-full h-full object-contain select-none"
      />
    </div>
  );
}
