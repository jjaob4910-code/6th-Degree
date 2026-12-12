// Inline SVG icons (no icon fonts, no emojis).
type P = { size?: number };
const base = (size = 20) => ({ width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true });
export const SearchIcon = ({ size }: P) => <svg {...base(size)}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>;
export const BackIcon = ({ size }: P) => <svg {...base(size)}><path d="M15 18l-6-6 6-6" /></svg>;
export const InfoIcon = ({ size }: P) => <svg {...base(size)}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>;
export const HelpIcon = ({ size }: P) => <svg {...base(size)}><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01" /></svg>;
export const ChartIcon = ({ size }: P) => <svg {...base(size)}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>;
export const CloseIcon = ({ size }: P) => <svg {...base(size)}><path d="M6 6l12 12M18 6 6 18" /></svg>;
export const TargetIcon = ({ size }: P) => <svg {...base(size)}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></svg>;
export const ArrowIcon = ({ size }: P) => <svg {...base(size)}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
export const ShareIcon = ({ size }: P) => <svg {...base(size)}><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13" /></svg>;
export const DownloadIcon = ({ size }: P) => <svg {...base(size)}><path d="M12 3v12M7 10l5 5 5-5M4 20h16" /></svg>;
export const CopyIcon = ({ size }: P) => <svg {...base(size)}><rect x="9" y="9" width="11" height="11" rx="1.5" /><path d="M5 15V5a1 1 0 0 1 1-1h10" /></svg>;
export const CalendarIcon = ({ size }: P) => <svg {...base(size)}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>;
export const SoundOnIcon = ({ size }: P) => <svg {...base(size)}><path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></svg>;
export const SoundOffIcon = ({ size }: P) => <svg {...base(size)}><path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M17 9l5 6M22 9l-5 6" /></svg>;
export const MoreIcon = ({ size }: P) => <svg {...base(size)}><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></svg>;
export const Logo = () => (
  <svg width="46" height="24" viewBox="0 0 46 24" aria-hidden="true" fill="none" strokeWidth="3.4" strokeLinecap="round">
    <path d="M4 12 C 14 -2, 6 26, 17 12" stroke="#e8743b" />
    <path d="M17 12 C 28 -2, 20 26, 30 12" stroke="#3c9a50" />
    <path d="M30 12 C 41 -2, 33 26, 42 12" stroke="#4a7be0" />
    <circle cx="4" cy="12" r="3.4" fill="currentColor" stroke="none" />
    <circle cx="42" cy="12" r="3.4" fill="currentColor" stroke="none" />
  </svg>
);
