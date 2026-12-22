// Gerador de questões do Provas MSA — moldes originais nossos, por regra.
// Régua: blueprint de 15 questões por fase (12 da fase + bloco de 3 de análise
// de hino), múltipla escolha com distratores de conceito vizinho/par invertido,
// questão visual com glifos Bravura do app de transcrição (symbol-geometry.ts)
// e gabarito comentado curto com referência
// fase/item/página. Nenhum enunciado copiado de material de terceiro: as regras
// vêm do MSA estruturado (fases 1-16) e os dados de hino da base dos 486
// (hinos-data.ts). Gabarito calculável é calculado na geração.

import { HINOS, type HinoRow } from "./hinos-data";

export type VisualSpec = {
  kind: "figura" | "pausa" | "acidente" | "clave" | "simbolo" | "compasso" | "armadura";
  qtd?: number;
  figura?: string;
  ponto?: boolean;
  acidente?: string;
  clave?: string;
  simbolo?: string;
  formula?: [number, number];
  notas?: { pos: number; figura: string; ponto?: boolean; pausa?: boolean }[];
};

export type GenQuestion = {
  id: string;
  periodo: number;
  fase: number;
  item: string;
  titulo_topico: string;
  pagina_ref: number;
  tipo: "multipla_escolha";
  dificuldade: "facil" | "media" | "dificil";
  enunciado: string;
  alternativas: string[];
  resposta: string;
  explicacao_curta: string;
  conferir_gabarito: boolean;
  origem: "gerada" | "hino";
  modulo: "msa";
  nivel: number;
  imagens: { arquivo: string; largura: number; altura: number; alt: number | null }[];
  tema: string;
  fonte: string;
  molde: string;
  visual: VisualSpec | null;
  assinatura: string;
};

export type TopicRef = { periodo: number; fase: number; item: string; titulo: string; pagina: number };

// ---------- RNG com semente (regenerar = nova semente) ----------
export type Rng = () => number;
export function makeRng(seed: number): Rng {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const ri = (rng: Rng, min: number, max: number) => min + Math.floor(rng() * (max - min + 1));
const pick = <T,>(rng: Rng, arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)] as T;
function shuffle<T>(rng: Rng, arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = a[i] as T;
    a[i] = a[j] as T;
    a[j] = tmp;
  }
  return a;
}
const sample = <T,>(rng: Rng, arr: readonly T[], n: number): T[] => shuffle(rng, [...arr]).slice(0, n);

// ---------- Constantes musicais ----------
export const FIGURAS = [
  { nome: "semibreve", plural: "semibreves", tempos: 4, denom: 1 },
  { nome: "mínima", plural: "mínimas", tempos: 2, denom: 2 },
  { nome: "semínima", plural: "semínimas", tempos: 1, denom: 4 },
  { nome: "colcheia", plural: "colcheias", tempos: 0.5, denom: 8 },
  { nome: "semicolcheia", plural: "semicolcheias", tempos: 0.25, denom: 16 },
  { nome: "fusa", plural: "fusas", tempos: 0.125, denom: 32 },
] as const;
type Figura = (typeof FIGURAS)[number];
const figByDenom = (d: number): Figura => FIGURAS.find((f) => f.denom === d) ?? (FIGURAS[2] as Figura);

const NOTAS = ["Dó", "Ré", "Mi", "Fá", "Sol", "Lá", "Si"] as const;
// semitons naturais a partir de Dó
const SEMITONS: Record<string, number> = { Dó: 0, Ré: 2, Mi: 4, Fá: 5, Sol: 7, Lá: 9, Si: 11 };

const ESCALAS_MAIORES: { tonica: string; acidentes: string[]; tipo: "sustenido" | "bemol" | "nenhum" }[] = [
  { tonica: "Dó", acidentes: [], tipo: "nenhum" },
  { tonica: "Sol", acidentes: ["Fá♯"], tipo: "sustenido" },
  { tonica: "Ré", acidentes: ["Fá♯", "Dó♯"], tipo: "sustenido" },
  { tonica: "Lá", acidentes: ["Fá♯", "Dó♯", "Sol♯"], tipo: "sustenido" },
  { tonica: "Mi", acidentes: ["Fá♯", "Dó♯", "Sol♯", "Ré♯"], tipo: "sustenido" },
  { tonica: "Si", acidentes: ["Fá♯", "Dó♯", "Sol♯", "Ré♯", "Lá♯"], tipo: "sustenido" },
  { tonica: "Fá♯", acidentes: ["Fá♯", "Dó♯", "Sol♯", "Ré♯", "Lá♯", "Mi♯"], tipo: "sustenido" },
  { tonica: "Fá", acidentes: ["Si♭"], tipo: "bemol" },
  { tonica: "Si♭", acidentes: ["Si♭", "Mi♭"], tipo: "bemol" },
  { tonica: "Mi♭", acidentes: ["Si♭", "Mi♭", "Lá♭"], tipo: "bemol" },
  { tonica: "Lá♭", acidentes: ["Si♭", "Mi♭", "Lá♭", "Ré♭"], tipo: "bemol" },
  { tonica: "Ré♭", acidentes: ["Si♭", "Mi♭", "Lá♭", "Ré♭", "Sol♭"], tipo: "bemol" },
  { tonica: "Sol♭", acidentes: ["Si♭", "Mi♭", "Lá♭", "Ré♭", "Sol♭", "Dó♭"], tipo: "bemol" },
];
const ORDEM_SUST = ["Fá♯", "Dó♯", "Sol♯", "Ré♯", "Lá♯", "Mi♯", "Si♯"];
const ORDEM_BEMOL = ["Si♭", "Mi♭", "Lá♭", "Ré♭", "Sol♭", "Dó♭", "Fá♭"];
const GRAUS = ["tônica", "supertônica", "mediante", "subdominante", "dominante", "submediante", "sensível"];
const ROMANOS = ["I", "II", "III", "IV", "V", "VI", "VII"];

function escalaNotas(tonica: string): string[] {
  const base = tonica.replace(/[♯♭]/g, "");
  const start = NOTAS.indexOf(base as (typeof NOTAS)[number]);
  const esc = ESCALAS_MAIORES.find((e) => e.tonica === tonica);
  const acc = new Map((esc?.acidentes ?? []).map((a) => [a.replace(/[♯♭]/g, ""), a]));
  return Array.from({ length: 7 }, (_, i) => {
    const nota = NOTAS[(start + i) % 7] as string;
    return acc.get(nota) ?? nota;
  });
}

const fmt = (n: number): string => {
  const r = Math.round(n * 1000) / 1000;
  return Number.isInteger(r) ? String(r) : String(r).replace(".", ",");
};
const temposTxt = (n: number): string => `${fmt(n)} ${n === 1 ? "tempo" : "tempos"}`;

// ---------- Montagem de questão de múltipla escolha ----------
type Ref = { periodo: number; fase: number; item: string; titulo: string; pagina: number };
let seq = 0;

function mc(
  rng: Rng,
  ref: Ref,
  molde: string,
  dificuldade: GenQuestion["dificuldade"],
  enunciado: string,
  correta: string,
  distratores: string[],
  explicacao: string,
  visual: VisualSpec | null = null,
  origem: "gerada" | "hino" = "gerada",
): GenQuestion | null {
  const unicos = [...new Set(distratores.map((d) => d.trim()))].filter((d) => d && d !== correta.trim());
  if (unicos.length < 3) return null;
  const alts = shuffle(rng, [correta, ...sample(rng, unicos, 3)]);
  const idx = alts.indexOf(correta);
  seq += 1;
  return {
    id: `gen-${Date.now().toString(36)}-${seq}`,
    periodo: ref.periodo,
    fase: ref.fase,
    item: ref.item,
    titulo_topico: ref.titulo,
    pagina_ref: ref.pagina,
    tipo: "multipla_escolha",
    dificuldade,
    enunciado,
    alternativas: alts,
    resposta: "ABCD"[idx] as string,
    explicacao_curta: explicacao,
    conferir_gabarito: false,
    modulo: "msa",
    tema: "",
    fonte: "",
    origem,
    nivel: 1,
    imagens: [],
    molde,
    visual,
    assinatura: `${enunciado}||${[...alts].sort().join("|")}`,
  };
}

// Conceito parametrizado: definição correta contra conceitos vizinhos,
// completar lacuna e afirmação falsa, sempre em palavras próprias.
type Conceito = { termo: string; definicao: string; lacuna: string };
function conceitoQ(rng: Rng, ref: Ref, molde: string, conceitos: Conceito[]): GenQuestion | null {
  const alvo = pick(rng, conceitos);
  const vizinhos = conceitos.filter((c) => c.termo !== alvo.termo);
  const modo = ri(rng, 0, 2);
  if (modo === 0) {
    return mc(
      rng, ref, molde, "media",
      `O que é ${alvo.termo}?`,
      alvo.definicao,
      vizinhos.map((c) => c.definicao),
      `${cap(alvo.termo)}: ${alvo.definicao}.`,
    );
  }
  if (modo === 1) {
    return mc(
      rng, ref, molde, "facil",
      `Complete: ${alvo.lacuna}`,
      alvo.termo,
      vizinhos.map((c) => c.termo),
      `A lacuna é “${alvo.termo}”: ${alvo.definicao}.`,
    );
  }
  const falsas = sample(rng, vizinhos, 3);
  return mc(
    rng, ref, molde, "media",
    `Qual afirmação sobre ${alvo.termo} está correta?`,
    alvo.definicao,
    falsas.map((c) => c.definicao),
    `Só a definição de ${alvo.termo} está certa; as outras descrevem conceitos vizinhos.`,
  );
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- Registro de moldes ----------
type Molde = {
  id: string;
  fase: number;
  item: string;
  tipo: "calculavel" | "conceitual" | "visual";
  gerar: (rng: Rng, ref: Ref) => GenQuestion | null;
};
const MOLDES: Molde[] = [];
const reg = (id: string, fase: number, item: string, tipo: Molde["tipo"], gerar: Molde["gerar"]) =>
  MOLDES.push({ id, fase, item, tipo, gerar });

// ================= FASE 1 =================
reg("conceito-musica-som", 1, "1.1", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "conceito-musica-som", [
    { termo: "música", definicao: "a arte de expressar sentimentos por meio de sons coordenados, produzidos pela voz ou por instrumento", lacuna: "a arte de expressar sentimentos por meio de sons coordenados chama-se ______." },
    { termo: "som", definicao: "tudo o que ouvimos, formado pela propagação de ondas no ar captadas pelos ouvidos", lacuna: "tudo o que ouvimos, pela propagação de ondas no ar, é o ______." },
    { termo: "silêncio musical (pausa)", definicao: "a ausência de som por um tempo determinado, escrita com sinais próprios na partitura", lacuna: "a ausência de som por tempo determinado, escrita na partitura, é a ______." },
    { termo: "partitura", definicao: "a escrita da música, com os sinais que representam sons e silêncios a executar", lacuna: "a escrita da música, com sinais de sons e silêncios, é a ______." },
  ]));
reg("conceito-elementos", 1, "1.2", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "conceito-elementos", [
    { termo: "melodia", definicao: "a produção ordenada de sons sucessivos, um depois do outro", lacuna: "sons ordenados um depois do outro formam a ______." },
    { termo: "harmonia", definicao: "a produção ordenada de vários sons diferentes soando ao mesmo tempo", lacuna: "vários sons diferentes soando ao mesmo tempo formam a ______." },
    { termo: "ritmo", definicao: "a disposição ordenada dos sons no tempo, combinando sons curtos, longos e silêncios", lacuna: "a disposição dos sons no tempo, curtos, longos e silêncios, é o ______." },
    { termo: "voz do soprano", definicao: "a voz mais aguda das quatro vozes do hino, que costuma conduzir a melodia principal", lacuna: "a voz mais aguda do hino, que conduz a melodia principal, é o ______." },
  ]));
reg("conceito-propriedades", 1, "1.3", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "conceito-propriedades", [
    { termo: "timbre", definicao: "a cor do som, que distingue um instrumento do outro mesmo na mesma altura e intensidade", lacuna: "a propriedade que distingue o som do violino do som do trompete é o ______." },
    { termo: "duração", definicao: "a sustentação do som num determinado espaço de tempo, som curto ou longo", lacuna: "a propriedade ligada ao som ser curto ou longo é a ______." },
    { termo: "altura", definicao: "a propriedade que permite distinguir sons graves, médios e agudos pela frequência", lacuna: "a propriedade que distingue som grave de som agudo é a ______." },
    { termo: "intensidade", definicao: "o volume do som, fraco ou forte", lacuna: "a propriedade ligada ao volume, som fraco ou forte, é a ______." },
  ]));
reg("notas-ordem", 1, "1.4", "calculavel", (rng, ref) => {
  const i = ri(rng, 0, 6);
  const nota = NOTAS[i] as string;
  const modo = ri(rng, 0, 1);
  if (modo === 0) {
    const prox = NOTAS[(i + 1) % 7] as string;
    return mc(rng, ref, "notas-ordem", "facil",
      `Na ordem das sete notas musicais, qual nota vem logo depois de ${nota}?`,
      prox, NOTAS.filter((n) => n !== prox && n !== nota) as unknown as string[],
      `A ordem é Dó-Ré-Mi-Fá-Sol-Lá-Si e se repete; depois de ${nota} vem ${prox}.`);
  }
  const ant = NOTAS[(i + 6) % 7] as string;
  return mc(rng, ref, "notas-ordem", "facil",
    `Na ordem das sete notas musicais, qual nota vem logo antes de ${nota}?`,
    ant, NOTAS.filter((n) => n !== ant && n !== nota) as unknown as string[],
    `A ordem é Dó-Ré-Mi-Fá-Sol-Lá-Si e se repete; antes de ${nota} vem ${ant}.`);
});
reg("pentagrama", 1, "1.5", "calculavel", (rng, ref) => {
  const modo = ri(rng, 0, 2);
  if (modo === 0)
    return mc(rng, ref, "pentagrama", "facil",
      "Quantas linhas e quantos espaços tem o pentagrama?",
      "5 linhas e 4 espaços",
      ["4 linhas e 5 espaços", "5 linhas e 5 espaços", "6 linhas e 5 espaços", "4 linhas e 4 espaços"],
      "O pentagrama tem 5 linhas e 4 espaços, lidos de baixo para cima.");
  if (modo === 1) {
    const linha = ri(rng, 1, 5);
    return mc(rng, ref, "pentagrama", "facil",
      `Contando de baixo para cima, a ${linha}ª linha do pentagrama é a linha de número:`,
      String(linha),
      [String(6 - linha), String(linha === 5 ? 4 : linha + 1), String(linha === 1 ? 2 : linha - 1)],
      "Linhas e espaços do pentagrama são sempre contados de baixo para cima.");
  }
  return mc(rng, ref, "pentagrama", "media",
    "Para escrever notas mais agudas ou mais graves do que o pentagrama comporta, usam-se:",
    "linhas suplementares acima ou abaixo do pentagrama",
    ["claves maiores no início da pauta", "figuras com valor dobrado", "acidentes de precaução", "barras de compasso duplas"],
    "As linhas suplementares, contadas a partir do pentagrama, ampliam a pauta para cima e para baixo.");
});
// notas nas claves: posição 0 = 1ª linha; cada passo sobe uma nota
const CLAVE_BASE: Record<string, number> = { sol: 2, fa: 4, do: 3 }; // índice em NOTAS da 1ª linha: sol=Mi, fá=Sol, dó=Fá
const CLAVE_NOME: Record<string, string> = { sol: "clave de Sol", fa: "clave de Fá", do: "clave de Dó (3ª linha)" };
function notaNaClave(clave: string, pos: number): string {
  const base = CLAVE_BASE[clave] ?? 2;
  return NOTAS[(((base + pos) % 7) + 7) % 7] as string;
}
reg("clave-visual", 1, "1.6", "visual", (rng, ref) => {
  const clave = pick(rng, ["sol", "fa", "do"] as const);
  const outras = ["sol", "fa", "do"].filter((c) => c !== clave).map((c) => CLAVE_NOME[c] as string);
  return mc(rng, ref, "clave-visual", "facil",
    "Observe o sinal no início da pauta. Que clave é essa?",
    CLAVE_NOME[clave] as string,
    [...outras, "clave de Sol (2ª linha) e de Fá ao mesmo tempo"],
    `O sinal desenhado é a ${CLAVE_NOME[clave]}; é a clave que fixa o nome das notas nas linhas e espaços.`,
    { kind: "clave", clave });
});
reg("nota-na-clave", 1, "1.6", "visual", (rng, ref) => {
  const clave = pick(rng, ["sol", "fa", "do"] as const);
  const pos = ri(rng, 0, 8);
  const correta = notaNaClave(clave, pos);
  const vizinhas = [notaNaClave(clave, pos + 1), notaNaClave(clave, pos - 1), notaNaClave(clave, pos + 2), notaNaClave(clave, pos - 2)];
  const onde = pos % 2 === 0 ? `na ${pos / 2 + 1}ª linha` : `no ${(pos + 1) / 2}º espaço`;
  return mc(rng, ref, "nota-na-clave", "media",
    `Na ${CLAVE_NOME[clave]}, a nota desenhada está ${onde} da pauta. Que nota é essa?`,
    correta, vizinhas,
    `Na ${CLAVE_NOME[clave]}, ${onde} lê-se ${correta}.`,
    { kind: "compasso", clave, notas: [{ pos, figura: "seminima" }] });
});
reg("clave-funcao", 1, "1.6", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "clave-funcao", [
    { termo: "clave de Sol", definicao: "a clave que fixa a nota Sol na 2ª linha do pentagrama, usada nas vozes e instrumentos agudos", lacuna: "a clave que fixa o Sol na 2ª linha é a ______." },
    { termo: "clave de Fá", definicao: "a clave que fixa a nota Fá na 4ª linha do pentagrama, usada nas vozes e instrumentos graves", lacuna: "a clave que fixa o Fá na 4ª linha é a ______." },
    { termo: "clave de Dó", definicao: "a clave móvel que fixa o Dó central na linha que ela aponta, usada por viola e violoncelo", lacuna: "a clave móvel que aponta a linha do Dó central é a ______." },
    { termo: "clave (em geral)", definicao: "o sinal no início da pauta que dá nome às notas nas linhas e espaços do pentagrama", lacuna: "o sinal que dá nome às notas nas linhas e espaços é a ______." },
  ]));

