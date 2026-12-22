// PDF A4 gerado no aparelho, sem biblioteca: fontes padrão Helvetica em
// WinAnsi (acentos do português ok). ♯/♭ não existem nessa codificação e
// viram #/b só no texto do PDF. Os símbolos musicais das questões
// visuais são os glifos Bravura do app de transcrição desenhados como
// vetor a partir dos mesmos caminhos da tela (sem embutir fonte),
// então o impresso sai idêntico à tela.

import { drawBarra, drawFormula, drawVisual, glyphSegments, GLYPH_SCALE, type Drawing } from "./symbol-geometry";
import { ehAlternativaFigura, normalizarQuestaoLayout } from "./questao-layout";
import type { VisualSpec } from "./generator";

export type ExamQuestion = {
  visual?: VisualSpec | null;
  origem?: string;
  id: string;
  periodo: number;
  fase: number;
  item: string;
  titulo_topico: string;
  pagina_ref: number;
  tipo: string;
  dificuldade: string;
  enunciado: string;
  alternativas: string[] | null;
  resposta: string;
  explicacao_curta: string;
  conferir_gabarito: boolean;
  modulo?: string;
  tema?: string;
  fonte?: string;
  nivel?: number;
  imagens?: { arquivo: string; largura: number; altura: number; alt: number | null }[];
};

// Bytes JPEG das imagens do caderno, pré-carregados pela tela (arquivo -> bytes).
export type ImageBytes = Map<string, Uint8Array>;

export type ExamMeta = {
  nome: string;
  turma: string;
  periodo: number | null;
  data: string | null; // yyyy-mm-dd
  versao: "A" | "B";
};

const LETRAS = ["A", "B", "C", "D", "E"];

// Versão A: ordem montada, alternativas como estão no banco.
// Versão B: questões e alternativas embaralhadas (semente fixa por prova,
// então gerar de novo sai igual e o gabarito B corresponde).
export function versionQuestions(questions: ExamQuestion[], meta: ExamMeta): ExamQuestion[] {
  // Prova salva antes da correção de layout (parênteses achatados,
  // figura de alternativa sem marcador) sai corrigida também no PDF.
  questions = questions.map((q) => normalizarQuestaoLayout(q));
  if (meta.versao === "A") return questions;
  let seed = 2166136261;
  const key = meta.nome + questions.map((q) => q.id).join(",");
  for (let i = 0; i < key.length; i++) {
    seed ^= key.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const rand = () => {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822507);
    seed = Math.imul(seed ^ (seed >>> 13), 3266489909);
    return ((seed ^= seed >>> 16) >>> 0) / 4294967296;
  };
  const shuffle = <T,>(arr: T[]): T[] => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = a[i] as T;
      a[i] = a[j] as T;
      a[j] = tmp;
    }
    return a;
  };
  return shuffle(questions).map((q) => {
    if (q.tipo !== "multipla_escolha" || !q.alternativas || q.alternativas.length < 2) return q;
    const correctIdx = LETRAS.indexOf(q.resposta.trim().toUpperCase());
    const order = shuffle(q.alternativas.map((_, i) => i));
    return {
      ...q,
      alternativas: order.map((i) => q.alternativas?.[i] ?? ""),
      // Sem gabarito conferido (resposta vazia) continua sem gabarito na versão B.
      resposta: correctIdx >= 0 ? (LETRAS[order.indexOf(correctIdx)] ?? q.resposta) : q.resposta,
      imagens: (q.imagens ?? []).map((im) =>
        im.alt === null ? im : { ...im, alt: order.indexOf(im.alt) },
      ),
    };
  });
}

function sanitize(s: string): string {
  return s
    .replace(/♯/g, "#")
    .replace(/♭/g, "b")
    .replace(/♮/g, "")
    .replace(/−/g, "-")
    .replace(/≈/g, "~")
    .replace(/→/g, "->")
    .replace(/¾/g, "3/4")
    .replace(/¼/g, "1/4")
    .replace(/•/g, "-")
    .replace(/[—–]/g, "-")
    .replace(/·/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrap(text: string, size: number, widthPt: number): string[] {
  const maxChars = Math.max(10, Math.floor(widthPt / (size * 0.47)));
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let current = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (current && (current + " " + word).length > maxChars) {
        lines.push(current);
        current = word;
      } else {
        current = current ? current + " " + word : word;
      }
      while (current.length > maxChars) {
        lines.push(current.slice(0, maxChars));
        current = current.slice(maxChars);
      }
    }
    lines.push(current);
  }
  return lines;
}

