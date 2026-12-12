// Loading screen. index.html carries the same markup so it shows before the app's code arrives.
export function Splash({ text = "Finding today's connections" }: { text?: string }) {
  return (
    <div className="splash" role="status" aria-live="polite">
      <svg className="splash-logo" viewBox="0 -1 46 26" aria-hidden="true">
        <g fill="none" strokeWidth="3.4" strokeLinecap="round">
          <path d="M4 12 C 14 -2, 6 26, 17 12" stroke="#e8743b" />
          <path d="M17 12 C 28 -2, 20 26, 30 12" stroke="#3c9a50" />
          <path d="M30 12 C 41 -2, 33 26, 42 12" stroke="#4a7be0" />
        </g>
        <circle cx="4" cy="12" r="3.4" /><circle cx="42" cy="12" r="3.4" />
      </svg>
      <p className="splash-title">The Sixth Degree</p>
      <div className="splash-dots" aria-hidden="true"><i /><i /><i /><i /><i /><i /></div>
      <p className="splash-text">{text}</p>
    </div>
  );
}