// ================= FASE 2 =================
reg("equivalencia-figuras", 2, "2.1", "calculavel", (rng, ref) => {
  const maior = pick(rng, FIGURAS.slice(0, 4));
  const menores = FIGURAS.filter((f) => f.tempos < maior.tempos);
  const menor = pick(rng, menores);
  const qtd = maior.tempos / menor.tempos;
  return mc(rng, ref, "equivalencia-figuras", "media",
    `Quantas ${menor.plural} cabem no valor de uma ${maior.nome}?`,
    fmt(qtd),
    [fmt(qtd * 2), fmt(qtd / 2), fmt(qtd + 2), fmt(Math.max(1, qtd - 2))],
    `Uma ${maior.nome} vale ${temposTxt(maior.tempos)} e cada ${menor.nome} vale ${temposTxt(menor.tempos)}: ${fmt(maior.tempos)} ÷ ${fmt(menor.tempos)} = ${fmt(qtd)}.`);
});
reg("valor-figura", 2, "2.1", "calculavel", (rng, ref) => {
  const f = pick(rng, FIGURAS.slice(0, 5));
  const n = ri(rng, 2, 6);
  const total = f.tempos * n;
  return mc(rng, ref, "valor-figura", "media",
    `Somando ${n} ${f.plural} seguidas, quantos tempos de semínima se obtêm?`,
    temposTxt(total),
    [temposTxt(total * 2), temposTxt(total / 2), temposTxt(total + f.tempos), temposTxt(Math.max(f.tempos, total - f.tempos))],
    `Cada ${f.nome} vale ${temposTxt(f.tempos)}; ${n} × ${fmt(f.tempos)} = ${fmt(total)}.`);
});
reg("figura-visual", 2, "2.1", "visual", (rng, ref) => {
  const f = pick(rng, FIGURAS.slice(0, 5));
  const modo = ri(rng, 0, 1);
  if (modo === 0)
    return mc(rng, ref, "figura-visual", "facil",
      "Observe a figura desenhada na pauta. Qual é o nome dela?",
      f.nome,
      FIGURAS.filter((x) => x.nome !== f.nome).map((x) => x.nome),
      `A figura desenhada é a ${f.nome}, que vale ${temposTxt(f.tempos)} (semínima = 1 tempo).`,
      { kind: "figura", figura: f.nome });
  return mc(rng, ref, "figura-visual", "media",
    "Observe a figura desenhada na pauta. Quantos tempos ela vale, tomando a semínima como 1 tempo?",
    temposTxt(f.tempos),
    [temposTxt(f.tempos * 2), temposTxt(f.tempos / 2), temposTxt(f.tempos * 4)],
    `A figura é a ${f.nome}: vale ${temposTxt(f.tempos)}.`,
    { kind: "figura", figura: f.nome });
});
reg("pausa-visual", 2, "2.1", "visual", (rng, ref) => {
  const f = pick(rng, FIGURAS.slice(0, 5));
  const modo = ri(rng, 0, 1);
  if (modo === 0)
    return mc(rng, ref, "pausa-visual", "facil",
      "Observe o sinal de silêncio desenhado na pauta. É a pausa de qual figura?",
      `pausa de ${f.nome}`,
      FIGURAS.filter((x) => x.nome !== f.nome).map((x) => `pausa de ${x.nome}`),
      `É a pausa de ${f.nome}: silêncio de ${temposTxt(f.tempos)}.`,
      { kind: "pausa", figura: f.nome });
  return mc(rng, ref, "pausa-visual", "media",
    "Observe o sinal de silêncio desenhado na pauta. Quantos tempos de silêncio ele indica (semínima = 1 tempo)?",
    temposTxt(f.tempos),
    [temposTxt(f.tempos * 2), temposTxt(f.tempos / 2), temposTxt(f.tempos * 4)],
    `É a pausa de ${f.nome}: ${temposTxt(f.tempos)} de silêncio.`,
    { kind: "pausa", figura: f.nome });
});
reg("conceito-compasso", 2, "2.2", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "conceito-compasso", [
    { termo: "compasso", definicao: "cada divisão da pauta entre duas barras, que agrupa os tempos conforme a fórmula indicada", lacuna: "cada divisão da pauta entre duas barras chama-se ______." },
    { termo: "fórmula de compasso", definicao: "os dois números no início da pauta: o de cima diz quantos tempos há no compasso e o de baixo, qual figura vale um tempo", lacuna: "os dois números que indicam tempos e figura de referência são a ______." },
    { termo: "unidade de tempo (U.T.)", definicao: "a figura indicada pelo número inferior da fórmula, que vale um tempo do compasso", lacuna: "a figura que vale um tempo do compasso é a ______." },
    { termo: "barra de compasso", definicao: "a linha vertical que separa um compasso do seguinte na pauta", lacuna: "a linha vertical que separa os compassos é a ______." },
  ]));
reg("barra-visual", 2, "2.3", "visual", (rng, ref) => {
  const tipos = [
    { simbolo: "barra_simples", nome: "barra de compasso simples", desc: "separa um compasso do seguinte" },
    { simbolo: "barra_dupla", nome: "barra dupla", desc: "marca o fim de uma seção, sem encerrar a peça" },
    { simbolo: "barra_final", nome: "barra final", desc: "marca o encerramento da peça" },
    { simbolo: "repeticao", nome: "barra de repetição", desc: "indica que o trecho deve ser tocado novamente" },
  ];
  const alvo = pick(rng, tipos);
  return mc(rng, ref, "barra-visual", "facil",
    "Observe o sinal desenhado na pauta. O que ele é?",
    alvo.nome,
    tipos.filter((t) => t.simbolo !== alvo.simbolo).map((t) => t.nome),
    `É a ${alvo.nome}: ${alvo.desc}.`,
    { kind: "simbolo", simbolo: alvo.simbolo });
});
function formulaQ(rng: Rng, ref: Ref, molde: string, formulas: [number, number][]): GenQuestion | null {
  const [num, den] = pick(rng, formulas);
  const ut = figByDenom(den);
  const modo = ri(rng, 0, 2);
  if (modo === 0)
    return mc(rng, ref, molde, "facil",
      `Numa fórmula de compasso ${num}/${den}, quantos tempos há em cada compasso?`,
      `${num} tempos`,
      [`${den} tempos`, `${num * 2} tempos`, `${Math.max(1, num - 1)} tempos`, `${num + 1} tempos`],
      `O número superior (${num}) indica a quantidade de tempos do compasso.`);
  if (modo === 1)
    return mc(rng, ref, molde, "media",
      `Numa fórmula de compasso ${num}/${den}, qual figura vale um tempo (unidade de tempo)?`,
      ut.nome,
      FIGURAS.filter((f) => f.denom !== den && f.denom <= 16).map((f) => f.nome),
      `O número inferior (${den}) indica a figura da unidade de tempo: a ${ut.nome}.`);
  const total = num * ut.tempos;
  return mc(rng, ref, molde, "media",
    `Um compasso ${num}/${den} completo equivale, em tempos de semínima, a:`,
    temposTxt(total),
    [temposTxt(den * ut.tempos), temposTxt(total * 2), temposTxt(total / 2), temposTxt(num)],
    `${num} tempos de ${ut.nome} (${temposTxt(ut.tempos)} cada) somam ${temposTxt(total)}.`);
}
reg("formula-em-4", 2, "2.4", "calculavel", (rng, ref) =>
  formulaQ(rng, ref, "formula-em-4", [[2, 4], [3, 4], [4, 4], [4, 2], [2, 2]]));
reg("completar-compasso", 2, "2.4", "calculavel", (rng, ref) => {
  const [num, den] = pick(rng, [[4, 4], [3, 4], [2, 4], [6, 8], [3, 8], [2, 2]] as [number, number][]);
  const ut = figByDenom(den);
  const total = num * ut.tempos;
  const usado = pick(rng, [0.5, 1, 1.5, 2, 2.5, 3].filter((v) => v < total));
  const falta = total - usado;
  const figFalta = FIGURAS.find((f) => f.tempos === falta);
  const resposta = figFalta ? `uma ${figFalta.nome}` : temposTxt(falta);
  const distratores = [
    temposTxt(falta * 2), temposTxt(falta / 2), temposTxt(usado), temposTxt(total),
    ...FIGURAS.filter((f) => f.tempos !== falta).map((f) => `uma ${f.nome}`),
  ].filter((d) => d !== resposta);
  return mc(rng, ref, "completar-compasso", "dificil",
    `Num compasso ${num}/${den} já foram escritos ${temposTxt(usado)} (em semínimas). Quanto falta para completar o compasso?`,
    resposta, distratores,
    `O compasso ${num}/${den} soma ${temposTxt(total)}; ${fmt(total)} − ${fmt(usado)} = ${fmt(falta)}.`);
});
reg("conceito-ritmo-pulsacao", 2, "2.5", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "conceito-ritmo-pulsacao", [
    { termo: "pulsação", definicao: "o pulso regular da música, batidas constantes com a mesma duração", lacuna: "o pulso regular, de batidas constantes, é a ______." },
    { termo: "ritmo", definicao: "a disposição ordenada dos sons no tempo, com sons curtos, longos e silêncios sobre a pulsação", lacuna: "a disposição dos sons no tempo sobre a pulsação é o ______." },
    { termo: "tempo (do compasso)", definicao: "cada batida da pulsação dentro do compasso, conforme a fórmula indicada", lacuna: "cada batida da pulsação dentro do compasso é um ______." },
    { termo: "andamento", definicao: "a velocidade com que a pulsação é executada, indicada no início da peça", lacuna: "a velocidade da pulsação indicada no início da peça é o ______." },
  ]));
reg("exercicios-ritmicos", 2, "2.6", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "exercicios-ritmicos", [
    { termo: "marcar a pulsação com palmas", definicao: "bater levemente uma palma para cada pulsação do exercício rítmico", lacuna: "bater uma palma leve para cada pulsação é ______." },
    { termo: "preparação do movimento rítmico", definicao: "manter a mão na altura do peito, sem passar da linha dos olhos ao subir", lacuna: "manter a mão na altura do peito antes de bater é a ______." },
    { termo: "batida da pulsação", definicao: "o movimento de cima para baixo que marca cada tempo, começando sempre na parte de baixo", lacuna: "o movimento que marca cada tempo, começando embaixo, é a ______." },
    { termo: "objetivo dos exercícios rítmicos", definicao: "desenvolver a pulsação regular do candidato", lacuna: "desenvolver a pulsação regular é o ______." },
  ]));

// ================= FASE 3 =================
reg("endecagrama", 3, "3.1", "calculavel", (rng, ref) => {
  const modo = ri(rng, 0, 1);
  if (modo === 0)
    return mc(rng, ref, "endecagrama", "facil",
      "Quantas linhas tem o endecagrama, formado pela junção das pautas de Sol e de Fá?",
      "11 linhas",
      ["10 linhas", "12 linhas", "5 linhas", "15 linhas"],
      "São 5 linhas da pauta de Sol + 1 linha do Dó central + 5 da pauta de Fá = 11 linhas.");
  return mc(rng, ref, "endecagrama", "media",
    "No endecagrama, a nota Dó central fica:",
    "na linha suplementar entre a pauta de Sol e a pauta de Fá",
    ["na 1ª linha da pauta de Sol", "na 5ª linha da pauta de Fá", "no 3º espaço da pauta de Sol", "acima da pauta de Sol"],
    "O Dó central é a linha do meio do endecagrama, entre as duas pautas.");
});
reg("conceito-leituras", 3, "3.2", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "conceito-leituras", [
    { termo: "leitura rítmica", definicao: "falar a sílaba “TA” executando com precisão o ritmo das figuras da partitura", lacuna: "falar “TA” no ritmo das figuras é a ______." },
    { termo: "leitura métrica", definicao: "falar o nome das notas, sem cantar, executando com precisão o ritmo escrito", lacuna: "falar o nome das notas sem cantar, no ritmo escrito, é a ______." },
    { termo: "solfejo", definicao: "cantar as notas na altura certa, dentro do padrão rítmico escrito na partitura", lacuna: "cantar as notas na altura e no ritmo escritos é o ______." },
    { termo: "leitura à primeira vista", definicao: "executar uma partitura nova, sem estudo prévio, mantendo ritmo e notas", lacuna: "executar partitura nova sem estudo prévio é a ______." },
  ]));
reg("conceito-conducao", 3, "3.3", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "conceito-conducao", [
    { termo: "movimento de condução", definicao: "a representação visual da pulsação determinada pela fórmula de compasso", lacuna: "a representação visual da pulsação pela fórmula de compasso é o ______." },
    { termo: "janela de movimento", definicao: "o espaço delimitado à frente do músico onde os movimentos de condução devem acontecer, nem pequenos nem expansivos demais", lacuna: "o espaço à frente do músico que delimita a condução é a ______." },
    { termo: "mesa invisível", definicao: "a superfície imaginária que a mão toca em cada ponto do movimento de condução", lacuna: "a superfície imaginária tocada pela mão em cada ponto é a ______." },
    { termo: "pulsação no pé", definicao: "movimentos leves com os dedos do pé, na mesma batida do metrônomo, sem chamar atenção", lacuna: "marcar o tempo com movimentos leves dos dedos do pé é a ______." },
  ]));
