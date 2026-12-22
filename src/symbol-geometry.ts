// Geometria das questões visuais: pauta, hastes, linhas suplementares,
// barras e reguladores são linhas de gravação; TODO símbolo musical
// (clave, cabeça de nota, bandeirola, pausa, acidente, dígito da
// fórmula, fermata, ponto de repetição) é glifo Bravura/SMuFL do mesmo
// material do app de transcrição (glifos-bravura.ts) — nada desenhado
// à mão. A tela (SVG) e o PDF consomem as mesmas primitivas, então o
// impresso sai idêntico à tela.
//
// Coordenadas do desenho: x para a direita, y para baixo, espaço da
// pauta = 10. Glifo Bravura: espaço da pauta = 250 unidades da fonte,
// y para cima — escala 10/250 = 0.04, com inversão de y na renderização.

import type { VisualSpec } from "./generator";
import { GLIFOS_BRAVURA } from "./glifos-bravura";

export const GLYPH_SCALE = 10 / 250;

export type Prim =
  | { kind: "line"; x1: number; y1: number; x2: number; y2: number; w: number }
  | { kind: "ellipse"; cx: number; cy: number; rx: number; ry: number; fill: boolean; rotate: number }
  | { kind: "path"; pts: [number, number][]; fill: boolean; w: number; close?: boolean }
  | { kind: "rect"; x: number; y: number; w: number; h: number; fill: boolean }
  // Glifo Bravura com a origem SMuFL em (x, y) do desenho.
  | { kind: "glyph"; code: string; x: number; y: number };

export type Drawing = { width: number; height: number; prims: Prim[] };

const S = GLYPH_SCALE;
const line = (x1: number, y1: number, x2: number, y2: number, w = 1): Prim => ({ kind: "line", x1, y1, x2, y2, w });
const glyph = (code: string, x: number, y: number): Prim => ({ kind: "glyph", code, x, y });
const glyphWidth = (code: string): number => {
  const c = GLIFOS_BRAVURA[code]?.caixa;
  return c ? (c[2] - c[0]) * S : 0;
};

function bezier(p0: [number, number], p1: [number, number], p2: [number, number], p3: [number, number], n = 16): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    pts.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  return pts;
}

const TOP = 22;
function staff(prims: Prim[], x0: number, x1: number, top = TOP) {
  for (let i = 0; i < 5; i++) prims.push(line(x0, top + i * 10, x1, top + i * 10, 0.9));
}
// y de uma posição da pauta (pos 0 = 1ª linha, cada passo = meio espaço)
const yPos = (pos: number, top = TOP) => top + 40 - pos * 5;

const normFig = (f: string) => f.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// Cabeça + haste + bandeirola compostos como na folha (mesma receita do
// glifos.tsx da transcrição): haste de 25 de largura e 875 de
// comprimento (3,5 espaços), bandeirola no fim da haste.
const HEAD: Record<string, string> = {
  semibreve: "E0A2",
  minima: "E0A3",
  seminima: "E0A4",
  colcheia: "E0A4",
  semicolcheia: "E0A4",
  fusa: "E0A4",
};
const FLAG_UP: Record<string, string> = { colcheia: "E240", semicolcheia: "E242", fusa: "E244" };
const FLAG_DOWN: Record<string, string> = { colcheia: "E241", semicolcheia: "E243", fusa: "E245" };
const STEM_LEN = 875 * S;
const STEM_W = 25 * S;

