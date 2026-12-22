// Correção de layout das questões importadas do Caderno de Exercícios.
//
// No Word, parte das alternativas e das fórmulas não está no fluxo do
// texto: os parênteses de marcação ficam numa caixa de texto flutuante
// e as figuras são imagens ancoradas por posição (ex.: a questão da
// fórmula de compasso, com 4/2, 4/4 e 4/8 lado a lado sob os
// parênteses). A importação achatou isso: parênteses todos no
// enunciado e figuras empilhadas depois, sem marcador ao lado.
//
// A semente e a migração já corrigem o banco; esta normalização cobre
// provas salvas antes da correção (snapshot JSON antigo) e qualquer
// linha ainda no formato achatado, sem tocar em questão editada pelo
// instrutor fora dos padrões conhecidos abaixo.
//
// Fórmula de compasso dentro da frase vira o marcador
// [[formula:3/4]] no enunciado e é desenhada com os dígitos Bravura
// do motor de transcrição (tela e PDF), no lugar exato da frase —
// nunca como imagem solta depois do enunciado. O mesmo vale para as
// barras da questão de associação: [[barra:simples|dupla|final]].

export type ImagemLayout = {
  arquivo: string;
  largura: number;
  altura: number;
  alt: number | null;
};

export type QuestaoLayout = {
  id: string;
  tipo: string;
  enunciado: string;
  alternativas: string[] | null;
  imagens?: ImagemLayout[];
};

export const TOKEN_RE = /\[\[(formula:\d+\/\d+|barra:(?:simples|dupla|final))\]\]/g;

// Figuras pequenas que no Word são a fórmula de compasso escrita no
// meio da frase (imagem inline entre palavras). Conferidas uma a uma
// no documento e na figura: arquivo -> fórmula.
const FORMULA_POR_ARQUIVO: Record<string, string> = {
  "img028.jpg": "4/4",
  "img035.jpg": "3/4",
  "img036.jpg": "3/2",
  "img038.jpg": "2/4",
  "img039.jpg": "2/2",
  "img044.jpg": "6/8",
  "img045.jpg": "6/4",
  "img052.jpg": "9/8",
  "img053.jpg": "9/4",
  "img059.jpg": "12/8",
  "img069.jpg": "4/4",
  "img083.jpg": "6/8",
};

export function ehAlternativaFigura(texto: string): boolean {
  return /^\(?\s*ver figura da alternativa\s*\)?$/i.test(texto.trim());
}

function inserirFormula(enunciado: string, formula: string): string {
  const token = `[[formula:${formula}]]`;
  if (enunciado.includes(token)) return enunciado;
  // Imagem entre "compasso" e o verbo: "Compasso determina…",
  // "compasso referem-se…", "compasso são executadas…". Vem antes da
  // lacuna de pontuação: questão com duas fórmulas (4/4 … 6/8?) tem
  // o verbo na primeira e a lacuna na segunda.
  if (/\bcompasso\s+(determina|referem-se|são executadas)/i.test(enunciado)) {
    return enunciado.replace(/\b(compasso)\s+(determina|referem-se|são executadas)/i, `$1 ${token} $2`);
  }
  // Lacuna deixada pela imagem inline: "compasso .", "Compasso ,".
  if (/\s+[,.?;:]/.test(enunciado)) {
    return enunciado.replace(/\s+([,.?;:])/, ` ${token}$1`);
  }
  // "Fórmula de compasso em determina…" (fórmula depois do "em").
  if (/\bem\s+determina\b/i.test(enunciado)) {
    return enunciado.replace(/\b(em)\s+(determina)\b/i, `$1 ${token} $2`);
  }
  return enunciado.replace(/([.?:])\s*$/, ` ${token}$1`);
}

const ENUNCIADO_BARRAS =
  "Faça a associação correta dos tipos de barras de compasso às respectivas definições:\n" +
  "Barra simples [[barra:simples]]\n" +
  "( ) São duas linhas verticais paralelas que indicam o final de uma seção da música.\n" +
  "Barra dupla [[barra:dupla]]\n" +
  "( ) São duas linhas verticais paralelas, a segunda mais grossa que a primeira, que indicam o final do hino ou da peça musical.\n" +
  "Barra final [[barra:final]]\n" +
  "( ) É uma linha vertical individual que indica o final de um compasso e o início do compasso seguinte.";