function movimentoQ(rng: Rng, ref: Ref, molde: string, tempos: number, sequencia: string[]): GenQuestion | null {
  const i = ri(rng, 0, tempos - 1);
  const correta = sequencia[i] as string;
  const outras = ["para baixo", "para dentro (esquerda)", "para fora (direita)", "para cima", "para o lado e volta"].filter((s) => s !== correta);
  return mc(rng, ref, molde, "media",
    `No movimento de solfejo em ${tempos} tempos, o ${i + 1}º movimento vai:`,
    correta, outras,
    `Em ${tempos} tempos a sequência é: ${sequencia.join(" → ")}.`);
}
reg("movimento-em-4", 3, "3.4", "calculavel", (rng, ref) =>
  movimentoQ(rng, ref, "movimento-em-4", 4, ["para baixo", "para dentro (esquerda)", "para fora (direita)", "para cima"]));
reg("metronomo", 3, "3.5", "calculavel", (rng, ref) => {
  const bpm = pick(rng, [40, 50, 60, 75, 80, 100, 120, 150]);
  const modo = ri(rng, 0, 2);
  if (modo === 0) {
    const seg = 60 / bpm;
    return mc(rng, ref, "metronomo", "media",
      `Com o metrônomo em ${bpm} batidas por minuto, quanto dura cada batida?`,
      `${fmt(seg)} segundo${seg === 1 ? "" : "s"}`,
      [`${fmt(seg * 2)} segundos`, `${fmt(seg / 2)} segundos`, `${fmt(60 / (bpm / 2))} segundos`, "1 segundo"],
      `60 segundos ÷ ${bpm} batidas = ${fmt(seg)} s por batida.`);
  }
  if (modo === 1) {
    const compassos = ri(rng, 2, 8);
    const batidas = compassos * 4;
    const seg = (batidas * 60) / bpm;
    return mc(rng, ref, "metronomo", "dificil",
      `A ${bpm} batidas por minuto, quanto tempo levam ${compassos} compassos de 4/4 (semínima = 1 batida)?`,
      `${fmt(seg)} segundos`,
      [`${fmt(seg * 2)} segundos`, `${fmt(seg / 2)} segundos`, `${fmt(batidas)} segundos`, `${fmt(seg + 10)} segundos`],
      `${compassos} compassos × 4 tempos = ${batidas} batidas; ${batidas} × 60 ÷ ${bpm} = ${fmt(seg)} s.`);
  }
  return mc(rng, ref, "metronomo", "facil",
    "O que indica o número marcado no metrônomo, por exemplo 72?",
    "72 batidas por minuto",
    ["72 batidas por segundo", "72 compassos por minuto", "a altura da nota em hertz", "72 figuras por compasso"],
    "O metrônomo marca batidas por minuto (bpm); 72 é a velocidade da pulsação.");
});

// ================= FASE 4 =================
reg("ligadura-soma", 4, "4.1", "calculavel", (rng, ref) => {
  const a = pick(rng, FIGURAS.slice(1, 5));
  const b = pick(rng, FIGURAS.slice(1, 5));
  const total = a.tempos + b.tempos;
  return mc(rng, ref, "ligadura-soma", "media",
    `Uma ${a.nome} ligada a uma ${b.nome} pela ligadura de prolongamento soa por quantos tempos (semínima = 1)?`,
    temposTxt(total),
    [temposTxt(Math.abs(a.tempos - b.tempos) || total / 2), temposTxt(total * 2), temposTxt(Math.max(a.tempos, b.tempos)), temposTxt(total / 2)],
    `A ligadura soma os valores: ${fmt(a.tempos)} + ${fmt(b.tempos)} = ${fmt(total)} tempos, num som só.`);
});
reg("ligadura-visual", 4, "4.1", "visual", (rng, ref) => {
  const modo = ri(rng, 0, 1);
  if (modo === 0)
    return mc(rng, ref, "ligadura-visual", "facil",
      "Observe o arco que une as duas notas de mesma altura. Qual é a função dele?",
      "somar os valores das duas notas num som prolongado (ligadura)",
      ["indicar respiração entre as notas", "repetir o trecho desde o início", "aumentar a intensidade do som", "separar dois compassos"],
      "A ligadura une notas de mesma altura e soma os valores, sem novo ataque.",
      { kind: "simbolo", simbolo: "ligadura" });
  return mc(rng, ref, "ligadura-visual", "media",
    "Duas semínimas da mesma nota unidas por ligadura soam como:",
    "uma mínima, num som só de 2 tempos",
    ["duas semínimas atacadas separadamente", "uma semibreve de 4 tempos", "uma colcheia de meio tempo", "um som de 3 tempos"],
    "1 + 1 = 2 tempos prolongados, o valor de uma mínima.",
    { kind: "simbolo", simbolo: "ligadura" });
});
reg("ponto-aumento", 4, "4.2", "calculavel", (rng, ref) => {
  const f = pick(rng, FIGURAS.slice(0, 5));
  const total = f.tempos * 1.5;
  const modo = ri(rng, 0, 1);
  if (modo === 0)
    return mc(rng, ref, "ponto-aumento", "media",
      `Uma ${f.nome} pontuada (com ponto de aumento) vale quantos tempos (semínima = 1)?`,
      temposTxt(total),
      [temposTxt(f.tempos * 2), temposTxt(f.tempos), temposTxt(f.tempos / 2), temposTxt(f.tempos * 1.25)],
      `O ponto soma metade do valor: ${fmt(f.tempos)} + ${fmt(f.tempos / 2)} = ${fmt(total)} tempos.`);
  const metade = FIGURAS.find((x) => x.tempos === f.tempos / 2);
  return mc(rng, ref, "ponto-aumento", "media",
    `O ponto de aumento colocado depois de uma ${f.nome} acrescenta o valor de:`,
    metade ? `uma ${metade.nome}` : temposTxt(f.tempos / 2),
    FIGURAS.filter((x) => x.tempos !== f.tempos / 2).map((x) => `uma ${x.nome}`),
    `O ponto vale metade da figura: metade de ${fmt(f.tempos)} é ${fmt(f.tempos / 2)} tempo(s).`);
});
reg("ponto-visual", 4, "4.2", "visual", (rng, ref) => {
  const f = pick(rng, FIGURAS.slice(1, 4));
  return mc(rng, ref, "ponto-visual", "media",
    "Observe a figura pontuada desenhada na pauta. Quantos tempos ela vale (semínima = 1)?",
    temposTxt(f.tempos * 1.5),
    [temposTxt(f.tempos), temposTxt(f.tempos * 2), temposTxt(f.tempos / 2)],
    `É uma ${f.nome} pontuada: ${fmt(f.tempos)} + metade (${fmt(f.tempos / 2)}) = ${fmt(f.tempos * 1.5)} tempos.`,
    { kind: "figura", figura: f.nome, ponto: true });
});
const NUM_INTERVALO = ["uníssono", "segunda", "terça", "quarta", "quinta", "sexta", "sétima", "oitava"];
reg("intervalo-numero", 4, "4.3", "calculavel", (rng, ref) => {
  const i = ri(rng, 0, 6);
  const dist = ri(rng, 1, 7);
  const de = NOTAS[i] as string;
  const para = NOTAS[(i + dist) % 7] as string;
  const oitava = i + dist >= 7 ? " (na oitava acima)" : "";
  const correta = NUM_INTERVALO[dist] as string;
  const distratores = [NUM_INTERVALO[dist - 1], NUM_INTERVALO[dist + 1], NUM_INTERVALO[8 - dist], NUM_INTERVALO[dist + 2]]
    .filter((x): x is string => Boolean(x) && x !== correta);
  return mc(rng, ref, "intervalo-numero", "media",
    `Contando os nomes das notas, de ${de} até ${para}${oitava} (para cima) forma-se um intervalo de:`,
    correta, distratores,
    `Contam-se os dois extremos: ${de} até ${para} são ${dist + 1} nomes, intervalo de ${correta}.`);
});
reg("intervalo-semitons", 4, "4.3", "calculavel", (rng, ref) => {
  const pares: [string, string][] = [["Dó", "Mi"], ["Dó", "Sol"], ["Ré", "Fá"], ["Mi", "Sol"], ["Fá", "Lá"], ["Sol", "Si"], ["Lá", "Dó"], ["Dó", "Fá"], ["Ré", "Lá"], ["Mi", "Si"]];
  const [de, para] = pick(rng, pares);
  let semi = (SEMITONS[para] as number) - (SEMITONS[de] as number);
  if (semi <= 0) semi += 12;
  return mc(rng, ref, "intervalo-semitons", "dificil",
    `De ${de} até ${para} (para cima, notas naturais), quantos semitons há?`,
    `${semi} semitons`,
    [`${semi + 1} semitons`, `${semi - 1} semitons`, `${semi + 2} semitons`, `${12 - semi} semitons`],
    `Contando de semitom em semitom de ${de} a ${para}, são ${semi}.`);
});
reg("formula-em-3", 4, "4.4", "calculavel", (rng, ref) =>
  formulaQ(rng, ref, "formula-em-3", [[3, 4], [3, 8], [3, 2]]));
reg("movimento-em-3", 4, "4.5", "calculavel", (rng, ref) =>
  movimentoQ(rng, ref, "movimento-em-3", 3, ["para baixo", "para fora (direita)", "para cima"]));
reg("formula-em-2", 4, "4.6", "calculavel", (rng, ref) =>
  formulaQ(rng, ref, "formula-em-2", [[2, 4], [2, 2], [2, 8]]));
reg("movimento-em-2", 4, "4.7", "calculavel", (rng, ref) =>
  movimentoQ(rng, ref, "movimento-em-2", 2, ["para baixo", "para cima"]));

// ================= FASE 5 =================
reg("tercina", 5, "5.1", "calculavel", (rng, ref) => {
  const modo = ri(rng, 0, 2);
  if (modo === 0) {
    const f = pick(rng, FIGURAS.slice(1, 5));
    return mc(rng, ref, "tercina", "media",
      `Numa tercina de ${f.plural}, as 3 notas ocupam o tempo de quantas ${f.plural} comuns?`,
      "2",
      ["3", "1", "4", "6"],
      "A tercina encaixa 3 notas no tempo em que caberiam 2 da mesma figura.");
  }
  if (modo === 1) {
    const compassos = ri(rng, 1, 4);
    const total = compassos * 12;
    return mc(rng, ref, "tercina", "dificil",
      `Em ${compassos} ${compassos === 1 ? "compasso" : "compassos"} de 4/4, quantas colcheias de tercina cabem no total?`,
      String(total),
      [String(compassos * 8), String(compassos * 6), String(total * 2), String(compassos * 16)],
      `Cada tempo de semínima recebe 3 colcheias de tercina; 4 tempos × 3 = 12 por compasso.`);
  }
  return mc(rng, ref, "tercina", "media",
    "Três semínimas em tercina, juntas, duram o mesmo que:",
    "uma mínima (2 tempos)",
    ["três semínimas comuns (3 tempos)", "uma semibreve (4 tempos)", "uma semínima pontuada (1,5 tempo)", "uma colcheia (meio tempo)"],
    "A tercina de semínimas ocupa o tempo de 2 semínimas comuns: 2 tempos.");
});
reg("fermata", 5, "5.2", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "fermata", [
    { termo: "fermata", definicao: "o sinal que prolonga o valor da nota ou da pausa além do escrito, a critério da regência", lacuna: "o sinal que prolonga a nota além do valor escrito é a ______." },
    { termo: "ligadura", definicao: "o arco que soma os valores de duas notas de mesma altura num som só", lacuna: "o arco que soma valores de notas iguais é a ______." },
    { termo: "ponto de aumento", definicao: "o ponto depois da figura que acrescenta metade do seu valor", lacuna: "o ponto que acrescenta metade do valor da figura é o ______." },
    { termo: "vírgula de respiração", definicao: "o sinal que indica onde respirar ou fazer uma breve pausa na frase", lacuna: "o sinal que indica onde respirar na frase é a ______." },
  ]));
reg("fermata-visual", 5, "5.2", "visual", (rng, ref) =>
  mc(rng, ref, "fermata-visual", "facil",
    "Observe o sinal sobre a nota desenhada. O que ele indica?",
    "prolongar a nota além do valor escrito (fermata)",
    ["respirar antes da nota", "repetir a nota três vezes", "tocar a nota bem forte", "cortar a nota pela metade"],
    "A fermata suspende a contagem: a nota dura mais que o escrito, até a regência liberar.",
    { kind: "simbolo", simbolo: "fermata" }));
reg("formula-em-6", 5, "5.3", "calculavel", (rng, ref) => {
  const modo = ri(rng, 0, 1);
  if (modo === 0)
    return mc(rng, ref, "formula-em-6", "media",
      "Num compasso 6/8 conduzido em 2 tempos, cada tempo vale:",
      "uma semínima pontuada (3 colcheias)",
      ["uma semínima (2 colcheias)", "uma mínima pontuada (6 colcheias)", "uma colcheia", "uma mínima (4 colcheias)"],
      "Os 6 pulsos de colcheia agrupam-se de 3 em 3: 2 tempos de semínima pontuada.");
  return formulaQ(rng, ref, "formula-em-6", [[6, 8], [6, 4]]);
});
reg("movimento-em-6", 5, "5.4", "calculavel", (rng, ref) =>
  movimentoQ(rng, ref, "movimento-em-6", 2, ["para baixo", "para cima"]));
reg("movimento-alt-6", 5, "5.5", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "movimento-alt-6", [
    { termo: "movimento alternativo em 6", definicao: "conduzir os 6 pulsos um a um, em andamento mais lento, em vez de agrupar em 2 tempos", lacuna: "conduzir os 6 pulsos um a um, devagar, é o ______." },
    { termo: "movimento em 2 (compasso 6/8)", definicao: "agrupar os 6 pulsos de 3 em 3 e conduzir 2 tempos de semínima pontuada", lacuna: "agrupar os pulsos de 3 em 3 em 2 tempos é o ______." },
    { termo: "subdivisão ternária", definicao: "dividir cada tempo em 3 partes iguais, como no compasso composto", lacuna: "dividir o tempo em 3 partes iguais é a ______." },
    { termo: "subdivisão binária", definicao: "dividir cada tempo em 2 partes iguais, como no compasso simples", lacuna: "dividir o tempo em 2 partes iguais é a ______." },
  ]));

