/** Petits pictogrammes au trait (24×24, couleur héritée). */
const base = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

export const Glyph = {
  crown: (c = "h-4 w-4") => (
    <svg {...base} className={c}><path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 11H5z" /><path d="M5 19h14" /></svg>
  ),
  shield: (c = "h-4 w-4") => (
    <svg {...base} className={c}><path d="M12 3 20 6v6c0 5-3.4 8.3-8 9.5C7.4 20.3 4 17 4 12V6z" /><path d="m9 12 2 2 4-4" /></svg>
  ),
  swords: (c = "h-4 w-4") => (
    <svg {...base} className={c}><path d="M14.5 17.5 3 6V3h3l11.5 11.5" /><path d="m13 19 6-6M16 16l4 4M19 21l2-2" /><path d="M9.5 6.5 14 2h3v3l-4.5 4.5" /><path d="M5 14 3 16l2 2 2-2" /></svg>
  ),
  castle: (c = "h-4 w-4") => (
    <svg {...base} className={c}><path d="M4 21V9h3V6h2v3h2V4h2v5h2V6h2v3h3v12z" /><path d="M10 21v-4a2 2 0 0 1 4 0v4" /></svg>
  ),
  users: (c = "h-4 w-4") => (
    <svg {...base} className={c}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.7 3 2.4 3.5 5.2" /></svg>
  ),
  flag: (c = "h-4 w-4") => (
    <svg {...base} className={c}><path d="M5 21V4" /><path d="M5 4h11l-2 4 2 4H5" /></svg>
  ),
  hourglass: (c = "h-4 w-4") => (
    <svg {...base} className={c}><path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9" /></svg>
  ),
  trend: (c = "h-4 w-4") => (
    <svg {...base} className={c}><path d="m3 17 6-6 4 4 8-8" /><path d="M15 7h6v6" /></svg>
  ),
  arrows: (c = "h-4 w-4") => (
    <svg {...base} className={c}><path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" /></svg>
  ),
  gift: (c = "h-4 w-4") => (
    <svg {...base} className={c}><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M5 12v9h14v-9M12 8v13" /><path d="M12 8c-1.5-3.5-5-4-5.5-2S9 8 12 8c3 0 5-.5 5.5-2s-4-1.5-5.5 2" /></svg>
  ),
  home: (c = "h-4 w-4") => (
    <svg {...base} className={c}><path d="m3 11 9-7 9 7" /><path d="M5 10v10h5v-6h4v6h5V10" /></svg>
  ),
  island: (c = "h-4 w-4") => (
    <svg {...base} className={c}><path d="M2 20c2.5-1.3 4.5-1.3 7 0s4.5 1.3 7 0 4.5-1.3 6 0" /><path d="M5 17c1-2.5 4-4 7-4s6 1.5 7 4" /><path d="M12 13V6" /><path d="M12 6c-1.5-2-4-2.5-6-1.5M12 6c1.5-2 4-2.5 6-1.5M12 6c-.5-2 .3-3.5 2-4" /></svg>
  ),
  search: (c = "h-4 w-4") => (
    <svg {...base} className={c}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
  ),
};
