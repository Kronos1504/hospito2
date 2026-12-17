/** Circular safety seal, drawn rather than stamped as an image. */
export function SafetySeal() {
  return (
    <svg viewBox="0 0 132 132" className="size-[112px] -rotate-6" aria-hidden="true">
      <defs>
        <path id="seal-arc" d="M 66 66 m -46 0 a 46 46 0 1 1 92 0" />
      </defs>
      <circle cx="66" cy="66" r="62" fill="none" stroke="var(--color-plum)" strokeOpacity="0.35" />
      <circle cx="66" cy="66" r="53" fill="none" stroke="var(--color-plum)" strokeOpacity="0.28" strokeDasharray="2 5" />
      <text
        fontSize="7"
        fontWeight="600"
        letterSpacing="0.9"
        fill="var(--color-plum)"
        fillOpacity="0.8"
      >
        <textPath href="#seal-arc" startOffset="50%" textAnchor="middle">
          HUMAN APPROVAL · NO GUESSING
        </textPath>
      </text>
      <path
        d="M52 67l10 10 20-22"
        fill="none"
        stroke="var(--color-plum)"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <text x="66" y="96" textAnchor="middle" fontSize="7" fontWeight="600" letterSpacing="1.6" fill="var(--color-plum)" fillOpacity="0.65">
        GOLDEN HOUR
      </text>
    </svg>
  );
}