// ================= FASE 6 =================
reg("tom-semitom", 6, "6.1", "calculavel", (rng, ref) => {
  const modo = ri(rng, 0, 1);
  if (modo === 0) {
    const pares: [string, string, string][] = [
      ["Mi", "Fá", "um semitom"], ["Si", "Dó", "um semitom"], ["Dó", "Ré", "um tom"],
      ["Ré", "Mi", "um tom"], ["Fá", "Sol", "um tom"], ["Sol", "Lá", "um tom"], ["Lá", "Si", "um tom"],
    ];
    const [de, para, correta] = pick(rng, pares);
    return mc(rng, ref, "tom-semitom", "media",
      `Entre as notas naturais ${de} e ${para} (vizinhas), a distância é de:`,
      correta,
      ["um tom", "um semitom", "um tom e meio", "dois tons"].filter((d) => d !== correta),
      correta === "um semitom"
        ? `${de}-${para} é um dos dois pares naturais de semitom (Mi-Fá e Si-Dó).`
        : `${de}-${para} dista um tom inteiro; semitom natural só entre Mi-Fá e Si-Dó.`);
  }
  const tons = ri(rng, 1, 4);
  return mc(rng, ref, "tom-semitom", "facil",
    `${tons} ${tons === 1 ? "tom inteiro equivale" : "tons inteiros equivalem"} a quantos semitons?`,
    `${tons * 2} semitons`,
    [`${tons} semitons`, `${tons * 2 + 1} semitons`, `${tons * 4} semitons`, `${tons + 2} semitons`],
    `Cada tom tem 2 semitons: ${tons} × 2 = ${tons * 2}.`);
});
reg("acidentes", 6, "6.2", "calculavel", (rng, ref) => {
  const nota = pick(rng, NOTAS);
  const modo = ri(rng, 0, 2);
  if (modo === 0)
    return mc(rng, ref, "acidentes", "facil",
      `O sustenido colocado antes da nota ${nota} faz o som ficar:`,
      "um semitom mais agudo",
      ["um semitom mais grave", "um tom mais agudo", "um tom mais grave", "na mesma altura"],
      "Sustenido (♯) eleva a nota em um semitom.");
  if (modo === 1)
    return mc(rng, ref, "acidentes", "facil",
      `O bemol colocado antes da nota ${nota} faz o som ficar:`,
      "um semitom mais grave",
      ["um semitom mais agudo", "um tom mais grave", "um tom mais agudo", "na mesma altura"],
      "Bemol (♭) abaixa a nota em um semitom.");
  return mc(rng, ref, "acidentes", "media",
    `Depois de um ${nota}♯ no mesmo compasso, aparece um ${nota} com bequadro. O bequadro serve para:`,
    "anular o sustenido e voltar à nota natural",
    ["elevar a nota mais um semitom", "abaixar a nota um tom", "repetir o sustenido", "prolongar a nota"],
    "O bequadro (♮) cancela o acidente anterior e restaura a nota natural.");
});
reg("acidente-visual", 6, "6.2", "visual", (rng, ref) => {
  const tipos = [
    { acidente: "sustenido", nome: "sustenido (♯)", efeito: "eleva a nota em um semitom" },
    { acidente: "bemol", nome: "bemol (♭)", efeito: "abaixa a nota em um semitom" },
    { acidente: "bequadro", nome: "bequadro (♮)", efeito: "anula o acidente anterior, voltando à nota natural" },
  ];
  const alvo = pick(rng, tipos);
  return mc(rng, ref, "acidente-visual", "facil",
    "Observe o sinal desenhado antes da nota. Que acidente é esse?",
    alvo.nome,
    [...tipos.filter((t) => t.acidente !== alvo.acidente).map((t) => t.nome), "fermata"],
    `É o ${alvo.nome}: ${alvo.efeito}.`,
    { kind: "acidente", acidente: alvo.acidente });
});
reg("escalas-conceito", 6, "6.3", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "escalas-conceito", [
    { termo: "escala", definicao: "a sucessão ordenada de notas, subindo ou descendo, dentro de uma oitava", lacuna: "a sucessão ordenada de notas numa oitava é a ______." },
    { termo: "escala cromática", definicao: "a escala formada só por semitons, com os 12 sons da oitava", lacuna: "a escala só de semitons, com 12 sons, é a ______." },
    { termo: "escala diatônica", definicao: "a escala de oito notas consecutivas de nomes diferentes, com tons e semitons, repetindo a primeira no fim", lacuna: "a escala de 8 notas de nomes diferentes é a ______." },
    { termo: "oitava", definicao: "o intervalo entre uma nota e a repetição dela com o mesmo nome, 12 semitons acima", lacuna: "a repetição da nota 12 semitons acima forma a ______." },
  ]));
reg("graus-escala", 6, "6.4", "calculavel", (rng, ref) => {
  const esc = pick(rng, ESCALAS_MAIORES.slice(0, 10));
  const notas = escalaNotas(esc.tonica);
  const grau = ri(rng, 0, 6);
  const modo = ri(rng, 0, 1);
  if (modo === 0)
    return mc(rng, ref, "graus-escala", "media",
      `Na escala de ${esc.tonica} maior, qual nota ocupa o grau ${ROMANOS[grau]} (${GRAUS[grau]})?`,
      notas[grau] as string,
      notas.filter((_, i) => i !== grau),
      `A escala de ${esc.tonica} maior é ${notas.join("-")}; o grau ${ROMANOS[grau]} é ${notas[grau]}.`);
  return mc(rng, ref, "graus-escala", "media",
    `Na escala de ${esc.tonica} maior, a nota ${notas[grau]} é o grau:`,
    `${ROMANOS[grau]} (${GRAUS[grau]})`,
    GRAUS.map((g, i) => `${ROMANOS[i]} (${g})`).filter((_, i) => i !== grau),
    `${notas.join("-")}: ${notas[grau]} é o ${grau + 1}º grau, ${GRAUS[grau]}.`);
});
reg("escala-maior-estrutura", 6, "6.5", "calculavel", (rng, ref) => {
  const modo = ri(rng, 0, 1);
  if (modo === 0)
    return mc(rng, ref, "escala-maior-estrutura", "media",
      "Na escala maior, os semitons ficam entre quais graus?",
      "III-IV e VII-I (sensível-tônica)",
      ["I-II e V-VI", "II-III e VI-VII", "IV-V e I-II", "III-IV e V-VI"],
      "A escala maior segue tom-tom-semitom-tom-tom-tom-semitom: semitons entre III-IV e VII-I.");
  const esc = pick(rng, ESCALAS_MAIORES.filter((e) => e.tipo !== "nenhum").slice(0, 8));
  const notas = escalaNotas(esc.tonica);
  const grau = ri(rng, 1, 6);
  return mc(rng, ref, "escala-maior-estrutura", "dificil",
    `Montando a escala de ${esc.tonica} maior pelo padrão tom-tom-semitom-tom-tom-tom-semitom, a ${grau + 1}ª nota é:`,
    notas[grau] as string,
    notas.filter((_, i) => i !== grau),
    `${esc.tonica} maior: ${notas.join("-")}.`);
});
function armaduraQ(rng: Rng, ref: Ref, molde: string, tipo: "sustenido" | "bemol"): GenQuestion | null {
  const lista = ESCALAS_MAIORES.filter((e) => e.tipo === tipo);
  const esc = pick(rng, lista);
  const ordem = tipo === "sustenido" ? ORDEM_SUST : ORDEM_BEMOL;
  const modo = ri(rng, 0, 2);
  if (modo === 0)
    return mc(rng, ref, molde, "media",
      `A escala de ${esc.tonica} maior tem quantos ${tipo === "sustenido" ? "sustenidos" : "bemóis"} na armadura?`,
      `${esc.acidentes.length}`,
      [`${esc.acidentes.length + 1}`, `${Math.max(0, esc.acidentes.length - 1)}`, `${esc.acidentes.length + 2}`, "0"],
      `${esc.tonica} maior: ${esc.acidentes.join(", ")} — ${esc.acidentes.length} ${esc.acidentes.length === 1 ? (tipo === "sustenido" ? "sustenido" : "bemol") : (tipo === "sustenido" ? "sustenidos" : "bemóis")}.`);
  if (modo === 1) {
    const n = ri(rng, 1, 6);
    return mc(rng, ref, molde, "media",
      `Na ordem dos ${tipo === "sustenido" ? "sustenidos" : "bemóis"} da armadura, qual é o ${n}º acidente que aparece?`,
      ordem[n - 1] as string,
      ordem.filter((_, i) => i !== n - 1),
      `A ordem é ${ordem.join(", ")}; o ${n}º é ${ordem[n - 1]}.`);
  }
  const vizinhas = lista.filter((e) => e.tonica !== esc.tonica).map((e) => `${e.tonica} maior`);
  return mc(rng, ref, molde, "dificil",
    `Uma armadura com ${esc.acidentes.length} ${tipo === "sustenido" ? "sustenidos" : "bemóis"} (${esc.acidentes.join(", ")}) indica a tonalidade de:`,
    `${esc.tonica} maior`,
    vizinhas,
    `${esc.acidentes.length} ${tipo === "sustenido" ? "sustenidos" : "bemóis"} na armadura = ${esc.tonica} maior.`);
}
reg("escalas-sustenidos", 6, "6.6", "calculavel", (rng, ref) => armaduraQ(rng, ref, "escalas-sustenidos", "sustenido"));
reg("escalas-bemois", 6, "6.7", "calculavel", (rng, ref) => armaduraQ(rng, ref, "escalas-bemois", "bemol"));

// ================= FASE 7 =================
reg("armadura-clave", 7, "7.1", "calculavel", (rng, ref) => {
  const esc = pick(rng, ESCALAS_MAIORES.slice(0, 11));
  const modo = ri(rng, 0, 1);
  if (modo === 0) {
    const desc = esc.acidentes.length === 0
      ? "nenhum acidente"
      : `${esc.acidentes.length} ${esc.tipo === "sustenido" ? "sustenidos" : "bemóis"}: ${esc.acidentes.join(", ")}`;
    return mc(rng, ref, "armadura-clave", "dificil",
      `Um hino cuja armadura tem ${desc} está na tonalidade de:`,
      `${esc.tonica} maior`,
      ESCALAS_MAIORES.filter((e) => e.tonica !== esc.tonica).map((e) => `${e.tonica} maior`),
      `Armadura de ${desc} corresponde a ${esc.tonica} maior.`);
  }
  return mc(rng, ref, "armadura-clave", "media",
    `Para tocar um hino em ${esc.tonica} maior, a armadura de clave deve trazer:`,
    esc.acidentes.length === 0 ? "nenhum acidente" : esc.acidentes.join(", "),
    ESCALAS_MAIORES.filter((e) => e.tonica !== esc.tonica).map((e) =>
      e.acidentes.length === 0 ? "nenhum acidente" : e.acidentes.join(", ")),
    `${esc.tonica} maior tem na armadura: ${esc.acidentes.length ? esc.acidentes.join(", ") : "nenhum acidente"}.`);
});
reg("formula-em-9", 7, "7.2", "calculavel", (rng, ref) => {
  const modo = ri(rng, 0, 1);
  if (modo === 0)
    return mc(rng, ref, "formula-em-9", "media",
      "Num compasso 9/8 conduzido em 3 tempos, cada tempo vale:",
      "uma semínima pontuada (3 colcheias)",
      ["uma semínima (2 colcheias)", "uma mínima pontuada (6 colcheias)", "três semínimas", "uma colcheia"],
      "Os 9 pulsos agrupam-se de 3 em 3: 3 tempos de semínima pontuada.");
  return formulaQ(rng, ref, "formula-em-9", [[9, 8], [9, 4]]);
});
reg("movimento-em-9", 7, "7.3", "calculavel", (rng, ref) =>
  movimentoQ(rng, ref, "movimento-em-9", 3, ["para baixo", "para fora (direita)", "para cima"]));
reg("movimento-alt-9", 7, "7.4", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "movimento-alt-9", [
    { termo: "movimento alternativo em 9", definicao: "conduzir os 9 pulsos um a um, em andamento mais lento, em vez de agrupar em 3 tempos", lacuna: "conduzir os 9 pulsos um a um, devagar, é o ______." },
    { termo: "movimento em 3 (compasso 9/8)", definicao: "agrupar os 9 pulsos de 3 em 3 e conduzir 3 tempos de semínima pontuada", lacuna: "agrupar os 9 pulsos em 3 tempos é o ______." },
    { termo: "ternário composto", definicao: "o compasso de 3 tempos com subdivisão ternária, como o 9/8", lacuna: "o compasso de 3 tempos com subdivisão de 3 é o ______." },
    { termo: "ternário simples", definicao: "o compasso de 3 tempos com subdivisão binária, como o 3/4", lacuna: "o compasso de 3 tempos com subdivisão de 2 é o ______." },
  ]));
reg("formula-em-12", 7, "7.5", "calculavel", (rng, ref) => {
  const modo = ri(rng, 0, 1);
  if (modo === 0)
    return mc(rng, ref, "formula-em-12", "media",
      "Num compasso 12/8 conduzido em 4 tempos, cada tempo vale:",
      "uma semínima pontuada (3 colcheias)",
      ["uma semínima (2 colcheias)", "uma mínima (4 colcheias)", "uma mínima pontuada (6 colcheias)", "quatro colcheias"],
      "Os 12 pulsos agrupam-se de 3 em 3: 4 tempos de semínima pontuada.");
  return formulaQ(rng, ref, "formula-em-12", [[12, 8]]);
});
reg("movimento-em-12", 7, "7.6", "calculavel", (rng, ref) =>
  movimentoQ(rng, ref, "movimento-em-12", 4, ["para baixo", "para dentro (esquerda)", "para fora (direita)", "para cima"]));
reg("movimento-alt-12", 7, "7.7", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "movimento-alt-12", [
    { termo: "movimento alternativo em 12", definicao: "conduzir os 12 pulsos um a um, em andamento mais lento, em vez de agrupar em 4 tempos", lacuna: "conduzir os 12 pulsos um a um, devagar, é o ______." },
    { termo: "movimento em 4 (compasso 12/8)", definicao: "agrupar os 12 pulsos de 3 em 3 e conduzir 4 tempos de semínima pontuada", lacuna: "agrupar os 12 pulsos em 4 tempos é o ______." },
    { termo: "quaternário composto", definicao: "o compasso de 4 tempos com subdivisão ternária, como o 12/8", lacuna: "o compasso de 4 tempos com subdivisão de 3 é o ______." },
    { termo: "quaternário simples", definicao: "o compasso de 4 tempos com subdivisão binária, como o 4/4", lacuna: "o compasso de 4 tempos com subdivisão de 2 é o ______." },
  ]));

// ================= FASE 8 =================
reg("tonalidade", 8, "8.1", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "tonalidade", [
    { termo: "tonalidade", definicao: "a organização da peça em torno da nota principal da escala, a tônica, usando essencialmente as notas dessa escala", lacuna: "a organização da peça em torno da tônica é a ______." },
    { termo: "tônica", definicao: "a nota principal da escala, centro tonal em torno do qual a música gira", lacuna: "a nota principal, centro da tonalidade, é a ______." },
    { termo: "armadura de clave", definicao: "o conjunto de sustenidos ou bemóis no início da pauta que indica a tonalidade", lacuna: "os acidentes no início da pauta que indicam a tonalidade são a ______." },
    { termo: "centro tonal", definicao: "a nota de referência e repouso da peça, para onde a música tende a concluir", lacuna: "a nota de repouso para onde a música conclui é o ______." },
  ]));
reg("tonalidade-hino", 8, "8.1", "calculavel", (rng, ref) => {
  const esc = pick(rng, ESCALAS_MAIORES.slice(0, 11));
  return mc(rng, ref, "tonalidade-hino", "media",
    `Um hino em ${esc.tonica} maior tem como centro tonal (tônica) a nota:`,
    esc.tonica,
    escalaNotas(esc.tonica).filter((n) => n !== esc.tonica),
    `A tonalidade leva o nome da tônica: ${esc.tonica} maior gira em torno de ${esc.tonica}, e o baixo costuma terminar nela.`);
});
reg("acidentes-ocorrentes", 8, "8.2", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "acidentes-ocorrentes", [
    { termo: "acidente ocorrente", definicao: "o acidente escrito junto à nota, fora da armadura, válido só naquele compasso", lacuna: "o acidente junto à nota, válido só no compasso, é o ______." },
    { termo: "acidente de precaução (cortesia)", definicao: "o acidente escrito por cautela, para lembrar o músico de uma alteração que já não vale", lacuna: "o acidente escrito só por cautela, como lembrete, é o ______." },
    { termo: "acidente da armadura", definicao: "o sustenido ou bemol fixo no início da pauta, válido para toda a peça", lacuna: "o acidente fixo no início da pauta é o ______." },
    { termo: "bequadro", definicao: "o sinal que anula um acidente anterior e devolve a nota ao estado natural", lacuna: "o sinal que anula o acidente anterior é o ______." },
  ]));

