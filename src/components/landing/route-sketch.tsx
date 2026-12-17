/**
 * Small cartographic sketch for the routing card: two candidate routes, one
 * blocked point, origin and destination. Decorative; the rows below carry the
 * accessible content.
 */
export function RouteSketch() {
  return (
    <svg viewBox="0 0 480 168" className="h-auto w-full" aria-hidden="true">
      <defs>
        <pattern id="rs-grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="1" fill="var(--color-plum)" opacity="0.08" />
        </pattern>
      </defs>
      <rect width="480" height="168" fill="url(#rs-grid)" />

      {/* alternative */}
      <path
        d="M 46 128 C 120 152, 214 124, 300 96 S 408 70, 432 54"
        fill="none"
        stroke="var(--color-plum-400)"
        strokeWidth="2"
        strokeDasharray="5 6"
        opacity="0.55"
      />
      {/* fastest */}
      <path
        d="M 46 128 C 128 112, 202 74, 300 58 S 404 44, 432 54"
        fill="none"
        stroke="var(--color-plum)"
        strokeWidth="2.6"
        strokeLinecap="round"
      />

      {/* blocked point on the alternative */}
      <g>
        <circle cx="300" cy="96" r="11" fill="var(--color-unavailable-soft)" />
        <path
          d="M295 91l10 10M305 91l-10 10"
          stroke="var(--color-unavailable)"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>

      {/* origin */}
      <g>
        <circle className="gh-node-ring" cx="46" cy="128" r="9" fill="none" stroke="var(--color-orange)" strokeWidth="2" />
        <circle cx="46" cy="128" r="7" fill="var(--color-orange)" stroke="#ffffff" strokeWidth="2.5" />
      </g>

      {/* destination */}
      <g>
        <rect x="418" y="40" width="28" height="28" rx="7" fill="var(--color-plum)" />
        <rect x="429" y="48" width="6" height="12" rx="1" fill="var(--color-warning)" />
        <rect x="426" y="51" width="12" height="6" rx="1" fill="var(--color-warning)" />
      </g>

      <text x="46" y="152" textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--color-plum)" fillOpacity="0.7">
        Sion
      </text>
      <text x="432" y="30" textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--color-plum)" fillOpacity="0.7">
        Kokilaben
      </text>
    </svg>
  );
}
