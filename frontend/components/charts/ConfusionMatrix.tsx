"use client";
import { useState } from "react";

/** Row-normalised confusion matrix drawn as an SVG grid with hover details. */
export function ConfusionMatrix({ labels, matrix, names }: { labels: string[]; matrix: number[][]; names: Record<string, string> }) {
  const [hover, setHover] = useState<[number, number] | null>(null);
  const n = labels.length;
  const cell = 12;
  const pad = 4;
  const size = n * cell;
  const rowSums = matrix.map((r) => r.reduce((a, b) => a + b, 0) || 1);
  const nm = (i: number) => names[labels[i]] ?? labels[i];

  const confusions: { t: number; p: number; c: number }[] = [];
  matrix.forEach((r, i) => r.forEach((c, j) => i !== j && c > 0 && confusions.push({ t: i, p: j, c })));
  confusions.sort((a, b) => b.c - a.c);

  return (
    <div className="grid gap-6 lg:grid-cols-[auto_1fr]">
      <div className="overflow-auto">
        <svg width={size + pad * 2} height={size + pad * 2} role="img" aria-label="Confusion matrix: rows are true classes, columns are predicted classes" onMouseLeave={() => setHover(null)}>
          <g transform={`translate(${pad},${pad})`}>
            {matrix.map((row, i) =>
              row.map((c, j) => {
                const v = c / rowSums[i];
                const fill = c === 0 ? "#15181b" : i === j ? `rgba(79,216,232,${0.25 + 0.75 * v})` : `rgba(255,138,61,${0.35 + 0.65 * v})`;
                return (
                  <rect
                    key={`${i}-${j}`}
                    x={j * cell}
                    y={i * cell}
                    width={cell - 1}
                    height={cell - 1}
                    fill={fill}
                    onMouseEnter={() => setHover([i, j])}
                    stroke={hover && (hover[0] === i || hover[1] === j) ? "#5d6670" : "none"}
                    strokeWidth={0.5}
                  />
                );
              }),
            )}
          </g>
        </svg>
        <p className="mt-2 font-mono text-[11px] text-steel-500">rows = true class · columns = predicted · {n}×{n}</p>
      </div>
      <div className="space-y-4 text-sm">
        <div className="min-h-[64px] border border-ink-700 p-3">
          {hover ? (
            <>
              <p className="label">Cell</p>
              <p className="mt-1">
                True <span className="text-steel-100">{nm(hover[0])}</span> → predicted <span className={hover[0] === hover[1] ? "text-signal" : "text-amber"}>{nm(hover[1])}</span>
              </p>
              <p className="font-mono text-xs text-steel-400">
                {matrix[hover[0]][hover[1]]} of {rowSums[hover[0]]} test images ({((matrix[hover[0]][hover[1]] / rowSums[hover[0]]) * 100).toFixed(1)}%)
              </p>
            </>
          ) : (
            <p className="text-steel-500">Hover a cell for details.</p>
          )}
        </div>
        <div>
          <p className="label mb-2">Most frequent confusions</p>
          {confusions.length === 0 ? (
            <p className="text-steel-500">None.</p>
          ) : (
            <ul className="space-y-1 font-mono text-xs">
              {confusions.slice(0, 10).map(({ t, p, c }) => (
                <li key={`${t}-${p}`} className="flex justify-between gap-3 border-b border-ink-800 py-1">
                  <span className="truncate text-steel-300">
                    {nm(t)} <span className="text-steel-500">→</span> {nm(p)}
                  </span>
                  <span className="text-amber">{c}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
