/**
 * Real hospital names from the seeded OpenStreetMap network, as a moving
 * typographic band. Decorative: names only, no capacity claims.
 */
const NAMES = [
  "Sion",
  "B.Y.L. Nair",
  "J. J.",
  "St George",
  "Cama & Albless",
  "Nowrosjee Wadia",
  "Kasturba",
  "Rajawadi",
  "K B Bhabha",
  "V.N. Desai",
  "M.W. Desai",
  "Shatabdi",
  "Bombay Hospital",
  "Jaslok",
  "Breach Candy",
  "Saifee",
  "Reliance Foundation",
  "Lilavati",
  "Holy Family",
  "S.L. Raheja",
  "Kokilaben",
  "Nanavati",
  "P.D. Hinduja",
  "Apollo Spectra",
  "Fortis Mulund",
];

export function HospitalTicker() {
  return (
    <div className="gh-marquee overflow-hidden border-t border-white/25 py-4" aria-hidden="true">
      <div className="gh-marquee-track items-center">
        {[0, 1].map((dupe) => (
          <div key={dupe} className={dupe ? "gh-marquee-dupe flex items-center" : "flex items-center"}>
            {NAMES.map((name) => (
              <span key={name} className="flex items-center">
                <span className="whitespace-nowrap px-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/90">
                  {name}
                </span>
                <span className="text-[11px] font-medium text-white/40">+</span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