// ================= FASE 9 =================
reg("repeticao", 9, "9.1", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "repeticao", [
    { termo: "barra de repetição", definicao: "a barra com dois pontos que manda tocar novamente o trecho, desde o sinal correspondente ou do início", lacuna: "a barra com dois pontos que manda repetir o trecho é a ______." },
    { termo: "casa 1 e casa 2", definicao: "os finais alternativos: na primeira vez toca-se a casa 1 e volta-se; na segunda, pula-se para a casa 2", lacuna: "os finais alternativos da repetição são a ______." },
    { termo: "barra dupla", definicao: "duas barras finas que marcam o fim de uma seção, sem encerrar a peça", lacuna: "as duas barras finas de fim de seção formam a ______." },
    { termo: "barra final", definicao: "a barra fina seguida de grossa que marca o encerramento da peça", lacuna: "a barra fina seguida de grossa do encerramento é a ______." },
  ]));
reg("repeticao-visual", 9, "9.1", "visual", (rng, ref) =>
  mc(rng, ref, "repeticao-visual", "media",
    "Observe o sinal desenhado no fim do trecho. O que o músico deve fazer ao chegar nele?",
    "voltar e tocar o trecho novamente (repetição)",
    ["encerrar a peça ali", "respirar e seguir sem repetir", "tocar o trecho em dobro de velocidade", "pular para o último compasso"],
    "Os dois pontos junto à barra indicam repetição do trecho.",
    { kind: "simbolo", simbolo: "repeticao" }));

// ================= FASE 10 =================
const DINAMICA = [
  { sigla: "ppp", nome: "molto pianissimo", desc: "extremamente suave" },
  { sigla: "pp", nome: "pianissimo", desc: "muito suave" },
  { sigla: "p", nome: "piano", desc: "suave" },
  { sigla: "mp", nome: "mezzo piano", desc: "meio suave" },
  { sigla: "mf", nome: "mezzo forte", desc: "meio forte" },
  { sigla: "f", nome: "forte", desc: "forte" },
  { sigla: "ff", nome: "fortissimo", desc: "muito forte" },
  { sigla: "fff", nome: "molto fortissimo", desc: "extremamente forte" },
];
reg("dinamica-ordem", 10, "10.1", "calculavel", (rng, ref) => {
  const i = ri(rng, 1, 6);
  const atual = DINAMICA[i] as (typeof DINAMICA)[number];
  const modo = ri(rng, 0, 2);
  if (modo === 0) {
    const prox = DINAMICA[i + 1] as (typeof DINAMICA)[number];
    return mc(rng, ref, "dinamica-ordem", "media",
      `Tocando em ${atual.sigla} (${atual.nome}), surge um sinal de crescendo sem dinâmica final indicada. O músico deve subir para:`,
      `${prox.sigla} (${prox.nome})`,
      DINAMICA.filter((d) => d.sigla !== prox.sigla).map((d) => `${d.sigla} (${d.nome})`),
      "Sem dinâmica final indicada, sobe-se um nível apenas: a dinâmica é gradual.");
  }
  if (modo === 1) {
    const ant = DINAMICA[i - 1] as (typeof DINAMICA)[number];
    return mc(rng, ref, "dinamica-ordem", "media",
      `Tocando em ${atual.sigla} (${atual.nome}), surge um sinal de decrescendo sem dinâmica final indicada. O músico deve descer para:`,
      `${ant.sigla} (${ant.nome})`,
      DINAMICA.filter((d) => d.sigla !== ant.sigla).map((d) => `${d.sigla} (${d.nome})`),
      "Sem dinâmica final indicada, desce-se um nível apenas.");
  }
  return mc(rng, ref, "dinamica-ordem", "facil",
    `A indicação de dinâmica “${atual.sigla}” significa:`,
    `${atual.nome} — ${atual.desc}`,
    DINAMICA.filter((d) => d.sigla !== atual.sigla).map((d) => `${d.nome} — ${d.desc}`),
    `${atual.sigla} = ${atual.nome}, ${atual.desc}.`);
});
reg("dinamica-visual", 10, "10.1", "visual", (rng, ref) => {
  const cresc = rng() < 0.5;
  return mc(rng, ref, "dinamica-visual", "facil",
    "Observe o sinal desenhado sob a pauta. O que ele pede?",
    cresc ? "aumentar a intensidade aos poucos (crescendo)" : "diminuir a intensidade aos poucos (decrescendo)",
    [
      cresc ? "diminuir a intensidade aos poucos (decrescendo)" : "aumentar a intensidade aos poucos (crescendo)",
      "acelerar o andamento aos poucos",
      "retardar o andamento aos poucos",
      "repetir o trecho",
    ],
    cresc
      ? "O sinal que abre para a direita é o crescendo: intensidade aumentando gradualmente."
      : "O sinal que fecha para a direita é o decrescendo: intensidade diminuindo gradualmente.",
    { kind: "simbolo", simbolo: cresc ? "crescendo" : "decrescendo" });
});
reg("dinamica-conceito", 10, "10.1", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "dinamica-conceito", [
    { termo: "dinâmica", definicao: "a variação gradual da intensidade do som, para mais forte ou mais fraco", lacuna: "a variação gradual da intensidade do som é a ______." },
    { termo: "dinâmica natural", definicao: "a variação de intensidade sem indicação escrita, seguindo o sentido lógico da música e da poesia", lacuna: "a variação de intensidade sem sinal escrito, pelo sentido da música, é a ______." },
    { termo: "crescendo", definicao: "o aumento gradual da intensidade do som, indicado pelo sinal que se abre", lacuna: "o aumento gradual da intensidade é o ______." },
    { termo: "decrescendo", definicao: "a diminuição gradual da intensidade do som, indicada pelo sinal que se fecha", lacuna: "a diminuição gradual da intensidade é o ______." },
  ]));

// ================= FASE 11 =================
reg("acento-metrico", 11, "11.1", "calculavel", (rng, ref) => {
  const padroes: { formula: string; padrao: string[] }[] = [
    { formula: "2/4", padrao: ["Forte", "fraco"] },
    { formula: "3/4", padrao: ["Forte", "fraco", "fraco"] },
    { formula: "4/4", padrao: ["Forte", "fraco", "meio Forte", "fraco"] },
    { formula: "6/8 em 2 tempos", padrao: ["Forte", "fraco"] },
    { formula: "9/8 em 3 tempos", padrao: ["Forte", "fraco", "fraco"] },
    { formula: "12/8 em 4 tempos", padrao: ["Forte", "fraco", "meio Forte", "fraco"] },
  ];
  const p = pick(rng, padroes);
  const i = ri(rng, 0, p.padrao.length - 1);
  const correta = p.padrao[i] as string;
  return mc(rng, ref, "acento-metrico", "media",
    `No compasso ${p.formula}, o acento métrico do ${i + 1}º tempo é:`,
    correta,
    ["Forte", "meio Forte", "fraco", "fortíssimo"].filter((d) => d !== correta),
    `Padrão do ${p.formula}: ${p.padrao.join(" - ")}. O acento métrico é sentido naturalmente, sem forçar a intensidade.`);
});
function classificacaoQ(rng: Rng, ref: Ref, molde: string): GenQuestion | null {
  const simples: [number, number][] = [[2, 4], [3, 4], [4, 4], [2, 2], [3, 8], [4, 2]];
  const compostos: [number, number][] = [[6, 8], [9, 8], [12, 8], [6, 4], [9, 4]];
  const ehSimples = rng() < 0.5;
  const [num, den] = pick(rng, ehSimples ? simples : compostos);
  const modo = ri(rng, 0, 1);
  if (modo === 0)
    return mc(rng, ref, molde, "media",
      `O compasso ${num}/${den} é classificado como:`,
      ehSimples ? "compasso simples (subdivisão binária)" : "compasso composto (subdivisão ternária)",
      [
        ehSimples ? "compasso composto (subdivisão ternária)" : "compasso simples (subdivisão binária)",
        "compasso alternado",
        "compasso de repetição",
      ],
      ehSimples
        ? `Número superior ${num} (2, 3 ou 4) e unidade de tempo simples: compasso simples, subdivisão em 2.`
        : `Número superior ${num} (6, 9 ou 12): os pulsos agrupam-se de 3 em 3, compasso composto, subdivisão em 3.`);
  const tempos = ehSimples ? num : num / 3;
  const ut = ehSimples ? figByDenom(den).nome : `${figByDenom(den * 2).nome} pontuada`;
  return mc(rng, ref, molde, "dificil",
    `Conduzindo o compasso ${num}/${den} agrupado, quantos tempos ele tem e qual é a unidade de tempo?`,
    `${tempos} tempos, unidade de tempo = ${ut}`,
    [
      `${num} tempos, unidade de tempo = ${figByDenom(den).nome}`,
      `${tempos * 2} tempos, unidade de tempo = ${ut}`,
      `${Math.max(1, tempos - 1)} tempos, unidade de tempo = ${ut}`,
      `${tempos} tempos, unidade de tempo = ${figByDenom(den).nome}`,
    ].filter((d) => d !== `${tempos} tempos, unidade de tempo = ${ut}`),
    ehSimples
      ? `${num}/${den}: ${num} tempos de ${ut}.`
      : `${num}/${den}: pulsos de 3 em 3 formam ${tempos} tempos de ${ut}.`);
}
reg("compasso-simples", 11, "11.2", "calculavel", (rng, ref) => classificacaoQ(rng, ref, "compasso-simples"));
reg("compasso-composto", 11, "11.3", "calculavel", (rng, ref) => classificacaoQ(rng, ref, "compasso-composto"));
reg("compassos-alternados", 11, "11.4", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "compassos-alternados", [
    { termo: "compassos alternados", definicao: "a alternância de fórmulas de compasso diferentes ao longo da mesma peça", lacuna: "a troca de fórmula de compasso no meio da peça é o caso dos ______." },
    { termo: "compasso simples", definicao: "o compasso cuja unidade de tempo se divide em 2 partes iguais, número superior 2, 3 ou 4", lacuna: "o compasso de subdivisão binária é o ______." },
    { termo: "compasso composto", definicao: "o compasso cujos pulsos se agrupam de 3 em 3, número superior 6, 9 ou 12, unidade de tempo pontuada", lacuna: "o compasso de subdivisão ternária é o ______." },
    { termo: "acento métrico", definicao: "a acentuação forte ou fraca de cada tempo do compasso", lacuna: "a força de cada tempo do compasso é o ______." },
  ]));

// ================= FASE 12 =================
reg("sincopa", 12, "12.1", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "sincopa", [
    { termo: "síncopa", definicao: "o som articulado no tempo fraco que se prolonga sobre o tempo forte seguinte, deslocando o acento métrico", lacuna: "o som do tempo fraco prolongado sobre o forte é a ______." },
    { termo: "contratempo", definicao: "as notas executadas no tempo fraco, com os tempos fortes preenchidos por pausas", lacuna: "notas no tempo fraco e pausas no forte formam o ______." },
    { termo: "síncopa regular", definicao: "a síncopa formada por notas de mesma duração", lacuna: "a síncopa de notas com a mesma duração é a ______." },
    { termo: "síncopa irregular", definicao: "a síncopa formada por notas de durações diferentes", lacuna: "a síncopa de notas com durações diferentes é a ______." },
  ]));
reg("contratempo", 12, "12.2", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "contratempo", [
    { termo: "contratempo", definicao: "as notas executadas em tempo fraco ou parte fraca, ficando os tempos fortes preenchidos por pausas", lacuna: "notas no fraco e pausas no forte formam o ______." },
    { termo: "síncopa", definicao: "o som articulado no tempo fraco que se prolonga sobre o tempo forte seguinte", lacuna: "o som do fraco prolongado sobre o forte é a ______." },
    { termo: "contratempo regular", definicao: "o contratempo em que a pausa e a nota têm a mesma duração", lacuna: "o contratempo de pausa e nota iguais é o ______." },
    { termo: "contratempo irregular", definicao: "o contratempo em que a pausa e a nota têm durações diferentes", lacuna: "o contratempo de pausa e nota diferentes é o ______." },
  ]));

// ================= FASE 13 =================
reg("ritmos-iniciais", 13, "13.1", "calculavel", (rng, ref) => {
  const modo = ri(rng, 0, 2);
  if (modo === 0) {
    const casos = [
      { desc: "a primeira nota soa já no primeiro tempo do primeiro compasso, no tempo forte", correta: "tético" },
      { desc: "notas curtas vêm antes do primeiro compasso completo, como uma preparação (compasso “zero”)", correta: "anacrúsico" },
      { desc: "o primeiro tempo é ocupado por pausa e as notas começam no contratempo, abrangendo mais da metade do compasso", correta: "acéfalo" },
    ];
    const c = pick(rng, casos);
    return mc(rng, ref, "ritmos-iniciais", "media",
      `Um hino começa assim: ${c.desc}. Esse ritmo inicial é:`,
      c.correta,
      ["tético", "anacrúsico", "acéfalo", "sincopado"].filter((d) => d !== c.correta),
      `Esse começo é ${c.correta}: tético começa no tempo 1, anacrúsico tem notas antes do 1º compasso e acéfalo começa em contratempo com pausa no tempo forte.`);
  }
  if (modo === 1) {
    const ternario = rng() < 0.5;
    return mc(rng, ref, "ritmos-iniciais", "dificil",
      `Num compasso ${ternario ? "ternário (3/4)" : "quaternário (4/4)"}, as notas iniciais antes do primeiro compasso são consideradas anacruse quando abrangem até:`,
      ternario ? "dois terços do compasso" : "a metade do compasso",
      ["o compasso inteiro", ternario ? "a metade do compasso" : "dois terços do compasso", "um quarto do compasso"],
      "Anacruse: até metade do compasso binário/quaternário, ou até dois terços do ternário; acima disso é acéfalo.");
  }
  return mc(rng, ref, "ritmos-iniciais", "media",
    "O contratempo que aparece no meio do hino, longe do início, deve ser chamado de:",
    "apenas contratempo, nunca ritmo acéfalo",
    ["ritmo inicial acéfalo", "anacruse", "ritmo tético", "fermata"],
    "Ritmo inicial só existe no começo da partitura; no meio é só contratempo.");
});

// ================= FASE 14 =================
reg("notas-pontuadas", 14, "14.1", "calculavel", (rng, ref) => {
  const modo = ri(rng, 0, 2);
  if (modo === 0) {
    const f = pick(rng, FIGURAS.slice(1, 4));
    const sub = FIGURAS.find((x) => x.tempos === f.tempos / 2);
    return mc(rng, ref, "notas-pontuadas", "dificil",
      `Num compasso composto, uma ${f.nome} pontuada se subdivide em quantas ${sub ? sub.plural : "figuras menores"}?`,
      "3",
      ["2", "4", "6", "1"],
      `A ${f.nome} pontuada vale ${fmt(f.tempos * 1.5)} tempos e se divide em 3 partes iguais de ${sub ? sub.nome : "metade"}.`);
  }
  if (modo === 1)
    return mc(rng, ref, "notas-pontuadas", "media",
      "Em 6/8, o tempo de semínima pontuada se subdivide em:",
      "3 colcheias iguais",
      ["2 colcheias iguais", "4 semicolcheias iguais", "2 semínimas", "6 fusas"],
      "Subdivisão ternária: cada tempo do 6/8 tem 3 colcheias.");
  const f = pick(rng, FIGURAS.slice(0, 4));
  return mc(rng, ref, "notas-pontuadas", "media",
    `Comparando uma ${f.nome} pontuada com uma ${f.nome} simples, a pontuada dura:`,
    "uma vez e meia o valor da simples",
    ["o dobro da simples", "metade da simples", "o mesmo que a simples", "três vezes a simples"],
    "O ponto soma metade: valor × 1,5.");
});