function noteGlyph(prims: Prim[], cx: number, pos: number, figuraRaw: string, ponto = false, top = TOP) {
  const figura = normFig(figuraRaw);
  const y = yPos(pos, top);
  const headCode = HEAD[figura] ?? "E0A4";
  const headW = glyphWidth(headCode);
  const headLeft = cx - headW / 2;
  // linhas suplementares
  for (let p = 10; p <= pos; p += 2) prims.push(line(cx - 10, yPos(p, top), cx + 10, yPos(p, top), 0.9));
  for (let p = -2; p >= pos; p -= 2) prims.push(line(cx - 10, yPos(p, top), cx + 10, yPos(p, top), 0.9));
  prims.push(glyph(headCode, headLeft, y));
  if (figura !== "semibreve") {
    const up = pos < 5;
    if (up) {
      const stemX = headLeft + 283 * S;
      prims.push({ kind: "rect", x: stemX, y: y - STEM_LEN, w: STEM_W, h: STEM_LEN, fill: true });
      const flag = FLAG_UP[figura];
      if (flag) prims.push(glyph(flag, headLeft + 280 * S, y - STEM_LEN));
    } else {
      const stemX = headLeft;
      prims.push({ kind: "rect", x: stemX, y, w: STEM_W, h: STEM_LEN, fill: true });
      const flag = FLAG_DOWN[figura];
      if (flag) prims.push(glyph(flag, stemX, y + STEM_LEN));
    }
  }
  if (ponto) {
    // ponto de aumento: círculo de raio 50 da fonte, no espaço à direita
    // da cabeça (se a nota está numa linha, no espaço acima dela)
    prims.push({
      kind: "ellipse",
      cx: cx + headW / 2 + 5,
      cy: pos % 2 === 0 ? y - 5 : y,
      rx: 50 * S, ry: 50 * S, fill: true, rotate: 0,
    });
  }
}

const REST: Record<string, string> = {
  semibreve: "E4E3",
  minima: "E4E4",
  seminima: "E4E5",
  colcheia: "E4E6",
  semicolcheia: "E4E7",
  fusa: "E4E8",
};

function restGlyph(prims: Prim[], cx: number, figuraRaw: string, top = TOP) {
  const figura = normFig(figuraRaw);
  const code = REST[figura] ?? "E4E5";
  // Origem SMuFL: pausa de semibreve pendura da 4ª linha, a de mínima
  // apoia na 3ª linha, as demais centram na 3ª linha.
  const originY = figura === "semibreve" ? yPos(6, top) : yPos(4, top);
  prims.push(glyph(code, cx - glyphWidth(code) / 2, originY));
}

const ACCIDENTAL: Record<string, string> = {
  bemol: "E260",
  bequadro: "E261",
  sustenido: "E262",
};

function accidentalGlyph(prims: Prim[], xLeft: number, y: number, tipo: string) {
  prims.push(glyph(ACCIDENTAL[tipo] ?? "E262", xLeft, y));
}

// Clave com a origem SMuFL na linha que ela fixa: Sol na 2ª linha,
// Fá na 4ª linha (os dois pontos do glifo abraçam essa linha),
// Dó na 3ª linha.
const CLEF: Record<string, { code: string; pos: number }> = {
  sol: { code: "E050", pos: 2 },
  fa: { code: "E062", pos: 6 },
  do: { code: "E05C", pos: 4 },
};

function clefGlyph(prims: Prim[], xLeft: number, clave: string, top = TOP): number {
  const c = CLEF[clave] ?? CLEF.sol;
  if (!c) return 0;
  prims.push(glyph(c.code, xLeft, yPos(c.pos, top)));
  return glyphWidth(c.code);
}

function digitGlyph(prims: Prim[], cx: number, cy: number, digit: number) {
  const code = `E08${Math.min(9, Math.max(0, digit))}`;
  const caixa = GLIFOS_BRAVURA[code]?.caixa;
  const left = caixa ? cx - ((caixa[0] + caixa[2]) / 2) * S : cx;
  prims.push(glyph(code, left, cy));
}

// Barras são retângulos de gravação (como o Verovio as desenha);
// os pontos da repetição são o glifo E044.
function barlineGlyph(prims: Prim[], bx: number, tipo: string, top = TOP) {
  const thin = (x: number) => prims.push({ kind: "rect", x, y: top, w: 1.2, h: 40, fill: true });
  const thick = (x: number) => prims.push({ kind: "rect", x, y: top, w: 5, h: 40, fill: true });
  if (tipo === "barra_simples") {
    thin(bx);
  } else if (tipo === "barra_dupla") {
    thin(bx - 4);
    thin(bx + 2);
  } else if (tipo === "barra_final") {
    thin(bx - 7);
    thick(bx);
  } else if (tipo === "repeticao") {
    thin(bx - 7);
    thick(bx);
    const mid = yPos(4, top);
    prims.push(glyph("E044", bx - 15, mid - 5));
    prims.push(glyph("E044", bx - 15, mid + 5));
  }
}

