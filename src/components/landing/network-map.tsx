/**
 * Decorative network sketch for the orange band: real hospitals as nodes, one
 * highlighted route. Marked aria-hidden because the numbers beside it carry
 * the same information.
 */
const NODES: [number, number][] = [
  [40, 70], [78, 42], [112, 96], [150, 64], [186, 110], [224, 74], [266, 40], [300, 92],
  [338, 58], [372, 120], [408, 86], [446, 52], [470, 118], [70, 150], [132, 168], [196, 146],
  [258, 172], [320, 138], [382, 166], [444, 150], [36, 210], [100, 236], [176, 214], [250, 242],
  [316, 208], [392, 232], [458, 204],
];

const LINKS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10],
  [10, 11], [11, 12], [0, 13], [13, 14], [14, 15], [15, 16], [16, 17], [17, 18],
  [18, 19], [19, 12], [20, 21], [21, 22], [22, 23], [23, 24], [24, 25], [25, 26],
  [26, 12], [20, 13], [21, 14], [22, 15], [23, 16], [24, 17], [25, 18], [26, 19],
];

export function NetworkMap() {
  return (
    <div className="relative rounded-[28px] border border-white/30 bg-[var(--color-card-primary)]/[0.1] p-3">
      <svg viewBox="0 0 520 280" className="h-auto w-full" aria-hidden="true">
        {LINKS.map(([a, b]) => (
          <line
            key={`l-${a}-${b}`}
            x1={NODES[a][0]}
            y1={NODES[a][1]}
            x2={NODES[b][0]}
            y2={NODES[b][1]}
            stroke="#ffffff"
            strokeOpacity="0.24"
            strokeWidth="1"
          />
        ))}

        {/* one highlighted route: scene → capable hospital */}
        <path
          d="M 100 236 C 170 196, 270 110, 462 52"
          className="gh-route-dash"
          fill="none"
          stroke="#ffffff"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray="2 9"
          opacity="0.9"
        />

        {NODES.map(([x, y], i) => (
          <circle
            key={`n-${i}`}
            cx={x}
            cy={y}
            r={i === 12 ? 5 : 3}
            fill="#ffffff"
            fillOpacity={i === 12 ? 0.95 : 0.6}
          />
        ))}

        {/* incident */}
        <g>
          <circle className="gh-node-ring" cx="100" cy="236" r="7" fill="none" stroke="#ffffff" strokeWidth="2" />
          <circle cx="100" cy="236" r="6" fill="var(--color-plum)" stroke="#ffffff" strokeWidth="2" />
        </g>

        {/* capable hospital */}
        <g>
          <circle cx="470" cy="40" r="16" fill="#ffffff" />
          <rect x="464" y="31" width="12" height="4" rx="1" fill="var(--color-orange-deep)" />
          <rect x="468" y="27" width="4" height="12" rx="1" fill="var(--color-orange-deep)" />
        </g>

        <text x="100" y="262" textAnchor="middle" fill="#ffffff" fillOpacity="0.95" fontSize="11" fontWeight="600">
          Sion
        </text>
        <text x="470" y="74" textAnchor="middle" fill="#ffffff" fillOpacity="0.95" fontSize="11" fontWeight="600">
          Kokilaben
        </text>
      </svg>
    </div>
  );
}