export function normalizarQuestaoLayout<T extends QuestaoLayout>(q: T): T {
  let tipo = q.tipo;
  let enunciado = q.enunciado;
  let alternativas = q.alternativas;
  let imagens: ImagemLayout[] = (q.imagens ?? []).map((im) => ({ ...im }));
  const arquivos = new Set(imagens.map((im) => im.arquivo));

  // Questão da fórmula de compasso (Aula 8): no Word os parênteses
  // ficam sobre as três figuras lado a lado — da esquerda para a
  // direita 4/2 (img017), 4/4 (img016) e 4/8 (img015), pela posição
  // ancorada de cada imagem. Vira múltipla escolha com a figura de
  // cada alternativa, marcador ao lado na tela e no PDF.
  if (
    arquivos.has("img015.jpg") &&
    arquivos.has("img016.jpg") &&
    arquivos.has("img017.jpg") &&
    /fórmula de compasso corresponde/i.test(enunciado)
  ) {
    const porArquivo = new Map(imagens.map((im) => [im.arquivo, im]));
    const trecho = porArquivo.get("img014.jpg");
    tipo = "multipla_escolha";
    enunciado = "Qual a fórmula de compasso corresponde ao trecho abaixo?";
    alternativas = ["(ver figura da alternativa)", "(ver figura da alternativa)", "(ver figura da alternativa)"];
    imagens = [
      ...(trecho ? [{ ...trecho, alt: null }] : []),
      { ...(porArquivo.get("img017.jpg") as ImagemLayout), alt: 0 },
      { ...(porArquivo.get("img016.jpg") as ImagemLayout), alt: 1 },
      { ...(porArquivo.get("img015.jpg") as ImagemLayout), alt: 2 },
    ];
    return { ...q, tipo, enunciado, alternativas, imagens } as T;
  }

  // Ditado rítmico (Aula 11): no Word as linhas a)–d) são espaço em
  // branco para escrever as células, não alternativas de figura.
  if (
    q.id === "cad-p1-11-03" &&
    alternativas !== null &&
    alternativas.length > 0 &&
    alternativas.every(ehAlternativaFigura) &&
    !imagens.some((im) => im.alt !== null)
  ) {
    tipo = "pratica_pauta";
    alternativas = null;
  }

  // Fórmula em 2 (Aula 8 do período 2): as três opções vieram como
  // linhas do enunciado, sem letra. Viram alternativas de verdade.
  if (tipo === "dissertativa" && (q.id === "cad-p2-19-06" || q.id === "cad-p2-19-07")) {
    const linhas = enunciado.split("\n").map((l) => l.trim()).filter(Boolean);
    if (linhas.length >= 4 && linhas.slice(1).every((l) => l.startsWith("2 tempos"))) {
      tipo = "multipla_escolha";
      enunciado = linhas[0] as string;
      alternativas = linhas.slice(1);
    }
  }

  // Associação das barras: os desenhos das barras são formas
  // ancoradas no Word e sumiram na importação, e as definições
  // ficaram sem o parêntese de marcação. Reconstrói com o desenho
  // Bravura ao lado do nome e "( )" em cada definição.
  if (q.id === "cad-p1-06-03" && !enunciado.includes("[[barra:") && enunciado.includes("Barra simples")) {
    enunciado = ENUNCIADO_BARRAS;
  }

  // Fórmulas inline: sai a imagem solta, entra o marcador no ponto
  // da frase onde a figura estava no Word.
  const restantes: ImagemLayout[] = [];
  for (const im of imagens) {
    const formula = im.alt === null ? FORMULA_POR_ARQUIVO[im.arquivo] : undefined;
    if (formula) {
      enunciado = inserirFormula(enunciado, formula);
    } else {
      restantes.push(im);
    }
  }
  imagens = restantes;

  if (
    tipo === q.tipo &&
    enunciado === q.enunciado &&
    alternativas === q.alternativas &&
    imagens.length === (q.imagens ?? []).length
  ) {
    return q;
  }
  return { ...q, tipo, enunciado, alternativas, imagens } as T;
}
