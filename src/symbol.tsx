import { drawVisual, GLYPH_SCALE, type Prim } from "./symbol-geometry";
import { GLIFOS_BRAVURA } from "./glifos-bravura";
import type { VisualSpec } from "./generator";

function PrimEl({ p }: { p: Prim }) {
  const stroke = "currentColor";
  switch (p.kind) {
    case "line":
      return <line x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} stroke={stroke} strokeWidth={p.w} strokeLinecap="round" />;
    case "ellipse":
      return (
        <ellipse
          cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry}
          fill={p.fill ? stroke : "none"} stroke={stroke} strokeWidth={p.fill ? 0 : 1.6}
          transform={`rotate(${p.rotate} ${p.cx} ${p.cy})`}
        />
      );
    case "path":
      return (
        <path
          d={`M ${p.pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(" L ")}${p.close ? " Z" : ""}`}
          fill={p.fill ? stroke : "none"} stroke={stroke} strokeWidth={p.w}
          strokeLinecap="round" strokeLinejoin="round"
        />
      );
    case "rect":
      return <rect x={p.x} y={p.y} width={p.w} height={p.h} fill={p.fill ? stroke : "none"} stroke={stroke} strokeWidth={p.fill ? 0 : 1.4} />;
    case "glyph": {
      const glifo = GLIFOS_BRAVURA[p.code];
      if (!glifo) return null;
      // caminho Bravura em unidades da fonte, y para cima: escala e vira
      return (
        <path
          d={glifo.d}
          fill={stroke}
          transform={`translate(${p.x} ${p.y}) scale(${GLYPH_SCALE} ${-GLYPH_SCALE})`}
        />
      );
    }
  }
}

export function MusicSymbol({ spec, label }: { spec: VisualSpec; label: string }) {
  const d = drawVisual(spec);
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${d.width} ${d.height}`}
      className="my-1 h-20 w-auto max-w-full text-[var(--text)]"
      preserveAspectRatio="xMidYMid meet"
    >
      {d.prims.map((p, i) => (
        <PrimEl key={i} p={p} />
      ))}
    </svg>
  );
}