type Op =
  | { kind: "text"; x: number; y: number; size: number; bold: boolean; text: string }
  | { kind: "line"; x1: number; x2: number; y: number; gray: number; width: number }
  | { kind: "seg"; x1: number; y1: number; x2: number; y2: number; width: number }
  | { kind: "path"; pts: [number, number][]; fill: boolean; width: number; close?: boolean }
  | { kind: "ellipse"; cx: number; cy: number; rx: number; ry: number; fill: boolean; rotate: number }
  | { kind: "rect"; x: number; y: number; w: number; h: number; fill: boolean }
  // Glifo Bravura: origem já em coordenadas do PDF, k = pontos por
  // unidade da fonte (y da fonte é para cima, o do PDF também).
  | { kind: "glyph"; code: string; x: number; y: number; k: number }
  | { kind: "image"; arquivo: string; x: number; y: number; w: number; h: number };

const PAGE_W = 595;
const PAGE_H = 842;
const MARGIN = 48;
const CONTENT_W = PAGE_W - MARGIN * 2;
const TOP = PAGE_H - 52;
const BOTTOM = 56;

// Largura aproximada em Helvetica, para posicionar o desenho inline
// (fórmula/barra) logo depois do trecho de texto da mesma linha.
function measureText(str: string, size: number, bold = false): number {
  let w = 0;
  for (const ch of str) {
    if ("ilj.,:;'| ".includes(ch)) w += 0.28;
    else if ("mwMW".includes(ch)) w += 0.86;
    else if (ch >= "0" && ch <= "9") w += 0.556;
    else if (ch === ch.toUpperCase() && ch !== ch.toLowerCase()) w += 0.67;
    else w += 0.5;
  }
  return w * size * (bold ? 1.1 : 1);
}

class PdfWriter {
  pages: Op[][] = [[]];
  y = TOP;
  constructor(private imageBytes: ImageBytes = new Map()) {}