// ================= FASE 15 =================
reg("andamento", 15, "15.1", "calculavel", (rng, ref) => {
  const modo = ri(rng, 0, 1);
  if (modo === 0) {
    const min = pick(rng, [50, 56, 60, 63, 66, 69, 72, 80, 92, 100, 108, 112, 120]);
    const max = min + pick(rng, [10, 14, 20, 24, 30]);
    const media = Math.round((min + max) / 2);
    return mc(rng, ref, "andamento", "media",
      `Um hino traz a marcação de velocidade ${min}–${max}. Perto de qual velocidade se recomenda executá-lo?`,
      `perto de ${media}, a média da faixa`,
      [`em ${min}, o mínimo da faixa`, `em ${max}, o máximo da faixa`, `acima de ${max}, para render mais`, `abaixo de ${min}, com mais reverência`],
      `A recomendação é ficar perto da média entre mínimo e máximo: (${min} + ${max}) ÷ 2 ≈ ${media}.`);
  }
  const termos = [
    { termo: "andante", desc: "andamento moderado, como um passo de caminhada" },
    { termo: "allegro", desc: "andamento rápido e vivo" },
    { termo: "adagio", desc: "andamento lento e repousado" },
    { termo: "presto", desc: "andamento muito rápido" },
    { termo: "moderato", desc: "andamento moderado, entre o andante e o allegro" },
  ];
  const alvo = pick(rng, termos);
  return mc(rng, ref, "andamento", "facil",
    `A expressão italiana de andamento “${alvo.termo}” indica:`,
    alvo.desc,
    termos.filter((t) => t.termo !== alvo.termo).map((t) => t.desc),
    `${cap(alvo.termo)}: ${alvo.desc}. Nos hinos, a velocidade vem marcada em números no início.`);
});
reg("poco-rallentando", 15, "15.2", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "poco-rallentando", [
    { termo: "poco rallentando (poco rall.)", definicao: "a pequena redução gradativa da velocidade onde está indicado", lacuna: "a pequena redução gradativa da velocidade é o ______." },
    { termo: "fermata", definicao: "o prolongamento de uma nota além do valor escrito, suspendendo momentaneamente o andamento", lacuna: "o prolongamento da nota que suspende o andamento é a ______." },
    { termo: "andamento", definicao: "a velocidade indicada no início da peça, por expressão italiana ou marcação numérica", lacuna: "a velocidade indicada no início da peça é o ______." },
    { termo: "acelerando", definicao: "o aumento gradativo da velocidade ao longo do trecho", lacuna: "o aumento gradativo da velocidade é o ______." },
  ]));
reg("modificacao-indevida", 15, "15.3", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "modificacao-indevida", [
    { termo: "modificação indevida de andamento", definicao: "retardar ou acelerar onde não há indicação, confundindo expressão musical com mudança de velocidade", lacuna: "retardar sem indicação escrita é a ______." },
    { termo: "poco rallentando", definicao: "a pequena redução gradativa da velocidade somente onde está escrito", lacuna: "a redução gradativa só onde está escrito é o ______." },
    { termo: "expressão musical", definicao: "a interpretação do sentimento da poesia, que não deve alterar a velocidade precisa do andamento", lacuna: "a interpretação do sentimento sem mudar a velocidade é a ______." },
    { termo: "proporção entre as figuras", definicao: "a relação exata dos valores, que deve ser mantida em qualquer andamento, sem cortar nem esticar figuras longas", lacuna: "a relação exata dos valores em qualquer velocidade é a ______." },
  ]));

// ================= FASE 16 =================
reg("frases-semifrases", 16, "16.1", "calculavel", (rng, ref) => {
  const modo = ri(rng, 0, 1);
  if (modo === 0) {
    const frases = ri(rng, 2, 5);
    return mc(rng, ref, "frases-semifrases", "media",
      `Nos hinos, a frase tem normalmente 4 compassos. Uma estrofe com ${frases} frases tem cerca de quantos compassos?`,
      `${frases * 4} compassos`,
      [`${frases * 2} compassos`, `${frases * 8} compassos`, `${frases + 4} compassos`, `${frases * 4 + 2} compassos`],
      `${frases} frases × 4 compassos = ${frases * 4} compassos, cada frase dividida em duas semifrases.`);
  }
  return mc(rng, ref, "frases-semifrases", "media",
    "Sobre as vírgulas de respiração e as semifrases, o correto é:",
    "a vírgula indica respiração normal ou curta, mas não define onde termina a semifrase",
    [
      "toda vírgula maior encerra uma semifrase",
      "toda vírgula menor encerra uma frase",
      "sem vírgula não existe semifrase",
    ],
    "Vírgulas maiores/menores falam da respiração; a semifrase se percebe pelo sentido musical, não pela vírgula.");
});
reg("interpretacao", 16, "16.2", "conceitual", (rng, ref) =>
  conceitoQ(rng, ref, "interpretacao", [
    { termo: "interpretação musical", definicao: "a arte de compreender as intenções e sentimentos do compositor e transmiti-los pelo som", lacuna: "compreender e transmitir os sentimentos do compositor é a ______." },
    { termo: "frasear", definicao: "evidenciar, pelas acentuações e pela dinâmica, o início e o fim de cada frase", lacuna: "evidenciar início e fim de cada frase é ______." },
    { termo: "inspiração da poesia", definicao: "a mensagem da letra do hino, que determina como ele deve ser executado, e não palavras isoladas", lacuna: "a mensagem da letra que guia a execução é a ______." },
    { termo: "dinâmica natural", definicao: "a variação de intensidade sem sinal escrito, seguindo o discurso musical e a poesia", lacuna: "a variação de intensidade pelo sentido da poesia é a ______." },
  ]));
const EXPRESSOES = [
  { nome: "Solene", desc: "grandiosidade respeitosa, como diante de uma autoridade; dirigimo-nos a Deus falando da Sua grandeza" },
  { nome: "Majestoso", desc: "som imponente, reconhecendo a majestade de Deus ao falarmos entre nós da Sua grandeza" },
  { nome: "Com júbilo", desc: "contentamento e felicidade pela salvação, louvando a Deus e a Jesus Cristo" },
  { nome: "Com veneração", desc: "reverência e adoração, com som mais suave que o solene, pelo amor e reconhecimento da dádiva da salvação" },
  { nome: "Com submissão", desc: "suavidade e cuidado, reconhecendo nossa pequena estatura perante Deus" },
  { nome: "Com humildade", desc: "leveza de clamor da alma que reconhece erros e fraquezas, pedindo perdão e piedade" },
];
reg("indicacoes-interpretativas", 16, "16.3", "conceitual", (rng, ref) => {
  const alvo = pick(rng, EXPRESSOES);
  const modo = ri(rng, 0, 1);
  if (modo === 0)
    return mc(rng, ref, "indicacoes-interpretativas", "media",
      `A indicação interpretativa “${alvo.nome}” pede uma execução de:`,
      alvo.desc,
      EXPRESSOES.filter((e) => e.nome !== alvo.nome).map((e) => e.desc),
      `${alvo.nome}: ${alvo.desc}.`);
  return mc(rng, ref, "indicacoes-interpretativas", "media",
    `Um hino que pede ${alvo.desc} traz, provavelmente, a indicação:`,
    alvo.nome,
    EXPRESSOES.filter((e) => e.nome !== alvo.nome).map((e) => e.nome),
    `Essa descrição é a da indicação “${alvo.nome}”.`);
});


// ---------- Moldes complementares (visual nas fases sem molde visual e
// reforço das fases com poucos itens) ----------
function compassoSomaQ(rng: Rng, ref: Ref, molde: string, formula: [number, number]): GenQuestion | null {
  const ut = figByDenom(formula[1]);
  const totalTempos = formula[0] * ut.tempos;
  // monta um compasso completo com figuras sorteadas
  const notas: { pos: number; figura: string; ponto?: boolean }[] = [];
  let restante = totalTempos;
  let pos = ri(rng, 2, 5);
  while (restante > 0.001 && notas.length < 8) {
    const opcoes = FIGURAS.filter((f) => f.tempos <= restante && f.tempos >= 0.25);
    if (!opcoes.length) break;
    const f = pick(rng, opcoes);
    notas.push({ pos, figura: f.nome });
    restante -= f.tempos;
    pos = Math.max(0, Math.min(8, pos + ri(rng, -2, 2)));
  }
  if (restante > 0.001 || notas.length < 2) return null;
  const modo = ri(rng, 0, 1);
  if (modo === 0)
    return mc(rng, ref, molde, "media",
      `Observe o compasso desenhado (${formula[0]}/${formula[1]}). Somando as figuras, quantos tempos de semínima ele tem?`,
      temposTxt(totalTempos),
      [temposTxt(totalTempos * 2), temposTxt(totalTempos / 2), temposTxt(totalTempos + 1), temposTxt(Math.max(0.5, totalTempos - 1))],
      `O compasso ${formula[0]}/${formula[1]} completo soma ${temposTxt(totalTempos)}.`,
      { kind: "compasso", clave: "sol", formula, notas });
  return mc(rng, ref, molde, "media",
    `Observe o compasso desenhado. Ele está completo para a fórmula ${formula[0]}/${formula[1]}?`,
    "sim, as figuras somam exatamente o compasso",
    ["não, falta um tempo", "não, sobra um tempo", "não, falta meio tempo"],
    `As figuras somam ${temposTxt(totalTempos)}, o total do ${formula[0]}/${formula[1]}.`,
    { kind: "compasso", clave: "sol", formula, notas });
}
reg("compasso-visual-solfejo", 3, "3.4", "visual", (rng, ref) => compassoSomaQ(rng, ref, "compasso-visual-solfejo", [4, 4]));
reg("compasso-visual-simples", 11, "11.2", "visual", (rng, ref) =>
  compassoSomaQ(rng, ref, "compasso-visual-simples", pick(rng, [[4, 4], [3, 4], [2, 4]] as [number, number][])));
reg("compasso-visual-composto", 11, "11.3", "visual", (rng, ref) =>
  compassoSomaQ(rng, ref, "compasso-visual-composto", pick(rng, [[6, 8], [9, 8]] as [number, number][])));
reg("compasso-visual-pontuado", 14, "14.1", "visual", (rng, ref) => {
  const f = pick(rng, FIGURAS.slice(1, 4));
  return mc(rng, ref, "compasso-visual-pontuado", "media",
    "Observe a figura pontuada desenhada. Em quantas partes iguais ela se subdivide?",
    "3 partes iguais",
    ["2 partes iguais", "4 partes iguais", "6 partes iguais"],
    `A ${f.nome} pontuada vale ${fmt(f.tempos * 1.5)} tempos e se divide em 3 partes iguais (subdivisão ternária).`,
    { kind: "figura", figura: f.nome, ponto: true });
});
function armaduraVisualQ(rng: Rng, ref: Ref, molde: string): GenQuestion | null {
  const esc = pick(rng, ESCALAS_MAIORES.filter((e) => e.acidentes.length >= 1 && e.acidentes.length <= 5));
  return mc(rng, ref, molde, "dificil",
    "Observe a armadura desenhada no início da pauta (clave de Sol). Ela indica a tonalidade de:",
    `${esc.tonica} maior`,
    ESCALAS_MAIORES.filter((e) => e.tonica !== esc.tonica).map((e) => `${e.tonica} maior`),
    `São ${esc.acidentes.length} ${esc.acidentes.length === 1 ? (esc.tipo === "sustenido" ? "sustenido" : "bemol") : (esc.tipo === "sustenido" ? "sustenidos" : "bemóis")} (${esc.acidentes.join(", ")}): ${esc.tonica} maior.`,
    { kind: "armadura", clave: "sol", acidente: esc.tipo, qtd: esc.acidentes.length });
}
reg("armadura-visual", 7, "7.1", "visual", (rng, ref) => armaduraVisualQ(rng, ref, "armadura-visual"));
reg("tonalidade-visual", 8, "8.1", "visual", (rng, ref) => armaduraVisualQ(rng, ref, "tonalidade-visual"));
reg("repeticao-calculo", 9, "9.1", "calculavel", (rng, ref) => {
  const compassos = ri(rng, 4, 12);
  const modo = ri(rng, 0, 1);
  if (modo === 0)
    return mc(rng, ref, "repeticao-calculo", "media",
      `Um trecho de ${compassos} compassos tem barra de repetição no fim, sem casas. Quantos compassos são tocados no total, contando a repetição?`,
      String(compassos * 2),
      [String(compassos), String(compassos * 2 + 1), String(compassos + 2), String(compassos * 3)],
      `Toca-se o trecho e repete-se: ${compassos} × 2 = ${compassos * 2} compassos.`);
  return mc(rng, ref, "repeticao-calculo", "media",
    "Num trecho com casa 1 e casa 2, a ordem de execução é:",
    "trecho → casa 1 → volta ao início → trecho → casa 2",
    [
      "trecho → casa 2 → volta ao início → trecho → casa 1",
      "casa 1 → casa 2 → trecho duas vezes",
      "trecho → casa 1 → casa 2, sem voltar",
    ],
    "Na primeira vez toca-se a casa 1 e volta-se; na segunda, pula-se a casa 1 e toca-se a casa 2.");
});
reg("dinamica-comparacao", 10, "10.1", "calculavel", (rng, ref) => {
  const i = ri(rng, 0, 6);
  const j = ri(rng, 0, 6);
  if (i === j) return null;
  const a = DINAMICA[i] as (typeof DINAMICA)[number];
  const b = DINAMICA[j] as (typeof DINAMICA)[number];
  const maisForte = i > j ? a : b;
  return mc(rng, ref, "dinamica-comparacao", "facil",
    `Entre ${a.sigla} (${a.nome}) e ${b.sigla} (${b.nome}), qual indicação pede o som mais forte?`,
    `${maisForte.sigla} (${maisForte.nome})`,
    DINAMICA.filter((d) => d.sigla !== maisForte.sigla).map((d) => `${d.sigla} (${d.nome})`),
    `Na escala pp < p < mp < mf < f < ff, ${maisForte.sigla} é o mais forte dos dois.`);
});
reg("sincopa-contratempo-descricao", 12, "12.1", "calculavel", (rng, ref) => {
  const casos = [
    { desc: "uma nota começa na parte fraca do tempo e se prolonga, ligada, sobre o tempo forte seguinte", correta: "síncopa" },
    { desc: "o tempo forte tem pausa e a nota soa só na parte fraca do tempo", correta: "contratempo" },
    { desc: "duas notas de mesma duração formam o deslocamento, a primeira no fraco prolongada sobre o forte", correta: "síncopa regular" },
    { desc: "pausa e nota de durações diferentes, com som só na parte fraca", correta: "contratempo irregular" },
  ];
  const c = pick(rng, casos);
  return mc(rng, ref, "sincopa-contratempo-descricao", "dificil",
    `Num trecho acontece o seguinte: ${c.desc}. Isso é:`,
    c.correta,
    ["síncopa", "contratempo", "síncopa regular", "contratempo irregular", "fermata"].filter((d) => d !== c.correta),
    `Síncopa prolonga o som do fraco sobre o forte; contratempo deixa o forte em pausa. O caso é ${c.correta}.`);
});
reg("ritmo-inicial-calculo", 13, "13.1", "calculavel", (rng, ref) => {
  const casos: { formula: string; anacruse: string; correta: string; porque: string }[] = [
    { formula: "4/4", anacruse: "1 tempo de notas antes do primeiro compasso completo", correta: "anacrúsico", porque: "1 tempo é até a metade do 4/4" },
    { formula: "4/4", anacruse: "2 tempos de notas antes do primeiro compasso completo", correta: "anacrúsico", porque: "2 tempos é exatamente a metade do 4/4" },
    { formula: "3/4", anacruse: "2 tempos de notas antes do primeiro compasso completo", correta: "anacrúsico", porque: "2 tempos são dois terços do 3/4" },
    { formula: "3/4", anacruse: "1 tempo de notas antes do primeiro compasso completo", correta: "anacrúsico", porque: "1 tempo está dentro dos dois terços do 3/4" },
    { formula: "2/4", anacruse: "1 tempo e meio de notas no início, sem pausa escrita, e o compasso se completa depois", correta: "acéfalo", porque: "mais da metade do 2/4 soando a partir do contratempo" },
    { formula: "4/4", anacruse: "a primeira nota soa no tempo 1 do primeiro compasso completo", correta: "tético", porque: "começa no tempo forte do primeiro compasso" },
  ];
  const c = pick(rng, casos);
  return mc(rng, ref, "ritmo-inicial-calculo", "dificil",
    `Um hino em ${c.formula} começa com ${c.anacruse}. O ritmo inicial é:`,
    c.correta,
    ["tético", "anacrúsico", "acéfalo", "sincopado"].filter((d) => d !== c.correta),
    `É ${c.correta}: ${c.porque}.`);
});
reg("ritmo-inicial-ajuste", 13, "13.1", "calculavel", (rng, ref) => {
  const total = pick(rng, [3, 4]);
  const anacruse = ri(rng, 1, total - 1);
  return mc(rng, ref, "ritmo-inicial-ajuste", "dificil",
    `Um hino em ${total}/4 tem anacruse de ${anacruse} ${anacruse === 1 ? "tempo" : "tempos"}. Fazendo o ajuste no último compasso, ele é escrito com quantos tempos?`,
    `${total - anacruse} tempos`,
    [`${total} tempos`, `${anacruse} tempos`, `${total + anacruse} tempos`, `${Math.max(1, total - anacruse - 1)} tempos`],
    `O último compasso completa a anacruse: ${total} − ${anacruse} = ${total - anacruse} tempos. O ajuste é comum nos hinos, mas não obrigatório.`);
});
reg("ritmo-inicial-visual", 13, "13.1", "visual", (rng, ref) => {
  // primeiro compasso completo começando no tempo 1 = tético
  const notas = [
    { pos: 4, figura: "seminima" }, { pos: 5, figura: "seminima" },
    { pos: 4, figura: "minima" },
  ];
  return mc(rng, ref, "ritmo-inicial-visual", "media",
    "Observe o primeiro compasso desenhado (4/4), que começa com nota no primeiro tempo e está completo. O ritmo inicial é:",
    "tético",
    ["anacrúsico", "acéfalo", "sincopado"],
    "Som já no tempo forte do primeiro compasso completo: ritmo tético.",
    { kind: "compasso", clave: "sol", formula: [4, 4], notas });
});
reg("andamento-visual", 15, "15.2", "visual", (rng, ref) =>
  mc(rng, ref, "andamento-visual", "facil",
    "Observe o sinal sobre a nota final desenhada. Ao chegar nele, o músico deve:",
    "prolongar a nota além do valor escrito, até a regência liberar (fermata)",
    ["retardar aos poucos as notas seguintes (poco rall.)", "respirar e cortar a nota", "repetir a nota"],
    "A fermata suspende a contagem naquela nota; poco rall. é redução gradativa escrita em palavras.",
    { kind: "simbolo", simbolo: "fermata" }));