// Fórmula de compasso solta (sem pauta), para entrar no meio da frase
// do enunciado: dígitos Bravura centrados em cada metade, como na
// pauta — numerador de dois dígitos (12/8) lado a lado.
export function drawFormula(numerador: number, denominador: number): Drawing {
  const prims: Prim[] = [];
  const digitos = (n: number) => String(Math.max(0, Math.trunc(n))).split("").map(Number);
  const cima = digitos(numerador);
  const baixo = digitos(denominador);
  const passo = 15;
  const largura = Math.max(cima.length, baixo.length) * passo + 4;
  const desenha = (ds: number[], cy: number) => {
    const inicio = largura / 2 - ((ds.length - 1) * passo) / 2;
    ds.forEach((d, i) => digitGlyph(prims, inicio + i * passo, cy, d));
  };
  desenha(cima, 10);
  desenha(baixo, 30);
  return { width: largura, height: 40, prims };
}

// Barra de compasso solta num trecho curto de pauta, para a questão
// de associação (simples/dupla/final ao lado do nome).
export function drawBarra(tipo: string): Drawing {
  const prims: Prim[] = [];
  const top = 2;
  staff(prims, 2, 54, top);
  barlineGlyph(prims, 40, `barra_${tipo}`, top);
  return { width: 56, height: 44, prims };
}

const SHARP_POS = [8, 5, 9, 6, 3, 7, 4];
const FLAT_POS = [4, 7, 3, 6, 2, 5, 1];

export function drawVisual(spec: VisualSpec): Drawing {
  const prims: Prim[] = [];
  const top = TOP;
  switch (spec.kind) {
    case "figura": {
      staff(prims, 8, 96, top);
      noteGlyph(prims, 48, 3, spec.figura ?? "seminima", spec.ponto, top);
      return { width: 104, height: 90, prims };
    }
    case "pausa": {
      staff(prims, 8, 96, top);
      restGlyph(prims, 52, spec.figura ?? "seminima", top);
      return { width: 104, height: 90, prims };
    }
    case "acidente": {
      staff(prims, 8, 104, top);
      accidentalGlyph(prims, 36, yPos(4, top), spec.acidente ?? "sustenido");
      noteGlyph(prims, 62, 4, "seminima", false, top);
      return { width: 112, height: 90, prims };
    }
    case "clave": {
      staff(prims, 8, 96, top);
      clefGlyph(prims, 34, spec.clave ?? "sol", top);
      return { width: 104, height: 90, prims };
    }
    case "armadura": {
      const qtd = Math.min(7, Math.max(1, spec.qtd ?? 1));
      const startX = 50;
      const spacing = 11.5;
      const width = startX + qtd * spacing + 8;
      staff(prims, 8, width - 8, top);
      clefGlyph(prims, 14, "sol", top);
      const posicoes = spec.acidente === "bemol" ? FLAT_POS : SHARP_POS;
      for (let i = 0; i < qtd; i++) {
        accidentalGlyph(prims, startX + i * spacing, yPos(posicoes[i] ?? 4, top), spec.acidente ?? "sustenido");
      }
      return { width, height: 90, prims };
    }
    case "compasso": {
      const notas = spec.notas ?? [];
      const startX = spec.formula ? 92 : 72;
      const spacing = 38;
      const width = Math.max(150, startX + Math.max(0, notas.length - 1) * spacing + 40);
      staff(prims, 8, width - 8, top);
      clefGlyph(prims, 12, spec.clave ?? "sol", top);
      if (spec.formula) {
        // dígitos Bravura centrados em cada metade da pauta
        digitGlyph(prims, 56, top + 10, spec.formula[0]);
        digitGlyph(prims, 56, top + 30, spec.formula[1]);
      }
      notas.forEach((n, i) => {
        const x = startX + i * spacing;
        if (n.pausa) restGlyph(prims, x, n.figura, top);
        else noteGlyph(prims, x, n.pos, n.figura, n.ponto, top);
      });
      barlineGlyph(prims, width - 16, "barra_simples", top);
      return { width, height: 90, prims };
    }
    case "simbolo": {
      staff(prims, 8, 142, top);
      const s = spec.simbolo ?? "";
      if (s === "fermata") {
        // nota com haste para baixo, fermata livre sobre a pauta
        noteGlyph(prims, 75, 5, "seminima", false, top);
        const code = "E4C0";
        prims.push(glyph(code, 75 - glyphWidth(code) / 2, top - 5));
      } else if (s === "ligadura") {
        noteGlyph(prims, 52, 5, "seminima", false, top);
        noteGlyph(prims, 98, 5, "seminima", false, top);
        // arco afunilado sobre as cabeças, como o da folha
        const y = yPos(5, top) - 9;
        prims.push({
          kind: "path", fill: true, w: 0, close: true,
          pts: [
            ...bezier([52, y], [64, y - 15], [86, y - 15], [98, y], 16),
            ...bezier([98, y], [86, y - 11.5], [64, y - 11.5], [52, y], 16),
          ],
        });
      } else if (s === "crescendo" || s === "decrescendo") {
        noteGlyph(prims, 40, 4, "seminima", false, top);
        noteGlyph(prims, 112, 4, "seminima", false, top);
        const y = top + 54;
        if (s === "crescendo") {
          prims.push(line(36, y, 116, y - 8, 1.2));
          prims.push(line(36, y, 116, y + 8, 1.2));
        } else {
          prims.push(line(36, y - 8, 116, y, 1.2));
          prims.push(line(36, y + 8, 116, y, 1.2));
        }
      } else {
        noteGlyph(prims, 44, 4, "seminima", false, top);
        noteGlyph(prims, 72, 5, "seminima", false, top);
        barlineGlyph(prims, 118, s, top);
      }
      return { width: 150, height: 92, prims };
    }
  }
}

