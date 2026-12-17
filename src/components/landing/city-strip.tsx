/**
 * Decorative Mumbai skyline that closes the landing page. The ambulance runs on
 * a dashed route line; motion is CSS-only and opt-in (see globals.css).
 */
export function CityStrip() {
  const back = [
    { x: 0, w: 64, h: 64 },
    { x: 72, w: 48, h: 92 },
    { x: 128, w: 70, h: 54 },
    { x: 206, w: 52, h: 84 },
    { x: 266, w: 62, h: 66 },
    { x: 336, w: 46, h: 96 },
    { x: 390, w: 72, h: 58 },
    { x: 470, w: 54, h: 78 },
    { x: 532, w: 66, h: 62 },
    { x: 606, w: 48, h: 90 },
    { x: 662, w: 70, h: 56 },
    { x: 740, w: 56, h: 80 },
    { x: 920, w: 64, h: 70 },
    { x: 992, w: 50, h: 88 },
    { x: 1050, w: 72, h: 60 },
    { x: 1130, w: 60, h: 82 },
  ];

  const front = [
    { x: -14, w: 92, h: 46 },
    { x: 86, w: 66, h: 66 },
    { x: 160, w: 92, h: 38 },
    { x: 260, w: 58, h: 74 },
    { x: 326, w: 100, h: 50 },
    { x: 434, w: 70, h: 34 },
    { x: 512, w: 86, h: 62 },
    { x: 606, w: 66, h: 44 },
    { x: 680, w: 74, h: 58 },
    { x: 910, w: 84, h: 40 },
    { x: 1002, w: 66, h: 70 },
    { x: 1076, w: 90, h: 48 },
    { x: 1174, w: 60, h: 64 },
  ];

  const lit = [
    [102, 132],
    [120, 132],
    [102, 150],
    [120, 150],
    [276, 124],
    [294, 124],
    [276, 142],
    [448, 158],
    [464, 158],
    [530, 144],
    [548, 144],
    [530, 162],
    [696, 142],
    [714, 142],
    [696, 160],
    [1018, 134],
    [1036, 134],
    [1018, 152],
    [1036, 152],
    [1092, 154],
    [1110, 154],
  ];

  return (
    <svg
      viewBox="0 0 1200 200"
      preserveAspectRatio="xMidYMax slice"
      className="block h-[110px] w-full sm:h-[170px]"
      aria-hidden="true"
    >
      {/* low sun */}
      <circle cx="985" cy="180" r="90" fill="var(--color-orange)" opacity="0.05" />
      <circle cx="985" cy="180" r="62" fill="var(--color-orange)" opacity="0.1" />
      {/* back skyline */}
      {back.map((b) => (
        <rect
          key={`b-${b.x}`}
          x={b.x}
          y={184 - b.h}
          width={b.w}
          height={b.h}
          rx="4"
          fill="var(--color-lavender-deep)"
          opacity="0.28"
        />
      ))}

      {/* front skyline */}
      {front.map((b) => (
        <rect
          key={`f-${b.x}`}
          x={b.x}
          y={184 - b.h}
          width={b.w}
          height={b.h}
          rx="5"
          fill="var(--color-plum)"
          opacity="0.88"
        />
      ))}
      {lit.map(([x, y]) => (
        <rect
          key={`w-${x}-${y}`}
          x={x}
          y={y}
          width="7"
          height="8"
          rx="1.5"
          fill="var(--color-lavender-soft)"
          opacity="0.5"
        />
      ))}

      {/* hospital, with the same ready-green cross the 3D scene uses */}
      <g>
        <ellipse cx="825" cy="190" rx="74" ry="6" fill="var(--color-warning)" opacity="0.16" />
        <rect x="760" y="96" width="130" height="88" rx="8" fill="var(--color-plum)" />
        <rect x="790" y="78" width="70" height="22" rx="6" fill="var(--color-plum)" />
        <rect x="817" y="112" width="16" height="44" rx="3" fill="var(--color-warning)" />
        <rect x="803" y="126" width="44" height="16" rx="3" fill="var(--color-warning)" />
        <rect x="770" y="112" width="9" height="11" rx="2" fill="var(--color-lavender-soft)" opacity="0.5" />
        <rect x="870" y="112" width="9" height="11" rx="2" fill="var(--color-lavender-soft)" opacity="0.5" />
        <rect x="812" y="158" width="26" height="26" rx="4" fill="var(--color-lavender-soft)" opacity="0.65" />
      </g>

      {/* rooftop water tank, a small Mumbai signature */}
      <g>
        <line x1="1019" y1="114" x2="1019" y2="107" stroke="var(--color-plum)" strokeWidth="1.5" />
        <line x1="1041" y1="114" x2="1041" y2="107" stroke="var(--color-plum)" strokeWidth="1.5" />
        <rect x="1014" y="103" width="32" height="7" rx="3" fill="var(--color-plum)" />
        <rect x="1018" y="97" width="24" height="7" rx="3" fill="var(--color-plum)" opacity="0.9" />
      </g>

      {/* antenna */}
      <line x1="358" y1="88" x2="358" y2="64" stroke="var(--color-plum)" strokeWidth="1.2" opacity="0.5" />
      <circle className="gh-beacon" cx="358" cy="63" r="2" fill="var(--color-orange)" opacity="0.9" />

      {/* street lamp */}
      <g>
        <line x1="520" y1="184" x2="520" y2="140" stroke="var(--color-plum)" strokeWidth="2" />
        <path d="M520 140q0-8 10-8h6" fill="none" stroke="var(--color-plum)" strokeWidth="2" strokeLinecap="round" />
        <circle cx="538" cy="132" r="10" fill="var(--color-orange)" opacity="0.14" />
        <circle cx="538" cy="132" r="3.5" fill="var(--color-orange)" opacity="0.85" />
      </g>

      {/* trees */}
      {[110, 300, 466, 650, 940, 1140].map((x) => (
        <g key={`t-${x}`}>
          <line x1={x} y1="184" x2={x} y2="172" stroke="var(--color-plum)" strokeWidth="1.5" opacity="0.45" />
          <circle cx={x} cy="168" r="7" fill="var(--color-warning)" opacity="0.45" />
        </g>
      ))}

      {/* birds */}
      <path
        d="M196 104c4-4 8-4 12 0M212 98c4-4 8-4 12 0M560 88c3-3 6-3 9 0"
        fill="none"
        stroke="var(--color-plum)"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.22"
      />

      {/* ground + route */}
      <rect x="0" y="184" width="1200" height="16" fill="var(--color-lavender-soft)" />
      <line
        x1="0"
        y1="192"
        x2="1200"
        y2="192"
        stroke="var(--color-orange)"
        strokeWidth="2"
        strokeDasharray="12 12"
        opacity="0.7"
      />

      {/* ambulance */}
      <g className="gh-ambulance" transform="translate(560 0)">
        <rect x="-30" y="162" width="60" height="22" rx="6" fill="#ffffff" stroke="var(--color-plum)" strokeOpacity="0.14" />
        <rect x="-30" y="171" width="60" height="4" fill="var(--color-orange)" opacity="0.9" />
        <rect x="2" y="168" width="11" height="3" rx="1" fill="var(--color-plum)" opacity="0.5" />
        <rect x="6" y="164" width="3" height="11" rx="1" fill="var(--color-plum)" opacity="0.5" />
        <rect x="-22" y="166" width="12" height="9" rx="2" fill="var(--color-lavender-soft)" />
        <circle className="gh-beacon" cx="-6" cy="157" r="3.5" fill="var(--color-orange)" />
        <circle cx="-17" cy="187" r="5" fill="var(--color-plum)" />
        <circle cx="17" cy="187" r="5" fill="var(--color-plum)" />
      </g>
    </svg>
  );
}
