import { useId } from "react";

/** Blason C2M : écu bleu nuit, couronne et liseré or. */
export function Crest({ className = "h-9 w-9" }: { className?: string }) {
  const uid = useId().replace(/:/g, "");
  const gold = `crest-gold-${uid}`;
  const field = `crest-field-${uid}`;
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <defs>
        <linearGradient id={gold} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe2a0" />
          <stop offset=".5" stopColor="#e8b84a" />
          <stop offset="1" stopColor="#a8781f" />
        </linearGradient>
        <linearGradient id={field} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1d2b4f" />
          <stop offset="1" stopColor="#0b1224" />
        </linearGradient>
      </defs>
      <path d="M24 3 42 10v12c0 11.5-7.8 19.6-18 23C13.8 41.6 6 33.5 6 22V10z" fill={`url(#${field})`} stroke={`url(#${gold})`} strokeWidth="2" />
      <path d="M24 8.5 37 13.6V22c0 8.6-5.6 14.8-13 17.6C16.6 36.8 11 30.6 11 22v-8.4z" fill="none" stroke="#e8b84a55" strokeWidth="1" />
      <path d="m13.5 28 3-12 5 5.5L24 13l2.5 8.5 5-5.5 3 12z" fill={`url(#${gold})`} />
      <rect x="13.5" y="29.5" width="21" height="3" rx="1" fill={`url(#${gold})`} />
      <circle cx="24" cy="13" r="1.6" fill="#ffe2a0" />
    </svg>
  );
}
