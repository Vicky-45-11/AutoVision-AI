/**
 * Site-wide automotive backdrop: a graded workshop photo, asphalt, an engineering-drawing grid, a faint
 * tachometer, an original sedan blueprint and long-exposure light trails.
 * Purely decorative (aria-hidden), fixed behind every page, no JS.
 */
const TICKS = Array.from({ length: 41 }, (_, i) => i);

export function AutoBackdrop() {
  return (
    <div aria-hidden className="av-backdrop">
      {/* graded workshop photo (Unsplash licence), slow push-in, with a sweeping overhead light */}
      <div className="av-bd-photo" />
      <div className="av-bd-light" />
      <div className="av-bd-asphalt" />
      <div className="av-bd-grid" />

      {/* tachometer arc, top left */}
      <svg className="av-bd-tach" viewBox="-200 -200 400 400">
        <circle r="186" fill="none" stroke="currentColor" strokeWidth="1" opacity=".5" />
        <circle r="150" fill="none" stroke="currentColor" strokeWidth=".6" strokeDasharray="2 6" opacity=".6" />
        {TICKS.map((i) => {
          const a = ((-225 + i * (270 / 40)) * Math.PI) / 180;
          const major = i % 5 === 0;
          const r1 = major ? 158 : 168;
          return (
            <line key={i} x1={Math.cos(a) * r1} y1={Math.sin(a) * r1} x2={Math.cos(a) * 180} y2={Math.sin(a) * 180} stroke={i >= 34 ? "#ff5d5d" : "currentColor"} strokeWidth={major ? 2 : 1} />
          );
        })}
        {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
          const a = ((-225 + n * (270 / 8)) * Math.PI) / 180;
          return (
            <text key={n} x={Math.cos(a) * 128} y={Math.sin(a) * 128 + 6} textAnchor="middle" fontSize="18" fill="currentColor" fontFamily="var(--font-jetbrains), monospace">
              {n}
            </text>
          );
        })}
        <g className="av-bd-needle">
          <line x1="0" y1="0" x2="0" y2="-150" stroke="var(--color-gold)" strokeWidth="2.5" strokeLinecap="round" />
        </g>
        <circle r="9" fill="currentColor" />
        <text y="60" textAnchor="middle" fontSize="11" letterSpacing="3" fill="currentColor" fontFamily="var(--font-jetbrains), monospace">
          × 1000 R/MIN
        </text>
      </svg>

      {/* original sedan side-elevation blueprint, bottom right */}
      <svg className="av-bd-car" viewBox="0 0 1200 460" fill="none" stroke="currentColor" strokeLinejoin="round" strokeLinecap="round">
        <path className="av-bd-draw" strokeWidth="2" d="M60 300 L60 252 Q66 228 118 216 L330 194 Q420 122 520 106 L760 100 Q852 106 932 180 L1080 200 Q1132 210 1142 246 L1142 300 L1012 300 A92 92 0 0 0 828 300 L392 300 A92 92 0 0 0 208 300 Z" />
        <path strokeWidth="1.4" d="M362 194 Q440 132 526 121 L618 118 L618 194 Z M640 118 L756 116 Q822 122 880 190 L640 194 Z" />
        <path strokeWidth="1" opacity=".7" d="M630 118 L630 296 M372 200 L372 296 M890 196 L890 292 M640 236 L680 236 M392 236 L432 236" />
        <path strokeWidth="1.4" d="M1090 214 L1136 226 L1138 248 L1096 244 Z M64 254 L100 246 L102 266 L64 270 Z" />
        {[300, 920].map((cx) => (
          <g key={cx} className="av-bd-wheel" style={{ transformOrigin: `${cx}px 300px` }}>
            <circle cx={cx} cy="300" r="80" strokeWidth="2" />
            <circle cx={cx} cy="300" r="56" strokeWidth="1.2" />
            <circle cx={cx} cy="300" r="40" strokeWidth=".8" strokeDasharray="3 5" />
            <circle cx={cx} cy="300" r="12" strokeWidth="1.4" />
            {[0, 72, 144, 216, 288].map((d) => {
              const a = (d * Math.PI) / 180;
              return <line key={d} x1={cx + Math.cos(a) * 14} y1={300 + Math.sin(a) * 14} x2={cx + Math.cos(a) * 54} y2={300 + Math.sin(a) * 54} strokeWidth="1.2" />;
            })}
          </g>
        ))}
        {/* ground and dimension lines */}
        <path strokeWidth="1" opacity=".6" d="M20 380 L1180 380" strokeDasharray="10 8" />
        <g strokeWidth="1" opacity=".8">
          <path d="M300 404 L920 404 M300 396 L300 412 M920 396 L920 412 M300 380 L300 396 M920 380 L920 396" />
          <path d="M60 40 L1142 40 M60 32 L60 48 M1142 32 L1142 48" />
          <path d="M1170 100 L1170 380 M1162 100 L1178 100 M1162 380 L1178 380" />
        </g>
        <g fill="currentColor" stroke="none" fontFamily="var(--font-jetbrains), monospace" fontSize="13" letterSpacing="4">
          <text x="610" y="432" textAnchor="middle">WHEELBASE</text>
          <text x="601" y="28" textAnchor="middle">OVERALL LENGTH</text>
          <text x="60" y="452">AV-01 · SIDE ELEVATION · NOT TO SCALE</text>
        </g>
      </svg>

      {/* long-exposure traffic trails */}
      <div className="av-bd-trails">
        {[
          ["head", 18, 0, 9],
          ["tail", 34, 3.5, 11],
          ["head", 52, 6, 13],
          ["tail", 66, 1.5, 10],
          ["head", 80, 8, 12],
        ].map(([kind, top, delay, dur], i) => (
          <span key={i} className={`av-bd-trail av-bd-${kind}`} style={{ top: `${top}%`, animationDelay: `${delay}s`, animationDuration: `${dur}s` }} />
        ))}
      </div>
      <div className="av-bd-road" />
      <div className="av-bd-vignette" />
    </div>
  );
}