reg("frase-visual", 16, "16.1", "visual", (rng, ref) => {
  const cresc = rng() < 0.5;
  return mc(rng, ref, "frase-visual", "media",
    "Observe o sinal desenhado sob a pauta, no meio da frase. Ele pede:",
    cresc ? "crescer a intensidade aos poucos, fraseando com a dinâmica" : "diminuir a intensidade aos poucos, fraseando com a dinâmica",
    [
      cresc ? "diminuir a intensidade aos poucos" : "crescer a intensidade aos poucos",
      "acelerar o andamento da frase",
      "retardar o andamento da frase",
      "respirar no meio da frase",
    ],
    "Frasear é evidenciar início e fim da frase também pela dinâmica, sem mudar o andamento.",
    { kind: "simbolo", simbolo: cresc ? "crescendo" : "decrescendo" });
});


reg("contratempo-visual", 12, "12.2", "visual", (rng, ref) => {
  const notas = [
    { pos: 4, figura: "colcheia", pausa: true },
    { pos: 4, figura: "colcheia" },
    { pos: 5, figura: "colcheia", pausa: true },
    { pos: 5, figura: "colcheia" },
    { pos: 4, figura: "seminima" },
    { pos: 2, figura: "seminima" },
  ];
  return mc(rng, ref, "contratempo-visual", "dificil",
    "Observe o compasso desenhado (4/4): nos dois primeiros tempos há pausa na parte forte e nota na parte fraca. Esse recurso é:",
    "contratempo",
    ["síncopa", "fermata", "anacruse", "ligadura"],
    "Tempo forte em pausa e nota na parte fraca: contratempo. Na síncopa o som do fraco se prolonga sobre o forte.",
    { kind: "compasso", clave: "sol", formula: [4, 4], notas });
});
reg("ritmo-inicial-parametrizado", 13, "13.1", "calculavel", (rng, ref) => {
  const formulas: { f: string; total: number; ternario: boolean }[] = [
    { f: "2/4", total: 2, ternario: false },
    { f: "3/4", total: 3, ternario: true },
    { f: "4/4", total: 4, ternario: false },
    { f: "6/8", total: 6, ternario: false },
    { f: "9/8", total: 9, ternario: true },
  ];
  const { f, total, ternario } = pick(rng, formulas);
  const limite = ternario ? (total * 2) / 3 : total / 2;
  const anacruse = pick(rng, [0.5, 1, 1.5, 2, 2.5, 3, 4].filter((v) => v < total));
  const correta = anacruse <= limite ? "anacrúsico" : "acéfalo";
  const unidade = f.endsWith("/8") ? "colcheias" : "tempos";
  return mc(rng, ref, "ritmo-inicial-parametrizado", "dificil",
    `Um hino em ${f} começa com ${fmt(anacruse)} ${unidade} de notas antes do primeiro compasso completo, sem pausa escrita no início. O ritmo inicial é:`,
    correta,
    ["tético", "anacrúsico", "acéfalo", "sincopado"].filter((d) => d !== correta),
    correta === "anacrúsico"
      ? `${fmt(anacruse)} está dentro do limite da anacruse (${ternario ? "dois terços" : "metade"} de ${total} = ${fmt(limite)}): anacrúsico.`
      : `${fmt(anacruse)} passa do limite da anacruse (${ternario ? "dois terços" : "metade"} de ${total} = ${fmt(limite)}), soando a partir do contratempo: acéfalo.`);
});

// ================= BLOCO DE ANÁLISE DE HINO =================
// Dados conferidos da base dos 486 (hinos-data.ts). Dado incerto não gera
// pergunta: ritmo inicial vazio e hinos com divergência pendente ficam fora.
type Hino = {
  numero: string; formula: string; tonalidade: string; expressao: string;
  bpmMin: number; bpmMax: number; ritmo: string; terminacao: string;
  virgulasMaiores: number[]; virgulasMenores: number; fermatas: number; compassos: number;
};
const HINO_LIST: Hino[] = HINOS.filter((r: HinoRow) => r[12] === 1).map((r) => ({
  numero: r[0], formula: r[1], tonalidade: r[2], expressao: r[3],
  bpmMin: r[4], bpmMax: r[5], ritmo: r[6], terminacao: r[7],
  virgulasMaiores: r[8], virgulasMenores: r[9], fermatas: r[10], compassos: r[11],
}));

function valoresDe(rng: Rng, campo: (h: Hino) => string, correta: string, n = 6): string[] {
  const pool = [...new Set(HINO_LIST.map(campo))].filter((v) => v && v !== correta);
  return sample(rng, pool, n);
}

type HinoTipo = {
  id: string;
  fases: number[]; // fases em que o tipo é o assunto; vazio = geral
  itemPreferido: string;
  gerar: (rng: Rng, ref: Ref, h: Hino) => GenQuestion | null;
};
const HINO_TIPOS: HinoTipo[] = [
  {
    id: "hino-formula", fases: [2, 4, 5, 7, 11], itemPreferido: "2.4",
    gerar: (rng, ref, h) => mc(rng, ref, "hino-formula", "media",
      `Consulte o hino nº ${h.numero} no hinário. Qual é a fórmula de compasso dele?`,
      h.formula, valoresDe(rng, (x) => x.formula, h.formula),
      `O hino nº ${h.numero} está em ${h.formula}.`, null, "hino"),
  },
  {
    id: "hino-tonalidade", fases: [6, 7, 8], itemPreferido: "8.1",
    gerar: (rng, ref, h) => mc(rng, ref, "hino-tonalidade", "media",
      `Pela armadura de clave, o hino nº ${h.numero} está em qual tonalidade?`,
      h.tonalidade, valoresDe(rng, (x) => x.tonalidade, h.tonalidade),
      `A armadura do hino nº ${h.numero} indica ${h.tonalidade}.`, null, "hino"),
  },
  {
    id: "hino-expressao", fases: [10, 16], itemPreferido: "16.3",
    gerar: (rng, ref, h) => mc(rng, ref, "hino-expressao", "media",
      `Qual é a indicação interpretativa (expressão) do hino nº ${h.numero}?`,
      h.expressao, EXPRESSOES.map((e) => e.nome.replace(/^Com /, "")).filter((n) => n !== h.expressao),
      `O hino nº ${h.numero} traz a expressão “${h.expressao}”.`, null, "hino"),
  },
  {
    id: "hino-ritmo-inicial", fases: [12, 13], itemPreferido: "13.1",
    gerar: (rng, ref, h) => {
      if (!h.ritmo) return null;
      const nome = h.ritmo === "tetico" ? "tético" : h.ritmo === "anacrusico" ? "anacrúsico" : "acéfalo";
      return mc(rng, ref, "hino-ritmo-inicial", "dificil",
        `Observando o começo do hino nº ${h.numero} (${h.formula}), o ritmo inicial dele é:`,
        nome,
        ["tético", "anacrúsico", "acéfalo", "sincopado"].filter((d) => d !== nome),
        nome === "tético"
          ? `O hino nº ${h.numero} começa com som no primeiro tempo: ritmo tético.`
          : nome === "anacrúsico"
            ? `O hino nº ${h.numero} tem notas de anacruse antes do primeiro compasso completo: ritmo anacrúsico.`
            : `O hino nº ${h.numero} começa em contratempo, com o tempo forte ocupado por pausa: ritmo acéfalo.`,
        null, "hino");
    },
  },
  {
    id: "hino-terminacao", fases: [13, 16], itemPreferido: "16.1",
    gerar: (rng, ref, h) => mc(rng, ref, "hino-terminacao", "dificil",
      `A última nota do soprano do hino nº ${h.numero} é atacada ${h.terminacao === "masculina" ? "no primeiro tempo do compasso final" : "fora do primeiro tempo do compasso final"}. A terminação é:`,
      h.terminacao,
      [h.terminacao === "masculina" ? "feminina" : "masculina", "anacrúsico", "acéfalo"],
      `Terminação masculina só quando a nota final é atacada no tempo 1; no hino nº ${h.numero} ela é ${h.terminacao}.`,
      null, "hino"),
  },
  {
    id: "hino-andamento", fases: [3, 15], itemPreferido: "15.1",
    gerar: (rng, ref, h) => {
      const media = Math.round((h.bpmMin + h.bpmMax) / 2);
      const modo = ri(rng, 0, 1);
      if (modo === 0)
        return mc(rng, ref, "hino-andamento", "media",
          `Qual é a faixa de velocidade marcada no início do hino nº ${h.numero}?`,
          `${h.bpmMin}–${h.bpmMax}`,
          valoresDe(rng, (x) => `${x.bpmMin}–${x.bpmMax}`, `${h.bpmMin}–${h.bpmMax}`),
          `O hino nº ${h.numero} traz a marcação ${h.bpmMin}–${h.bpmMax} na unidade de tempo do ${h.formula}.`,
          null, "hino");
      return mc(rng, ref, "hino-andamento", "media",
        `O hino nº ${h.numero} é marcado ${h.bpmMin}–${h.bpmMax}. Perto de qual velocidade se recomenda executá-lo?`,
        `perto de ${media}, a média da faixa`,
        [`em ${h.bpmMin}, o mínimo`, `em ${h.bpmMax}, o máximo`, `acima de ${h.bpmMax}`, `abaixo de ${h.bpmMin}`],
        `Média da faixa: (${h.bpmMin} + ${h.bpmMax}) ÷ 2 ≈ ${media}.`, null, "hino");
    },
  },
  {
    id: "hino-virgulas", fases: [5, 16], itemPreferido: "16.1",
    gerar: (rng, ref, h) => {
      if (h.virgulasMaiores.length === 0) return null;
      const lista = h.virgulasMaiores.join(", ");
      const modo = ri(rng, 0, 1);
      if (modo === 0)
        return mc(rng, ref, "hino-virgulas", "dificil",
          `No hino nº ${h.numero}, as vírgulas de respiração maiores (respiração normal) aparecem nos compassos:`,
          lista,
          valoresDe(rng, (x) => x.virgulasMaiores.join(", "), lista),
          `Vírgulas maiores do hino nº ${h.numero}: compassos ${lista}. As menores pedem respiração curta.`,
          null, "hino");
      return mc(rng, ref, "hino-virgulas", "media",
        `Quantas vírgulas de respiração maiores tem o hino nº ${h.numero}?`,
        String(h.virgulasMaiores.length),
        [String(h.virgulasMaiores.length + 1), String(Math.max(0, h.virgulasMaiores.length - 1)), String(h.virgulasMaiores.length + 2), String(h.virgulasMenores)],
        `São ${h.virgulasMaiores.length} vírgulas maiores (compassos ${lista}) e ${h.virgulasMenores} menores.`,
        null, "hino");
    },
  },
  {
    id: "hino-compasso-classe", fases: [11], itemPreferido: "11.3",
    gerar: (rng, ref, h) => {
      const num = Number(h.formula.split("/")[0]);
      const composto = [6, 9, 12].includes(num);
      return mc(rng, ref, "hino-compasso-classe", "media",
        `O hino nº ${h.numero} está em ${h.formula}. Esse compasso é:`,
        composto ? "composto, subdivisão ternária" : "simples, subdivisão binária",
        [
          composto ? "simples, subdivisão binária" : "composto, subdivisão ternária",
          "alternado, muda de fórmula no meio",
          "sem subdivisão definida",
        ],
        composto
          ? `${h.formula}: número superior ${num}, pulsos agrupados de 3 em 3 — compasso composto.`
          : `${h.formula}: número superior ${num}, unidade de tempo dividida em 2 — compasso simples.`,
        null, "hino");
    },
  },
  {
    id: "hino-armadura", fases: [6, 7, 8], itemPreferido: "7.1",
    gerar: (rng, ref, h) => {
      const esc = ESCALAS_MAIORES.find((e) => `${e.tonica} maior` === h.tonalidade);
      if (!esc) return null;
      return mc(rng, ref, "hino-armadura", "dificil",
        `O hino nº ${h.numero} está em ${h.tonalidade}. Quantos acidentes tem a armadura dele?`,
        `${esc.acidentes.length} (${esc.acidentes.length ? esc.acidentes.join(", ") : "nenhum"})`,
        ESCALAS_MAIORES.filter((e) => e.tonica !== esc.tonica).map(
          (e) => `${e.acidentes.length} (${e.acidentes.length ? e.acidentes.join(", ") : "nenhum"})`),
        `${h.tonalidade}: armadura com ${esc.acidentes.length ? esc.acidentes.join(", ") : "nenhum acidente"}.`,
        null, "hino");
    },
  },
];

// ================= NÍVEIS DE ELABORAÇÃO =================
// Pedido do instrutor: nível 1 = o que está no MSA (pergunta direta);
// nível 2 = coloca exemplo (exemplo do item antes da pergunta, para aplicar);
// nível 3 = elaboração com exemplo (erro de candidato, duas etapas,
// justificativa). O molde gera a questão-base (nível 1) e esta camada elabora
// por cima sem mudar alternativas nem gabarito.
// Sem "misto": o instrutor marca um ou mais níveis (1, 2 e/ou 3) e as
// questões geradas se distribuem pelos níveis marcados, em ordem crescente.
export type NivelGeracao = 1 | 2 | 3;
export const NIVEL_LABEL: Record<string, string> = {
  "1": "Nível 1 · só MSA, direto",
  "2": "Nível 2 · MSA + banco, com exemplo",
  "3": "Nível 3 · MSA + banco, elaboração",
};