  private ops(): Op[] {
    return this.pages[this.pages.length - 1] as Op[];
  }
  newPage() {
    this.pages.push([]);
    this.y = TOP;
  }
  ensure(height: number) {
    if (this.y - height < BOTTOM && this.ops().length > 0) this.newPage();
  }
  // Desenho Bravura (fórmula/barra) nas coordenadas do PDF.
  private drawing(d: Drawing, ox: number, oyTop: number, scale: number) {
    const X = (v: number) => ox + v * scale;
    const Y = (v: number) => oyTop - v * scale;
    for (const p of d.prims) {
      if (p.kind === "line") {
        this.ops().push({ kind: "seg", x1: X(p.x1), y1: Y(p.y1), x2: X(p.x2), y2: Y(p.y2), width: p.w * scale });
      } else if (p.kind === "path") {
        this.ops().push({ kind: "path", pts: p.pts.map(([px, py]) => [X(px), Y(py)] as [number, number]), fill: p.fill, width: p.w * scale, close: p.close });
      } else if (p.kind === "ellipse") {
        this.ops().push({ kind: "ellipse", cx: X(p.cx), cy: Y(p.cy), rx: p.rx * scale, ry: p.ry * scale, fill: p.fill, rotate: -p.rotate });
      } else if (p.kind === "rect") {
        this.ops().push({ kind: "rect", x: X(p.x), y: Y(p.y + p.h), w: p.w * scale, h: p.h * scale, fill: p.fill });
      } else if (p.kind === "glyph") {
        this.ops().push({ kind: "glyph", code: p.code, x: X(p.x), y: Y(p.y), k: GLYPH_SCALE * scale });
      }
    }
  }
  text(str: string, size = 11, bold = false, x = MARGIN, gapAfter = 0) {
    // [[formula:3/4]] / [[barra:simples]] viram desenho Bravura no
    // meio da linha; para a quebra de linha contam como 3 caracteres.
    const tokens: string[] = [];
    const prepared = str.replace(/\[\[(formula:\d+\/\d+|barra:(?:simples|dupla|final))\]\]/g, (_m, token: string) => {
      tokens.push(token);
      return `\u0001${tokens.length - 1}\u0002`;
    });
    // Linha com desenho inline quebra mais cedo: o desenho ocupa
    // mais que os 3 caracteres do marcador na contagem.
    const lines = wrap(prepared, size, (CONTENT_W - (x - MARGIN)) * (tokens.length ? 0.88 : 1));
    for (const line of lines) {
      const hasToken = line.includes("\u0001");
      this.ensure(hasToken ? size + 26 : size + 5);
      this.y -= hasToken ? size + 13 : size + 3;
      const baseline = this.y;
      let cursor = x;
      for (const part of line.split(/(\u0001\d+\u0002)/g)) {
        const tokenMatch = part.match(/^\u0001(\d+)\u0002$/);
        if (tokenMatch) {
          const token = tokens[Number(tokenMatch[1])] ?? "";
          const formula = token.match(/^formula:(\d+)\/(\d+)$/);
          const d = formula
            ? drawFormula(Number(formula[1]), Number(formula[2]))
            : drawBarra(token.replace("barra:", ""));
          const scale = 0.62;
          this.drawing(d, cursor + 1, baseline + 17, scale);
          cursor += d.width * scale + 3;
        } else if (part) {
          this.ops().push({ kind: "text", x: cursor, y: baseline, size, bold, text: part });
          cursor += measureText(part, size, bold);
        }
      }
      this.y -= hasToken ? 11 : 2;
    }
    this.y -= gapAfter;
  }
  // Marcador/letra com a figura da alternativa ao lado, na mesma
  // linha, em altura proporcional (nunca empilhada sem marcador).
  markerImage(
    marker: string,
    img: { arquivo: string; largura: number; altura: number },
    opts: { x?: number; size?: number; bold?: boolean; suffix?: string } = {},
  ) {
    const x = opts.x ?? MARGIN + 18;
    const size = opts.size ?? 11;
    if (!this.imageBytes.has(img.arquivo)) {
      this.text(marker + (opts.suffix ?? ""), size, opts.bold ?? false, x, 1);
      return;
    }
    const h = 44;
    const w = Math.min(250, (h * img.largura) / img.altura);
    this.ensure(h + 12);
    const top = this.y;
    const baseline = top - 29;
    this.ops().push({ kind: "text", x, y: baseline, size, bold: opts.bold ?? false, text: marker });
    const imgX = x + measureText(marker, size, opts.bold ?? false) + 10;
    this.ops().push({ kind: "image", arquivo: img.arquivo, x: imgX, y: top - h - 4, w, h });
    if (opts.suffix) {
      this.ops().push({ kind: "text", x: imgX + w + 10, y: baseline, size, bold: opts.bold ?? false, text: opts.suffix });
    }
    this.y = top - h - 10;
  }
  rule(gray = 0.75, width = 0.7, gapAfter = 8) {
    this.ensure(6 + gapAfter);
    this.y -= 4;
    this.ops().push({ kind: "line", x1: MARGIN, x2: PAGE_W - MARGIN, y: this.y, gray, width });
    this.y -= gapAfter;
  }
  answerLines(count: number, gapAfter = 10) {
    for (let i = 0; i < count; i++) {
      this.ensure(24);
      this.y -= 22;
      this.ops().push({ kind: "line", x1: MARGIN, x2: PAGE_W - MARGIN, y: this.y, gray: 0.72, width: 0.6 });
    }
    this.y -= gapAfter;
  }
  pauta(systems = 2, gapAfter = 12) {
    for (let s = 0; s < systems; s++) {
      this.ensure(52);
      this.y -= 10;
      for (let l = 0; l < 5; l++) {
        this.ops().push({
          kind: "line",
          x1: MARGIN,
          x2: PAGE_W - MARGIN,
          y: this.y - l * 8,
          gray: 0.35,
          width: 0.7,
        });
      }
      // Barra final da pauta.
      this.ops().push({ kind: "line", x1: PAGE_W - MARGIN, x2: PAGE_W - MARGIN, y: this.y, gray: 0.35, width: 0.7 });
      this.y -= 32 + 14;
    }
    this.y -= gapAfter;
  }
  visual(spec: VisualSpec) {
    const d = drawVisual(spec);
    const scale = Math.min(1.25, (CONTENT_W - 36) / d.width);
    const height = d.height * scale;
    this.ensure(height + 8);
    const ox = MARGIN + 18;
    const oy = this.y;
    const X = (x: number) => ox + x * scale;
    const Y = (y: number) => oy - y * scale;
    for (const p of d.prims) {
      if (p.kind === "line") {
        this.ops().push({ kind: "seg", x1: X(p.x1), y1: Y(p.y1), x2: X(p.x2), y2: Y(p.y2), width: p.w * scale });
      } else if (p.kind === "path") {
        this.ops().push({ kind: "path", pts: p.pts.map(([x, y]) => [X(x), Y(y)] as [number, number]), fill: p.fill, width: p.w * scale, close: p.close });
      } else if (p.kind === "ellipse") {
        this.ops().push({ kind: "ellipse", cx: X(p.cx), cy: Y(p.cy), rx: p.rx * scale, ry: p.ry * scale, fill: p.fill, rotate: -p.rotate });
      } else if (p.kind === "rect") {
        this.ops().push({ kind: "rect", x: X(p.x), y: Y(p.y + p.h), w: p.w * scale, h: p.h * scale, fill: p.fill });
      } else if (p.kind === "glyph") {
        this.ops().push({ kind: "glyph", code: p.code, x: X(p.x), y: Y(p.y), k: GLYPH_SCALE * scale });
      }
    }
    this.y -= height + 4;
  }
  // Imagem do caderno (JPEG embutido). Escala para caber na largura útil,
  // sem esticar figura pequena além do necessário para ler.
  image(img: { arquivo: string; largura: number; altura: number }, maxH = 230, indent = 18) {
    if (!this.imageBytes.has(img.arquivo)) return;
    const maxW = CONTENT_W - indent;
    let w = Math.min(maxW, Math.max(28, img.largura * 0.45));
    let h = (w * img.altura) / img.largura;
    if (h > maxH) {
      h = maxH;
      w = (h * img.largura) / img.altura;
    }
    this.ensure(h + 10);
    this.y -= h + 4;
    this.ops().push({ kind: "image", arquivo: img.arquivo, x: MARGIN + indent, y: this.y, w, h });
    this.y -= 4;
  }
  build(): Blob {
    const objects: string[] = [];
    const pageIds: number[] = [];
    // XObjects de imagem depois das páginas: id por arquivo usado.
    const arquivosUsados = [
      ...new Set(
        this.pages.flatMap((ops) =>
          ops.filter((o) => o.kind === "image").map((o) => (o as { arquivo: string }).arquivo),
        ),
      ),
    ].filter((a) => this.imageBytes.has(a));
    const imageId = new Map<string, number>();
    const firstImageId = 5 + this.pages.length * 2;
    arquivosUsados.forEach((arquivo, i) => {
      const id = firstImageId + i;
      imageId.set(arquivo, id);
      const bytes = this.imageBytes.get(arquivo) as Uint8Array;
      // Dimensões reais do JPEG (SOF0/SOF2) para o dicionário da imagem.
      let iw = 1;
      let ih = 1;
      for (let j = 0; j + 9 < bytes.length; j++) {
        if (bytes[j] === 0xff && (bytes[j + 1] === 0xc0 || bytes[j + 1] === 0xc2)) {
          ih = ((bytes[j + 5] as number) << 8) | (bytes[j + 6] as number);
          iw = ((bytes[j + 7] as number) << 8) | (bytes[j + 8] as number);
          break;
        }
      }
      const chars: string[] = new Array(bytes.length);
      for (let j = 0; j < bytes.length; j++) {
        chars[j] = String.fromCharCode(bytes[j] as number);
      }
      const bin = chars.join("");
      objects[id] =
        `<< /Type /XObject /Subtype /Image /Width ${iw} /Height ${ih} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n${bin}\nendstream`;
    });
    this.pages.forEach((ops, i) => {
      const contentId = 5 + i * 2;
      const pageId = contentId + 1;
      pageIds.push(pageId);
      let stream = "";
      for (const op of ops) {
        if (op.kind === "text") {
          stream += `BT /${op.bold ? "F2" : "F1"} ${op.size} Tf ${op.x} ${op.y.toFixed(1)} Td (${sanitize(op.text)}) Tj ET\n`;
        } else if (op.kind === "seg") {
          stream += `0 G ${op.width.toFixed(2)} w 1 J ${op.x1.toFixed(1)} ${op.y1.toFixed(1)} m ${op.x2.toFixed(1)} ${op.y2.toFixed(1)} l S\n`;
        } else if (op.kind === "path") {
          const [first, ...rest] = op.pts;
          if (first) {
            stream += `0 G 0 g ${op.width.toFixed(2)} w 1 J 1 j ${first[0].toFixed(1)} ${first[1].toFixed(1)} m `;
            for (const [x, y] of rest) stream += `${x.toFixed(1)} ${y.toFixed(1)} l `;
            stream += `${op.close ? "h " : ""}${op.fill ? "f" : "S"}\n`;
          }
        } else if (op.kind === "ellipse") {
          const k = 0.5523;
          const rad = (op.rotate * Math.PI) / 180;
          const pt = (x: number, y: number): [number, number] => [
            op.cx + x * Math.cos(rad) - y * Math.sin(rad),
            op.cy + x * Math.sin(rad) + y * Math.cos(rad),
          ];
          const c: [number, number][] = [
            pt(op.rx, 0), pt(op.rx, k * op.ry), pt(k * op.rx, op.ry), pt(0, op.ry),
            pt(-k * op.rx, op.ry), pt(-op.rx, k * op.ry), pt(-op.rx, 0),
            pt(-op.rx, -k * op.ry), pt(-k * op.rx, -op.ry), pt(0, -op.ry),
            pt(k * op.rx, -op.ry), pt(op.rx, -k * op.ry), pt(op.rx, 0),
          ];
          const p0 = c[0] ?? [op.cx, op.cy];
          stream += `0 G 0 g 1.4 w ${p0[0].toFixed(1)} ${p0[1].toFixed(1)} m `;
          for (let i = 1; i + 2 < c.length; i += 3) {
            const a = c[i] ?? p0;
            const b = c[i + 1] ?? p0;
            const d = c[i + 2] ?? p0;
            stream += `${a[0].toFixed(1)} ${a[1].toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)} ${d[0].toFixed(1)} ${d[1].toFixed(1)} c `;
          }
          stream += `h ${op.fill ? "f" : "S"}\n`;
        } else if (op.kind === "rect") {
          stream += `0 G 0 g 1.2 w ${op.x.toFixed(1)} ${op.y.toFixed(1)} ${op.w.toFixed(1)} ${op.h.toFixed(1)} re ${op.fill ? "f" : "S"}\n`;
        } else if (op.kind === "image") {
          const id = imageId.get(op.arquivo);
          if (id) {
            stream += `q ${op.w.toFixed(1)} 0 0 ${op.h.toFixed(1)} ${op.x.toFixed(1)} ${op.y.toFixed(1)} cm /Im${id} Do Q\n`;
          }
        } else if (op.kind === "glyph") {
          const gx = (v: number) => (op.x + v * op.k).toFixed(2);
          const gy = (v: number) => (op.y + v * op.k).toFixed(2);
          stream += "0 g ";
          for (const seg of glyphSegments(op.code)) {
            if (seg.t === "M") stream += `${gx(seg.x)} ${gy(seg.y)} m `;
            else if (seg.t === "L") stream += `${gx(seg.x)} ${gy(seg.y)} l `;
            else if (seg.t === "C") stream += `${gx(seg.x1)} ${gy(seg.y1)} ${gx(seg.x2)} ${gy(seg.y2)} ${gx(seg.x)} ${gy(seg.y)} c `;
            else stream += "h ";
          }
          stream += "f\n";
        } else if (op.x1 === op.x2) {
          stream += `${op.gray} G ${op.width} w ${op.x1} ${op.y.toFixed(1)} m ${op.x2} ${(op.y - 32).toFixed(1)} l S\n`;
        } else {
          stream += `${op.gray} G ${op.width} w ${op.x1} ${op.y.toFixed(1)} m ${op.x2} ${op.y.toFixed(1)} l S\n`;
        }
      }
      const footer = `Página ${i + 1} de ${this.pages.length}`;
      stream += `BT /F1 8.5 Tf ${PAGE_W - MARGIN - footer.length * 4.2} 34 Td (${sanitize(footer)}) Tj ET\n`;
      objects[contentId] = `<< /Length ${stream.length} >>\nstream\n${stream}endstream`;
      const xobjects = arquivosUsados
        .map((a) => `/Im${imageId.get(a)} ${imageId.get(a)} 0 R`)
        .join(" ");
      objects[pageId] =
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
        `/Resources << /Font << /F1 3 0 R /F2 4 0 R >>${xobjects ? ` /XObject << ${xobjects} >>` : ""} >> /Contents ${contentId} 0 R >>`;
    });
    objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
    objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
    objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
    objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";

    let pdf = "%PDF-1.4\n";
    const offsets: number[] = [];
    const maxId = objects.length - 1;
    for (let id = 1; id <= maxId; id++) {
      offsets[id] = pdf.length;
      pdf += `${id} 0 obj\n${objects[id] ?? ""}\nendobj\n`;
    }
    const xrefStart = pdf.length;
    pdf += `xref\n0 ${maxId + 1}\n0000000000 65535 f \n`;
    for (let id = 1; id <= maxId; id++) {
      pdf += `${String(offsets[id] ?? 0).padStart(10, "0")} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${maxId + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

    const bytes = new Uint8Array(pdf.length);
    for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 0xff;
    return new Blob([bytes], { type: "application/pdf" });
  }
}

function fmtData(data: string | null): string {
  if (!data) return "____/____/________";
  const [y = "", m = "", d = ""] = data.split("-");
  return `${d}/${m}/${y}`;
}

function header(w: PdfWriter, meta: ExamMeta, gabarito: boolean) {
  w.text("GEM - Grupo de Estudos Musicais · MSA - Método Simplificado de Aprendizagem Musical", 9.5);
  w.text(gabarito ? `Gabarito - ${meta.nome}` : meta.nome, 17, true, MARGIN, 2);
  const periodo = meta.periodo ? `${meta.periodo}º período` : "Período: ______";
  if (gabarito) {
    w.text(
      `Uso do instrutor · Versão ${meta.versao}${meta.turma ? ` · Turma: ${meta.turma}` : ""} · ${periodo} · Data: ${fmtData(meta.data)}`,
      10.5,
      false,
      MARGIN,
      2,
    );
  } else {
    w.text(`Nome do aluno: ________________________________________   Versão ${meta.versao}`, 11, false, MARGIN, 2);
    w.text(
      `Turma: ${meta.turma || "________________"}    ${periodo}    Data: ${fmtData(meta.data)}`,
      11,
      false,
      MARGIN,
      2,
    );
  }
  w.rule(0.25, 1, 12);
}

export function buildExamPdf(questions: ExamQuestion[], meta: ExamMeta, imageBytes: ImageBytes = new Map()): Blob {
  const qs = versionQuestions(questions, meta);
  const w = new PdfWriter(imageBytes);
  header(w, meta, false);
  w.text("Responda com atenção. Nas questões de múltipla escolha, marque uma única alternativa.", 10, false, MARGIN, 10);
  qs.forEach((q, i) => {
    w.ensure(q.visual ? 200 : 90);
    w.text(`${i + 1}. ${q.enunciado}`, 11.5, true, MARGIN, 3);
    if (q.visual) w.visual(q.visual);
    for (const img of q.imagens ?? []) {
      if (img.alt === null) w.image(img);
    }
    if (q.tipo === "multipla_escolha" && q.alternativas) {
      q.alternativas.forEach((alt, j) => {
        const marker = `${(LETRAS[j] ?? "").toLowerCase()})`;
        const figuras = (q.imagens ?? []).filter((img) => img.alt === j);
        const primeira = figuras[0];
        if (primeira && ehAlternativaFigura(alt)) {
          // Alternativa é a própria figura: marcador ao lado dela.
          w.markerImage(marker, primeira);
          for (const img of figuras.slice(1)) w.image(img, 64, 42);
        } else {
          w.text(`${marker} ${alt}`, 11, false, MARGIN + 18, 1);
          for (const img of figuras) w.image(img, 64, 42);
        }
      });
      w.y -= 8;
    } else if (q.tipo === "verdadeiro_falso") {
      w.text("(   ) Verdadeiro        (   ) Falso", 11, false, MARGIN + 18, 10);
    } else if (q.tipo === "completar") {
      // Associação com "( )" no enunciado já tem onde marcar.
      if (q.enunciado.includes("( )")) w.y -= 8;
      else if ((q.imagens ?? []).length > 0) w.answerLines(3);
      else w.text("Resposta: ________________________________________", 11, false, MARGIN + 18, 10);
    } else if (q.tipo === "pratica_oral") {
      w.text("(Item prático oral: executar diante do instrutor.)", 10.5, false, MARGIN + 18, 10);
    } else if (q.tipo === "pesquisa" || q.tipo === "dissertativa") {
      w.answerLines(4);
    } else if (q.tipo === "pratica_pauta") {
      w.pauta(2);
    } else {
      w.answerLines(2);
    }
  });
  return w.build();
}

export function buildGabaritoPdf(questions: ExamQuestion[], meta: ExamMeta, imageBytes: ImageBytes = new Map()): Blob {
  const qs = versionQuestions(questions, meta);
  const w = new PdfWriter(imageBytes);
  header(w, meta, true);
  const conferir = qs.filter((q) => q.conferir_gabarito).length;
  if (conferir > 0) {
    w.text(
      `Atenção: ${conferir} ${conferir === 1 ? "questão marcada" : "questões marcadas"} CONFERIR - confira o gabarito no MSA antes de aplicar/corrigir.`,
      10.5,
      true,
      MARGIN,
      8,
    );
  }
  qs.forEach((q, i) => {
    w.ensure(70);
    const ref =
      q.modulo === "instrutor"
        ? `Questão complementar preservada · item ${q.item} · ${q.titulo_topico}${q.fonte ? ` · ${q.fonte}` : ""}`
        : q.modulo === "caderno"
          ? `${q.fonte || "Caderno de Exercícios"}${q.fase ? ` · Fase ${q.fase} · item ${q.item}` : ""} · ${q.titulo_topico}`
          : `Fase ${q.fase} · item ${q.item} · ${q.titulo_topico} · pág. ${q.pagina_ref}`;
    let resposta = q.resposta;
    let figuraCerta: { arquivo: string; largura: number; altura: number } | undefined;
    if (!resposta.trim()) {
      resposta = "A conferir - sem gabarito marcado no caderno; marque a certa em Editar no banco";
    } else if (q.tipo === "multipla_escolha" && q.alternativas) {
      const idx = LETRAS.indexOf(q.resposta.trim().toUpperCase());
      const textoAlt = q.alternativas[idx] ?? "";
      figuraCerta = (q.imagens ?? []).find((img) => img.alt === idx);
      resposta =
        figuraCerta && ehAlternativaFigura(textoAlt)
          ? `${q.resposta.trim().toUpperCase()})`
          : `${q.resposta.trim().toUpperCase()}) ${textoAlt}`;
    }
    if (figuraCerta && ehAlternativaFigura(q.alternativas?.[LETRAS.indexOf(q.resposta.trim().toUpperCase())] ?? "")) {
      w.markerImage(`${i + 1}. ${resposta}`, figuraCerta, {
        x: MARGIN,
        size: 11.5,
        bold: true,
        suffix: q.conferir_gabarito ? "[CONFERIR GABARITO]" : undefined,
      });
    } else {
      w.text(`${i + 1}. ${resposta}${q.conferir_gabarito ? "   [CONFERIR GABARITO]" : ""}`, 11.5, true, MARGIN, 1);
      if (figuraCerta) w.image(figuraCerta, 64, 36);
    }
    if (q.explicacao_curta) w.text(q.explicacao_curta, 10.5, false, MARGIN + 18, 1);
    w.text(ref, 9.5, false, MARGIN + 18, 9);
  });
  return w.build();
}