// ---------- Leitura do caminho Bravura (para o PDF desenhar o mesmo
// glifo como vetor, sem embutir fonte) ----------

export type GlyphSegment =
  | { t: "M" | "L"; x: number; y: number }
  | { t: "C"; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { t: "Z" };

const segmentCache = new Map<string, GlyphSegment[]>();

export function glyphSegments(code: string): GlyphSegment[] {
  const cached = segmentCache.get(code);
  if (cached) return cached;
  const d = GLIFOS_BRAVURA[code]?.d ?? "";
  const toks = d.match(/[MLCSHVZmlcshvz]|-?\d*\.?\d+/g) ?? [];
  const segs: GlyphSegment[] = [];
  let i = 0;
  let cmd = "";
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  let pc: [number, number] | null = null;
  const num = () => parseFloat(toks[i++] ?? "0");
  while (i < toks.length) {
    const tok = toks[i] ?? "";
    if (/[A-Za-z]/.test(tok)) {
      cmd = tok;
      i++;
    }
    const rel = cmd !== "" && cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    if (C === "Z") {
      segs.push({ t: "Z" });
      x = sx;
      y = sy;
      pc = null;
      cmd = "";
    } else if (C === "M" || C === "L") {
      let nx = num();
      let ny = num();
      if (rel) {
        nx += x;
        ny += y;
      }
      x = nx;
      y = ny;
      if (C === "M") {
        sx = x;
        sy = y;
        cmd = rel ? "l" : "L";
      }
      segs.push({ t: C, x, y });
      pc = null;
    } else if (C === "H") {
      let nx = num();
      if (rel) nx += x;
      x = nx;
      segs.push({ t: "L", x, y });
      pc = null;
    } else if (C === "V") {
      let ny = num();
      if (rel) ny += y;
      y = ny;
      segs.push({ t: "L", x, y });
      pc = null;
    } else if (C === "C") {
      let x1 = num();
      let y1 = num();
      let x2 = num();
      let y2 = num();
      let x3 = num();
      let y3 = num();
      if (rel) {
        x1 += x; y1 += y; x2 += x; y2 += y; x3 += x; y3 += y;
      }
      segs.push({ t: "C", x1, y1, x2, y2, x: x3, y: y3 });
      pc = [x2, y2];
      x = x3;
      y = y3;
    } else if (C === "S") {
      let x2 = num();
      let y2 = num();
      let x3 = num();
      let y3 = num();
      if (rel) {
        x2 += x; y2 += y; x3 += x; y3 += y;
      }
      const x1 = pc ? 2 * x - pc[0] : x;
      const y1 = pc ? 2 * y - pc[1] : y;
      segs.push({ t: "C", x1, y1, x2, y2, x: x3, y: y3 });
      pc = [x2, y2];
      x = x3;
      y = y3;
    } else {
      break;
    }
  }
  segmentCache.set(code, segs);
  return segs;
}