const EXEMPLOS_POR_ITEM: Record<string, string> = {
  "1.1": "o som do violino e o silêncio entre duas notas de um hino",
  "1.2": "a melodia do soprano soando junto com as outras vozes, no ritmo do compasso",
  "1.3": "dois instrumentos tocando a mesma nota, um fraco e outro forte, com timbres diferentes",
  "1.4": "a sequência Dó-Ré-Mi-Fá-Sol-Lá-Si subindo e voltando",
  "1.5": "as cinco linhas e os quatro espaços onde as notas do hino são escritas",
  "1.6": "a clave de Sol no início da pauta do soprano e a clave de Fá na do baixo",
  "2.1": "uma semibreve valendo o dobro de uma mínima e o quádruplo de uma semínima",
  "2.2": "um hino dividido em compassos pelas barras verticais da pauta",
  "2.3": "a barra simples separando compassos e a barra final encerrando o hino",
  "2.4": "um compasso 4/4 preenchido com quatro semínimas",
  "2.5": "a pulsação regular marcada pelo metrônomo enquanto se lê o ritmo",
  "2.6": "ler o exercício pronunciando “tá” em cada som e silêncio nas pausas",
  "3.1": "as onze linhas que juntam as claves de Sol, Dó e Fá num só sistema",
  "3.2": "ler primeiro só o ritmo, depois os movimentos e por fim cantar as notas",
  "3.3": "a mão desenhando o movimento de condução enquanto o grupo solfeja",
  "3.4": "o movimento em 4: baixo, esquerda, direita e cima",
  "3.5": "o metrônomo a 60 bpm marcando um tempo por segundo",
  "4.1": "duas notas ligadas somando as durações como um som só",
  "4.2": "uma mínima pontuada valendo três tempos",
  "4.3": "a distância de Dó a Sol contando cinco notas",
  "4.4": "um compasso 3/4 com três semínimas, como numa valsa",
  "4.5": "o movimento de solfejo em 3: baixo, direita e cima",
  "4.6": "um compasso 2/4 com duas semínimas, como numa marcha",
  "4.7": "o movimento de solfejo em 2: baixo e cima",
  "5.1": "três colcheias de tercina ocupando o tempo de duas",
  "5.2": "a fermata sobre a nota final, segurando o som além do valor escrito",
  "5.3": "um compasso 6/8 com dois pulsos de três colcheias",
  "5.4": "o movimento de solfejo em 6 com os dois grupos de três",
  "5.5": "o movimento alternativo em 6, mais simples, para compassos rápidos",
  "6.1": "de Dó a Ré há um tom; de Mi a Fá, só meio tom",
  "6.2": "Fá♯ subindo meio tom e Si♭ descendo meio tom",
  "6.3": "a escala de Dó maior subindo nota a nota até a oitava",
  "6.4": "a escala diatônica com tons e semitons nos lugares certos",
  "6.5": "a escala maior com a fórmula tom-tom-semitom-tom-tom-tom-semitom",
  "6.6": "Sol maior com um sustenido e Ré maior com dois",
  "6.7": "Fá maior com um bemol e Si♭ maior com dois",
  "7.1": "os sustenidos ou bemóis escritos logo depois da clave",
  "7.2": "um compasso 9/8 com três pulsos de três colcheias",
  "7.3": "o movimento de solfejo em 9 seguindo os três pulsos",
  "7.4": "o movimento alternativo em 9 para andamento mais rápido",
  "7.5": "um compasso 12/8 com quatro pulsos de três colcheias",
  "7.6": "o movimento de solfejo em 12 seguindo os quatro pulsos",
  "7.7": "o movimento alternativo em 12 marcando só os pulsos principais",
  "8.1": "um hino em Sol maior, com Fá♯ na armadura do começo ao fim",
  "8.2": "um sustenido escrito só naquele compasso, valendo até a barra seguinte",
  "9.1": "as barras de repetição mandando voltar e tocar o trecho de novo",
  "10.1": "o trecho em piano e depois em forte, com crescendo no meio",
  "11.1": "o primeiro tempo do compasso, mais forte que os demais",
  "11.2": "um compasso 2/4, cuja unidade se divide em duas partes iguais",
  "11.3": "um compasso 6/8, cuja unidade se divide em três partes",
  "11.4": "um hino que alterna compassos de fórmulas diferentes",
  "12.1": "a nota que começa no tempo fraco e se prolonga sobre o tempo forte",
  "12.2": "o som que entra no contratempo, com pausa no tempo forte",
  "13.1": "um hino começando no tempo forte, outro com anacruse e outro em contratempo",
  "14.1": "a colcheia pontuada seguida de semicolcheia dentro do mesmo tempo",
  "15.1": "a faixa de velocidade marcada no início do hino, em bpm",
  "15.2": "o poco rallentando pedindo para retardar um pouco o andamento",
  "15.3": "acelerar sem indicação, mudando o andamento por conta própria",
  "16.1": "a frase musical completa e suas semifrases separadas pelas vírgulas",
  "16.2": "executar o hino com a expressão e as dinâmicas que ele pede",
  "16.3": "a palavra de expressão escrita no canto do hino, como “Com alegria”",
};

function exemploDoItem(q: GenQuestion): string {
  return EXEMPLOS_POR_ITEM[q.item] ?? `o assunto do item ${q.item} (${q.titulo_topico}) aplicado num hino`;
}

const DIFICULDADE_NIVEL: Record<number, GenQuestion["dificuldade"]> = {
  2: "media",
  3: "dificil",
};

export function aplicarNivel(q: GenQuestion, nivel: 1 | 2 | 3, rng: Rng): GenQuestion {
  if (nivel === 1) return { ...q, nivel: 1, assinatura: `${q.assinatura}||nivel1` };
  const exemplo = exemploDoItem(q);
  let enunciado: string;
  let explicacao: string;
  if (nivel === 2) {
    const moldura = ri(rng, 0, 2);
    enunciado =
      moldura === 0
        ? `Exemplo: ${exemplo}. Com esse exemplo em mente, responda: ${q.enunciado}`
        : moldura === 1
          ? `Observe o exemplo — ${exemplo}. Aplicando o que o exemplo mostra: ${q.enunciado}`
          : `Numa aula, o instrutor mostrou este exemplo: ${exemplo}. A pergunta dele foi: ${q.enunciado}`;
    explicacao = `Exemplo do item ${q.item}: ${exemplo}. ${q.explicacao_curta}`;
  } else {
    const moldura = ri(rng, 0, 2);
    const errada = q.alternativas.find((_, i) => "ABCD"[i] !== q.resposta) ?? "";
    enunciado =
      moldura === 0 && errada
        ? `Um candidato respondeu “${errada}” a esta pergunta — ${q.enunciado} A resposta dele está errada. Qual é a alternativa correta? (Exemplo para pensar: ${exemplo}.)`
        : moldura === 1
          ? `Em duas etapas: 1) identifique a regra do item ${q.item} (${q.titulo_topico}) — exemplo: ${exemplo}; 2) aplique a regra para responder: ${q.enunciado}`
          : `Elabore com atenção: dois candidatos discordaram sobre o item ${q.item} (${q.titulo_topico}), usando como exemplo ${exemplo}. Para decidir quem está certo, responda: ${q.enunciado} Justifique no verso por que as outras alternativas não servem.`;
    explicacao = `Item ${q.item} (exemplo: ${exemplo}). ${q.explicacao_curta}`;
  }
  return {
    ...q,
    nivel,
    dificuldade: nivel === 3 ? "dificil" : q.dificuldade === "facil" ? (DIFICULDADE_NIVEL[2] as GenQuestion["dificuldade"]) : q.dificuldade,
    enunciado,
    explicacao_curta: explicacao,
    assinatura: `${q.assinatura}||nivel${nivel}`,
  };
}

// ================= BLUEPRINT 15 POR FASE =================
export type BlueprintResult = {
  questoes: GenQuestion[];
  hinoNumero: string | null;
  avisos: string[];
};

function refDoItem(topics: TopicRef[], fase: number, item: string): Ref | null {
  const t = topics.find((x) => x.fase === fase && x.item === item)
    ?? topics.find((x) => x.item === item)
    ?? topics.find((x) => x.fase === fase);
  return t ? { periodo: t.periodo, fase: t.fase, item: t.item, titulo: t.titulo, pagina: t.pagina } : null;
}

export function gerarAvaliacaoFase(opts: {
  fase: number;
  topics: TopicRef[];
  seed: number;
  total?: number; // padrão 15
  blocoHino?: number; // padrão 3
  niveis?: NivelGeracao[]; // níveis marcados (padrão 1, 2 e 3); distribui em ordem
  evitar?: Set<string>; // assinaturas da geração anterior
}): BlueprintResult {
  const total = opts.total ?? 15;
  const blocoHino = Math.min(opts.blocoHino ?? 3, total);
  const rng = makeRng(opts.seed);
  const evitarBruto = opts.evitar ?? new Set<string>();
  // Assinaturas guardadas carregam o nível (||nivelN); a comparação é pela base.
  const evitar = new Set([...evitarBruto].map((a) => a.replace(/\|\|nivel[123]$/, "")));
  const usadas = new Set<string>();
  const questoes: GenQuestion[] = [];
  const avisos: string[] = [];

  const tentar = (gerar: () => GenQuestion | null): GenQuestion | null => {
    for (let i = 0; i < 60; i++) {
      const q = gerar();
      if (!q) continue;
      if (usadas.has(q.assinatura) || evitar.has(q.assinatura)) continue;
      usadas.add(q.assinatura);
      return q;
    }
    return null;
  };

  // 12 questões da fase, distribuídas pelos itens (rodízio entre itens)
  const moldesFase = MOLDES.filter((m) => m.fase === opts.fase);
  const itens = [...new Set(moldesFase.map((m) => m.item))];
  const alvoFase = total - blocoHino;
  const ordemItens = shuffle(rng, itens);
  const moldesUsados = new Set<string>();
  const moldesEsgotados = new Set<string>();
  let rodada = 0;
  while (questoes.length < alvoFase && moldesFase.length > 0 && rodada < 60) {
    rodada += 1;
    for (const item of ordemItens) {
      if (questoes.length >= alvoFase) break;
      const doItem = moldesFase.filter((m) => m.item === item && !moldesEsgotados.has(m.id));
      if (!doItem.length) continue;
      const novos = doItem.filter((m) => !moldesUsados.has(m.id));
      const molde = pick(rng, novos.length ? novos : doItem);
      const ref = refDoItem(opts.topics, opts.fase, item);
      if (!ref) continue;
      const q = tentar(() => molde.gerar(rng, ref));
      if (q) {
        questoes.push(q);
        moldesUsados.add(molde.id);
      } else {
        moldesEsgotados.add(molde.id);
      }
    }
  }
  // garante ao menos 2 visuais quando a fase tem molde visual
  const visuais = moldesFase.filter((m) => m.tipo === "visual");
  let nVisuais = questoes.filter((q) => q.visual).length;
  for (let volta = 0; volta < 3 && nVisuais < 2 && visuais.length > 0; volta++)
  for (let i = questoes.length - 1; i >= 0 && nVisuais < 2; i--) {
    if (questoes[i]?.visual) continue;
    const molde = pick(rng, visuais);
    const ref = refDoItem(opts.topics, opts.fase, molde.item);
    if (!ref) break;
    const q = tentar(() => molde.gerar(rng, ref));
    if (q) {
      questoes[i] = q;
      nVisuais += 1;
    }
  }

  // bloco de análise de hino: um hino sorteado, perguntas do assunto da fase
  let hinoNumero: string | null = null;
  if (blocoHino > 0) {
    const tiposDaFase = HINO_TIPOS.filter((t) => t.fases.includes(opts.fase));
    const tipos = [...shuffle(rng, tiposDaFase), ...shuffle(rng, HINO_TIPOS.filter((t) => !t.fases.includes(opts.fase)))];
    const alvoTotal = Math.min(total, questoes.length + blocoHino);
    for (let tentativa = 0; tentativa < 30 && questoes.length < alvoTotal; tentativa++) {
      const hino = pick(rng, HINO_LIST);
      const geradas: GenQuestion[] = [];
      const assinaturasAntes = new Set(usadas);
      for (const tipo of tipos) {
        if (geradas.length >= blocoHino) break;
        const ref = refDoItem(opts.topics, opts.fase, tipo.itemPreferido)
          ?? refDoItem(opts.topics, opts.fase, itens[0] ?? "");
        if (!ref) continue;
        const q = tentar(() => tipo.gerar(rng, ref, hino));
        if (q) geradas.push(q);
      }
      if (geradas.length >= blocoHino || tentativa === 29) {
        questoes.push(...geradas.slice(0, alvoTotal - questoes.length));
        hinoNumero = hino.numero;
      } else {
        // desfaz assinaturas deste hino e tenta outro
        for (const s of [...usadas]) if (!assinaturasAntes.has(s)) usadas.delete(s);
      }
    }
  }
  if (questoes.length < total) {
    avisos.push(`Só consegui gerar ${questoes.length} de ${total} questões para a fase ${opts.fase} sem repetir a geração anterior.`);
  }
  const niveis: NivelGeracao[] = [...new Set(opts.niveis ?? ([1, 2, 3] as NivelGeracao[]))].sort(
    (a, b) => a - b,
  );
  const niveisValidos: NivelGeracao[] = niveis.length ? niveis : [1];
  const elaboradas = questoes.map((q, i) => {
    const idx = Math.min(
      niveisValidos.length - 1,
      Math.floor((i * niveisValidos.length) / Math.max(1, questoes.length)),
    );
    return aplicarNivel(q, niveisValidos[idx] ?? 1, rng);
  });
  return { questoes: elaboradas, hinoNumero, avisos };
}

// Troca uma questão gerada por outra do mesmo molde (novo sorteio)
export function regenerarQuestao(q: GenQuestion, topics: TopicRef[], seed: number, evitar: Set<string>): GenQuestion | null {
  const rng = makeRng(seed);
  const molde = MOLDES.find((m) => m.id === q.molde);
  const ref = refDoItem(topics, q.fase, q.item);
  if (!ref) return null;
  const nivel = (q.nivel === 2 || q.nivel === 3 ? q.nivel : 1) as 1 | 2 | 3;
  if (molde) {
    for (let i = 0; i < 60; i++) {
      const base = molde.gerar(rng, ref);
      if (!base) continue;
      const nova = aplicarNivel(base, nivel, rng);
      if (!evitar.has(nova.assinatura)) return nova;
    }
    return null;
  }
  const tipo = HINO_TIPOS.find((t) => t.id === q.molde);
  if (tipo) {
    for (let i = 0; i < 60; i++) {
      const base = tipo.gerar(rng, ref, pick(rng, HINO_LIST));
      if (!base) continue;
      const nova = aplicarNivel(base, nivel, rng);
      if (!evitar.has(nova.assinatura)) return nova;
    }
  }
  return null;
}

// Cobertura de moldes por fase/item (para declarar o que ainda não tem molde)
export function cobertura(topics: TopicRef[]): { fase: number; itens: { item: string; titulo: string; moldes: number }[] }[] {
  const fases = [...new Set(topics.map((t) => t.fase))].sort((a, b) => a - b);
  return fases.map((fase) => ({
    fase,
    itens: topics
      .filter((t) => t.fase === fase)
      .map((t) => ({
        item: t.item,
        titulo: t.titulo,
        moldes: MOLDES.filter((m) => m.fase === fase && m.item === t.item).length,
      })),
  }));
}
export const TOTAL_MOLDES = MOLDES.length;
export const TOTAL_HINOS_BLOCO = HINO_LIST.length;

