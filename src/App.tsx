import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type State } from "./api";
import {
  gerarAvaliacaoFase,
  regenerarQuestao,
  cobertura,
  TOTAL_MOLDES,
  TOTAL_HINOS_BLOCO,
  type GenQuestion,
  type NivelGeracao,
  type VisualSpec,
} from "./generator";
import { CADERNO_IMAGENS } from "./caderno-imagens";
import { InlineBarra, InlineFormula, MusicSymbol } from "./symbol";
import { ehAlternativaFigura, normalizarQuestaoLayout } from "./questao-layout";
import { buildExamPdf, buildGabaritoPdf, type ExamMeta } from "./pdf";

const FIELDS = {
  saveExam: { nome: { name: "nome", maxLength: 160 }, turma: { name: "turma", maxLength: 120 } },
  saveQuestion: {
    fase: { name: "fase", type: "number", min: 0, max: 16 },
    item: { name: "item", maxLength: 12 },
    pagina_ref: { name: "pagina_ref", type: "number", min: 0, max: 999 },
    titulo_topico: { name: "titulo_topico", maxLength: 160 },
    enunciado: { name: "enunciado", maxLength: 2000 },
    resposta: { name: "resposta", maxLength: 2000 },
    explicacao_curta: { name: "explicacao_curta", maxLength: 1000 },
  },
} as const;

function SafeAreaTopScrim(_props: { backgroundColor?: string }) {
  return null;
}
type Question = State["questions"][number];
// Questão da prova montada: do banco ou gerada (visual/origem/molde extras)
type ProvaQuestion = Question & {
  visual?: VisualSpec | null;
  origem?: string;
  molde?: string;
  assinatura?: string;
};
type Topic = State["topics"][number];
type Exam = State["exams"][number];

const TIPO_LABEL: Record<string, string> = {
  multipla_escolha: "Múltipla escolha",
  verdadeiro_falso: "Verdadeiro/falso",
  completar: "Completar",
  dissertativa: "Dissertativa curta",
  pratica_pauta: "Prática na pauta",
  pratica_oral: "Prática oral",
  pesquisa: "Pesquisa",
};
const LETRAS = "ABCDE";
const DIF_LABEL: Record<string, string> = { facil: "Fácil", media: "Média", dificil: "Difícil" };
const PERIODO_FASES: Record<number, number[]> = {
  1: [1, 2, 3],
  2: [4, 5],
  3: [6, 7, 8, 9],
  4: [10, 11, 12, 13, 14, 15, 16],
};
const TIPOS = Object.keys(TIPO_LABEL);
const DIFS = Object.keys(DIF_LABEL);

function periodoDaFaseNum(fase: number): number | null {
  for (const [per, fases] of Object.entries(PERIODO_FASES)) {
    if (fases.includes(fase)) return Number(per);
  }
  return null;
}

// "1", "1 e 2", "1, 2 e 3"
function listaPT(nums: number[]): string {
  if (nums.length <= 1) return nums.join("");
  return `${nums.slice(0, -1).join(", ")} e ${nums[nums.length - 1]}`;
}

function nomeAvaliacaoFases(fasesOrd: number[]): string {
  if (fasesOrd.length === 1) return `Avaliação da Fase ${fasesOrd[0]} - MSA`;
  const contiguas = fasesOrd.every((f, i) => i === 0 || f === (fasesOrd[i - 1] ?? 0) + 1);
  if (contiguas && fasesOrd.length > 2)
    return `Avaliação das Fases ${fasesOrd[0]} a ${fasesOrd[fasesOrd.length - 1]} - MSA`;
  return `Avaliação das Fases ${listaPT(fasesOrd)} - MSA`;
}

function niveisLabel(niveisOrd: number[]): string {
  return niveisOrd.length === 1 ? `nível ${niveisOrd[0]}` : `níveis ${listaPT(niveisOrd)}`;
}

function toggle<T>(set: Set<T>, value: T): Set<T> {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = a[i] as T;
    a[i] = a[j] as T;
    a[j] = tmp;
  }
  return a;
}

function fmtDataBR(data: string | null): string {
  if (!data) return "sem data";
  const [y = "", m = "", d = ""] = data.split("-");
  return `${d}/${m}/${y}`;
}

const chipClass = (active: boolean) =>
  `rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
    active
      ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
      : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
  }`;
const inputClass =
  "w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base text-[var(--text)]";
const labelClass = "block text-sm font-semibold text-[var(--text)] mb-1";
const btnPrimary =
  "rounded-lg bg-[var(--accent)] px-4 py-2.5 font-semibold text-[var(--on-accent)] disabled:opacity-50";
const btnGhost =
  "rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-medium text-[var(--text)] disabled:opacity-50";

function ConferirBadge() {
  return (
    <span className="inline-block rounded bg-[var(--warn-bg)] px-1.5 py-0.5 text-xs font-bold text-[var(--warn)]">
      ⚠ conferir gabarito
    </span>
  );
}

function RefLine({ q }: { q: Question }) {
  if (q.modulo === "instrutor") {
    return (
      <p className="text-xs text-[var(--dim)]">
        Questão complementar preservada · item {q.item} · {q.titulo_topico} · {TIPO_LABEL[q.tipo]} ·{" "}
        {DIF_LABEL[q.dificuldade]}
        {q.fonte ? ` · ${q.fonte}` : ""}
      </p>
    );
  }
  if (q.modulo === "caderno") {
    return (
      <p className="text-xs text-[var(--dim)]">
        Caderno de Exercícios · {q.periodo}º período{q.tema ? ` · ${q.tema}` : ""}
        {q.fase ? ` · Fase ${q.fase} · item ${q.item}` : ""} · {q.titulo_topico} · {TIPO_LABEL[q.tipo]}
      </p>
    );
  }
  return (
    <p className="text-xs text-[var(--dim)]">
      {q.periodo}º período · Fase {q.fase} · item {q.item} · {q.titulo_topico}
      {q.pagina_ref ? ` · pág. ${q.pagina_ref}` : ""} · {TIPO_LABEL[q.tipo]} · {DIF_LABEL[q.dificuldade]}
    </p>
  );
}

type ImagemQuestao = Question["imagens"][number];

// Texto do enunciado/alternativa com os marcadores musicais inline:
// [[formula:3/4]] vira a fórmula empilhada em dígitos Bravura e
// [[barra:simples]] o desenho da barra, no ponto da frase.
function EnunciadoTexto({ texto, className }: { texto: string; className?: string }) {
  const partes = texto.split(/(\[\[(?:formula:\d+\/\d+|barra:(?:simples|dupla|final))\]\])/g);
  return (
    <p className={className}>
      {partes.map((parte, i) => {
        const formula = parte.match(/^\[\[formula:(\d+)\/(\d+)\]\]$/);
        if (formula) {
          return <InlineFormula key={i} numerador={Number(formula[1])} denominador={Number(formula[2])} />;
        }
        const barra = parte.match(/^\[\[barra:(simples|dupla|final)\]\]$/);
        if (barra) return <InlineBarra key={i} tipo={barra[1] as string} />;
        return <span key={i}>{parte}</span>;
      })}
    </p>
  );
}

// Imagens do caderno (recortes de partitura/figuras) que viajam com o exercício.
// Tamanho proporcional ao recorte: figura estreita não é esticada.
function ImagensEnunciado({ imagens, numero }: { imagens?: ImagemQuestao[]; numero?: number }) {
  const doEnunciado = (imagens ?? []).filter((im) => im.alt === null);
  if (doEnunciado.length === 0) return null;
  return (
    <div className="mt-2 space-y-2">
      {doEnunciado.map((im, i) => {
        const url = CADERNO_IMAGENS[im.arquivo];
        if (!url) return null;
        return (
          <img
            key={`${im.arquivo}-${i}`}
            src={url}
            alt={`Figura do exercício${numero ? ` ${numero}` : ""} (recorte do Caderno de Exercícios)`}
            loading="lazy"
            className="max-h-80 w-auto max-w-full rounded-md border border-[var(--border)] bg-white object-contain"
          />
        );
      })}
    </div>
  );
}

// Figura da alternativa ao lado do marcador, altura fixa proporcional
// (fórmula 4/2 e trecho de pauta saem legíveis, sem virar cartaz).
function ImagensAlternativa({ imagens, alt }: { imagens?: ImagemQuestao[]; alt: number }) {
  const daAlt = (imagens ?? []).filter((im) => im.alt === alt);
  if (daAlt.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {daAlt.map((im, i) => {
        const url = CADERNO_IMAGENS[im.arquivo];
        if (!url) return null;
        return (
          <img
            key={`${im.arquivo}-${i}`}
            src={url}
            alt={`Figura da alternativa ${"abcde"[alt]}`}
            loading="lazy"
            className="h-16 w-auto max-w-full rounded-md border border-[var(--border)] bg-white object-contain"
          />
        );
      })}
    </span>
  );
}

function AlternativasLista({ q }: { q: Question }) {
  if (q.tipo !== "multipla_escolha" || !q.alternativas) return null;
  return (
    <ul className="mt-1.5 space-y-1.5 text-sm">
      {q.alternativas.map((alt, j) => {
        const temFigura = (q.imagens ?? []).some((im) => im.alt === j);
        const correta = !!q.resposta && q.resposta === LETRAS[j];
        return (
          <li key={j} className={`flex items-center gap-2 ${correta ? "font-semibold text-[var(--ok)]" : ""}`}>
            <span className="shrink-0 font-medium">{"abcde"[j]})</span>
            {temFigura && ehAlternativaFigura(alt) ? null : (
              <EnunciadoTexto texto={alt} className="whitespace-pre-line" />
            )}
            <ImagensAlternativa imagens={q.imagens} alt={j} />
            {correta ? <span aria-label="alternativa correta">✓</span> : null}
          </li>
        );
      })}
    </ul>
  );
}

function RespostaLinha({ q }: { q: Question }) {
  if (q.tipo === "multipla_escolha") {
    return q.resposta ? null : (
      <p className="mt-1 text-sm font-medium text-[var(--warn)]">
        Gabarito a conferir — o caderno não marca a certa. Marque em Editar no banco.
      </p>
    );
  }
  return q.resposta ? (
    <p className="mt-1 text-sm text-[var(--ok)]">Resposta: {q.resposta}</p>
  ) : (
    <p className="mt-1 text-sm font-medium text-[var(--warn)]">
      Gabarito a conferir — critério de correção ainda não registrado. Registre em Editar no banco.
    </p>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const state = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });
  const [tab, setTab] = useState<"montar" | "banco" | "provas" | "calculadora">("montar");

  // Montador
  const [periodos, setPeriodos] = useState<Set<number>>(new Set([1]));
  const [fases, setFases] = useState<Set<number>>(new Set());
  const [itens, setItens] = useState<Set<string>>(new Set());
  const [tipos, setTipos] = useState<Set<string>>(new Set());
  const [difs, setDifs] = useState<Set<string>>(new Set());
  const [quantidade, setQuantidade] = useState(10);
  const [selecionadas, setSelecionadas] = useState<ProvaQuestion[]>([]);
  // Gerador por fases (quantidade definida pelo instrutor, padrão 15).
  // Fases, níveis e fonte são multi-seleção: avaliação final/semestral
  // marca várias fases; sem "misto", marca-se um ou mais níveis.
  // Nível 1 é só MSA; níveis 2 e 3 trazem o banco junto (fonte ajustável).
  const [modo, setModo] = useState<"fase" | "livre">("fase");
  const [fasesSel, setFasesSel] = useState<Set<number>>(new Set([1]));
  const [fontes, setFontes] = useState<Set<string>>(new Set(["msa", "banco"]));
  const [qtdBanco, setQtdBanco] = useState(7);
  const [qtdTotal, setQtdTotal] = useState(15);
  const [niveis, setNiveis] = useState<Set<number>>(new Set([1, 2, 3]));
  const [niveisLivre, setNiveisLivre] = useState<Set<number>>(new Set());
  const [ultimasAssinaturas, setUltimasAssinaturas] = useState<Set<string>>(new Set());
  const [ultimaSelecaoGerada, setUltimaSelecaoGerada] = useState<string | null>(null);
  const [hinoBloco, setHinoBloco] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [turma, setTurma] = useState("");
  const [data, setData] = useState("");
  const [examId, setExamId] = useState<number | null>(null);
  const [versao, setVersao] = useState<"A" | "B">("A");
  const [aviso, setAviso] = useState("");
  const [erro, setErro] = useState("");
  // Prévia do PDF gerado, apresentada em tela cheia dentro do app,
  // com Baixar e Compartilhar (pedido para manter os dois).
  const [pdfPreview, setPdfPreview] = useState<{
    url: string;
    titulo: string;
    blob: Blob;
    nomeArquivo: string;
  } | null>(null);
  // Fluxo do PDF sempre com Voltar visível: gerando, erro e prévia.
  // Sem isso, se a geração travava/falhava no aparelho, o instrutor
  // ficava sem retorno e precisava sair do app.
  const [pdfGerando, setPdfGerando] = useState<{ gabarito: boolean } | null>(null);
  const [pdfErro, setPdfErro] = useState<{ gabarito: boolean; mensagem: string } | null>(null);
  const pdfToken = useRef(0);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });

  const saveExam = useMutation({
    mutationFn: () =>
      api.saveExam({
        id: examId,
        nome: nome.trim(),
        turma: turma.trim(),
        periodo: periodoProva,
        data: data || null,
        config: JSON.stringify({
          modo,
          fasesAvaliacao: [...fasesSel],
          fontesAvaliacao: [...fontes],
          qtdBanco,
          qtdTotal,
          niveisAvaliacao: [...niveis],
          niveisLivre: [...niveisLivre],
          periodos: [...periodos],
          fases: [...fases],
          itens: [...itens],
          tipos: [...tipos],
          difs: [...difs],
          quantidade,
        }),
        questoes: JSON.stringify(selecionadas),
      }),
    onSuccess: (r) => {
      setExamId(r.id);
      setErro("");
      setAviso(`Prova "${nome.trim()}" salva. Reabra quando quiser na aba Provas salvas.`);
      invalidate();
    },
    onError: (e) => setErro(`Não consegui salvar: ${e instanceof Error ? e.message : String(e)}`),
  });

  const questions = useMemo(
    () => (state.data?.questions ?? []).map((q) => normalizarQuestaoLayout(q)),
    [state.data],
  );
  const topics = state.data?.topics ?? [];
  const exams = state.data?.exams ?? [];

  const pool = useMemo(
    () =>
      questions.filter(
        (q) =>
          q.modulo !== "instrutor" &&
          (periodos.size === 0 || periodos.has(q.periodo)) &&
          (fases.size === 0 || fases.has(q.fase)) &&
          (itens.size === 0 || itens.has(`${q.fase}:${q.item}`)) &&
          (tipos.size === 0 || tipos.has(q.tipo)) &&
          (difs.size === 0 || difs.has(q.dificuldade)) &&
          (niveisLivre.size === 0 || niveisLivre.has(q.nivel)),
      ),
    [questions, periodos, fases, itens, tipos, difs, niveisLivre],
  );

  const fasesOrd = [...fasesSel].sort((a, b) => a - b);
  const niveisOrd = [...niveis].sort((a, b) => a - b);
  const periodosDasFases = [...new Set(fasesOrd.map(periodoDaFaseNum).filter((p): p is number => p !== null))];
  const periodoProva: number | null =
    modo === "fase"
      ? periodosDasFases.length === 1
        ? (periodosDasFases[0] ?? null)
        : null
      : periodos.size === 1
      ? ([...periodos][0] ?? null)
      : selecionadas.length > 0 && selecionadas.every((q) => q.periodo === selecionadas[0]?.periodo)
        ? (selecionadas[0]?.periodo ?? null)
        : null;

  const conferirCount = selecionadas.filter((q) => q.conferir_gabarito).length;
  // Bloco de análise de hino acompanha o tamanho da prova: 3 nas provas
  // de 10+, 2 nas de 6 a 9, 1 nas de 3 a 5, nenhum nas de 1 ou 2.
  const blocoHino = qtdTotal >= 10 ? 3 : qtdTotal >= 6 ? 2 : qtdTotal >= 3 ? 1 : 0;
  const maxBancoMistura = Math.max(1, qtdTotal - blocoHino);
  // Banco das fases marcadas: questão nível 1 (MSA/caderno) sempre pode
  // entrar; reclassificada para 2/3 só entra se o nível estiver marcado.
  const bancoAvaliacao = questions.filter(
    (q) => q.modulo !== "instrutor" && fasesSel.has(q.fase) && (q.nivel === 1 || niveis.has(q.nivel)),
  );
  const podeGerar = fasesSel.size > 0 && niveis.size > 0 && fontes.size > 0;

  const fasesDisponiveis = useMemo(() => {
    const base = periodos.size === 0 ? [1, 2, 3, 4] : [...periodos];
    return base.flatMap((p) => PERIODO_FASES[p] ?? []).sort((a, b) => a - b);
  }, [periodos]);

  const topicosDoRecorte = topics.filter(
    (t) =>
      (periodos.size === 0 || periodos.has(t.periodo)) && (fases.size === 0 || fases.has(t.fase)),
  );

  function gerarAvaliacao(regenerar: boolean) {
    setErro("");
    if (!podeGerar) {
      setAviso("Marque pelo menos uma fase, um nível e uma fonte para gerar a avaliação.");
      return;
    }
    const querMsa = fontes.has("msa");
    const querBanco = fontes.has("banco");
    const selecaoKey = fasesOrd.join(",");
    const evitarBase = ultimaSelecaoGerada === selecaoKey ? ultimasAssinaturas : new Set<string>();

    // Quantas vêm do banco: só banco = tudo; MSA+banco = o campo
    // "Questões do banco"; só MSA = nenhuma.
    const doBanco = !querBanco
      ? 0
      : querMsa
        ? Math.min(qtdBanco, bancoAvaliacao.length, maxBancoMistura)
        : Math.min(qtdTotal, bancoAvaliacao.length);
    const totalGeradas = querMsa ? qtdTotal - doBanco : 0;

    // Banco sorteado em rodízio pelas fases marcadas, para a avaliação
    // final/semestral cobrir todas as fases, não só as com mais questões.
    const filasBanco = new Map<number, ProvaQuestion[]>(
      fasesOrd.map((f) => [f, shuffle(bancoAvaliacao.filter((q) => q.fase === f))]),
    );
    const doBancoQs: ProvaQuestion[] = [];
    while (doBancoQs.length < doBanco) {
      let avancou = false;
      for (const f of fasesOrd) {
        if (doBancoQs.length >= doBanco) break;
        const fila = filasBanco.get(f) ?? [];
        const proxima = fila.shift();
        if (proxima) {
          doBancoQs.push(proxima);
          avancou = true;
        }
      }
      if (!avancou) break;
    }

    // Geradas distribuídas o mais igual possível pelas fases marcadas;
    // o bloco de hino vai uma vez só, na fase mais avançada com geradas.
    const geradasPorFase = new Map<number, ProvaQuestion[]>();
    const avisosGerador: string[] = [];
    let hino: string | null = null;
    if (totalGeradas > 0) {
      const base = Math.floor(totalGeradas / fasesOrd.length);
      const resto = totalGeradas % fasesOrd.length;
      const cotas = fasesOrd.map((f, i) => ({ fase: f, cota: base + (i < resto ? 1 : 0) }));
      const faseHino = [...cotas].reverse().find((c) => c.cota > 0)?.fase ?? null;
      const evitar = new Set(evitarBase);
      for (const { fase, cota } of cotas) {
        if (cota === 0) continue;
        const r = gerarAvaliacaoFase({
          fase,
          topics,
          seed: Math.floor(Math.random() * 2_000_000_000) + 1,
          total: cota,
          blocoHino: fase === faseHino ? Math.min(blocoHino, cota) : 0,
          niveis: niveisOrd as NivelGeracao[],
          evitar,
        });
        const qs: ProvaQuestion[] = r.questoes.map((q: GenQuestion) => ({ ...q }));
        geradasPorFase.set(fase, qs);
        for (const q of qs) if (q.assinatura) evitar.add(q.assinatura);
        if (r.hinoNumero) hino = r.hinoNumero;
        avisosGerador.push(...r.avisos);
      }
    }
    const geradas = fasesOrd.flatMap((f) => geradasPorFase.get(f) ?? []);
    const geradasSemHino = geradas.filter((q) => q.origem !== "hino");
    const geradasHino = geradas.filter((q) => q.origem === "hino");

    // Uma fase só com MSA+banco: mistura embaralhada, como antes.
    // Várias fases: agrupado por fase (geradas + banco da fase), hino no fim.
    const resultado: ProvaQuestion[] =
      querMsa && querBanco && fasesOrd.length === 1
        ? [...shuffle([...geradasSemHino, ...doBancoQs]), ...geradasHino]
        : [
            ...fasesOrd.flatMap((f) => [
              ...(geradasPorFase.get(f) ?? []).filter((q) => q.origem !== "hino"),
              ...doBancoQs.filter((q) => q.fase === f),
            ]),
            ...geradasHino,
          ];

    const fasesTxt =
      fasesOrd.length === 1 ? `da fase ${fasesOrd[0]}` : `das fases ${listaPT(fasesOrd)}`;
    let avisoGeracao: string;
    if (!querMsa) {
      avisoGeracao =
        bancoAvaliacao.length < qtdTotal
          ? `O banco tem só ${bancoAvaliacao.length} ${bancoAvaliacao.length === 1 ? "questão" : "questões"} ${fasesTxt}, menos que as ${qtdTotal} pedidas. Marque também a fonte MSA para completar com geradas.`
          : `${resultado.length} questões sorteadas do banco ${fasesTxt} (${bancoAvaliacao.length} disponíveis).`;
    } else if (querBanco) {
      avisoGeracao = `Avaliação ${fasesTxt} (${niveisLabel(niveisOrd)}): ${geradas.length} geradas${hino ? ` (bloco de análise do hino nº ${hino})` : ""} + ${doBancoQs.length} do banco = ${resultado.length} questões.`;
      if (bancoAvaliacao.length < qtdBanco)
        avisoGeracao += ` O banco só tinha ${bancoAvaliacao.length} questões ${fasesTxt}, então entraram mais geradas.`;
    } else {
      avisoGeracao = `Avaliação ${fasesTxt} gerada (${niveisLabel(niveisOrd)}): ${resultado.length} questões${hino ? `, com bloco de análise do hino nº ${hino}` : ""}. Regenerar sorteia tudo de novo, sem repetir questão idêntica da geração anterior.`;
    }
    if (avisosGerador.length) avisoGeracao += " " + avisosGerador.join(" ");
    if (fasesOrd.length > qtdTotal)
      avisoGeracao += ` São ${fasesOrd.length} fases para ${qtdTotal} questões: nem toda fase entra; aumente a quantidade para cobrir todas.`;

    setSelecionadas(resultado);
    setHinoBloco(hino);
    setUltimasAssinaturas(new Set(resultado.map((q) => q.assinatura ?? q.id)));
    setUltimaSelecaoGerada(selecaoKey);
    if (!regenerar) {
      setExamId(null);
      setNome(nomeAvaliacaoFases(fasesOrd));
    } else if (!nome.trim()) {
      setNome(nomeAvaliacaoFases(fasesOrd));
    }
    setAviso(avisoGeracao);
  }

  function sortear() {
    setErro("");
    if (pool.length === 0) {
      setSelecionadas([]);
      setAviso("Nenhuma questão no banco bate com esse recorte. Amplie período/fase/item/tipo ou cadastre questões na aba Banco.");
      return;
    }
    const picked = shuffle(pool).slice(0, quantidade);
    setSelecionadas(picked);
    if (!nome.trim()) {
      const p = periodos.size === 1 ? [...periodos][0] : null;
      setNome(p ? `Avaliação do ${p}º período - MSA` : "Avaliação MSA");
    }
    setAviso(
      pool.length < quantidade
        ? `O recorte tem só ${pool.length} ${pool.length === 1 ? "questão" : "questões"} no banco, menos que as ${quantidade} pedidas. Montei com ${picked.length}; amplie o recorte ou cadastre mais questões.`
        : `${picked.length} questões sorteadas do recorte (${pool.length} disponíveis). Troque, remova ou adicione antes de gerar o PDF.`,
    );
  }

  function trocarQuestao(index: number) {
    const atual = selecionadas[index];
    if (atual && (atual.origem === "gerada" || atual.origem === "hino")) {
      const evitar = new Set(selecionadas.map((q) => q.assinatura ?? q.id));
      if (atual.modulo === "instrutor") {
        setAviso("Questão complementar preservada de prova salva: remova manualmente se não quiser mantê-la.");
        return;
      }
      const nova = regenerarQuestao(
        atual as GenQuestion,
        topics,
        Math.floor(Math.random() * 2_000_000_000) + 1,
        evitar,
      );
      if (!nova) {
        setAviso("Não consegui sortear outra questão desse molde sem repetir. Tente regenerar a avaliação inteira.");
        return;
      }
      setSelecionadas(selecionadas.map((q, i) => (i === index ? { ...nova } : q)));
      setAviso("");
      return;
    }
    const used = new Set(selecionadas.map((q) => q.id));
    const basePool = modo === "fase" ? bancoAvaliacao : pool;
    const candidates = basePool.filter((q) => !used.has(q.id));
    if (candidates.length === 0) {
      setAviso("Não há outra questão no recorte para trocar. Amplie os filtros ou cadastre mais questões no banco.");
      return;
    }
    const replacement = candidates[Math.floor(Math.random() * candidates.length)] as Question;
    setSelecionadas(selecionadas.map((q, i) => (i === index ? replacement : q)));
    setAviso("");
  }

  function mover(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= selecionadas.length) return;
    const next = [...selecionadas];
    const tmp = next[index] as Question;
    next[index] = next[target] as Question;
    next[target] = tmp;
    setSelecionadas(next);
  }

  function meta(): ExamMeta {
    return {
      nome: nome.trim() || "Avaliação MSA",
      turma: turma.trim(),
      periodo: periodoProva,
      data: data || null,
      versao,
    };
  }

  async function gerarPdf(gabarito: boolean) {
    const token = ++pdfToken.current;
    setPdfErro(null);
    setPdfGerando({ gabarito });
    try {
      const m = meta();
      // Pré-carrega os bytes JPEG das imagens do caderno para embutir no PDF,
      // com timeout: imagem que não vem não trava a geração (PDF sai sem ela).
      const imageBytes = new Map<string, Uint8Array>();
      const arquivos = [
        ...new Set(
          selecionadas.flatMap((q) =>
            (normalizarQuestaoLayout(q).imagens ?? []).map((im) => im.arquivo),
          ),
        ),
      ];
      await Promise.all(
        arquivos.map(async (arquivo) => {
          const url = CADERNO_IMAGENS[arquivo];
          if (!url) return;
          try {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 8000);
            try {
              const resp = await fetch(url, { signal: ctrl.signal });
              if (resp.ok) imageBytes.set(arquivo, new Uint8Array(await resp.arrayBuffer()));
            } finally {
              clearTimeout(timer);
            }
          } catch {
            /* imagem indisponível: PDF sai sem ela, questão continua legível */
          }
        }),
      );
      // Instrutor tocou Voltar enquanto gerava: descarta o resultado.
      if (pdfToken.current !== token) return;
      const blob = gabarito
        ? buildGabaritoPdf(selecionadas, m, imageBytes)
        : buildExamPdf(selecionadas, m, imageBytes);
      if (!blob || blob.size === 0) throw new Error("PDF vazio");
      if (pdfPreview) URL.revokeObjectURL(pdfPreview.url);
      setPdfPreview({
        url: URL.createObjectURL(blob),
        titulo: gabarito ? `Gabarito · versão ${m.versao}` : `Prova · versão ${m.versao}`,
        blob,
        nomeArquivo: `${gabarito ? "gabarito" : "prova"}-${m.nome.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-versao-${m.versao.toLowerCase()}.pdf`,
      });
      setAviso(
        gabarito
          ? `Gabarito da versão ${m.versao} gerado em PDF A4.`
          : `Prova versão ${m.versao} gerada em PDF A4, pronta para imprimir.`,
      );
    } catch {
      if (pdfToken.current !== token) return;
      setPdfErro({
        gabarito,
        mensagem:
          "Não consegui gerar o PDF agora. Toque em Voltar para retornar à prova (nada foi perdido) ou tente gerar de novo.",
      });
    } finally {
      if (pdfToken.current === token) setPdfGerando(null);
    }
  }

  // Voltar do fluxo de PDF (gerando, erro ou prévia): sempre retorna
  // à montagem da prova, sem fechar o app e sem perder as questões.
  function voltarPdf() {
    pdfToken.current++;
    setPdfGerando(null);
    setPdfErro(null);
    fecharPdf();
  }

  function baixarPdf() {
    if (!pdfPreview) return;
    const a = document.createElement("a");
    a.href = pdfPreview.url;
    a.download = pdfPreview.nomeArquivo;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function compartilharPdf() {
    if (!pdfPreview) return;
    const arquivo = new File([pdfPreview.blob], pdfPreview.nomeArquivo, { type: "application/pdf" });
    if (navigator.canShare?.({ files: [arquivo] })) {
      try {
        await navigator.share({ files: [arquivo], title: pdfPreview.titulo });
        return;
      } catch {
        /* compartilhamento cancelado ou recusado: cai para baixar */
      }
    }
    baixarPdf();
  }

  function fecharPdf() {
    if (pdfPreview) URL.revokeObjectURL(pdfPreview.url);
    setPdfPreview(null);
  }

  function abrirProva(exam: Exam) {
    let qs: ProvaQuestion[] = [];
    try {
      const parsed: unknown = JSON.parse(exam.questoes);
      if (Array.isArray(parsed)) qs = parsed as ProvaQuestion[];
    } catch {
      qs = [];
    }
    try {
      const cfg = JSON.parse(exam.config) as Record<string, unknown>;
      const numSet = (v: unknown) =>
        new Set(Array.isArray(v) ? v.filter((x): x is number => typeof x === "number") : []);
      const strSet = (v: unknown) =>
        new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
      setPeriodos(numSet(cfg.periodos));
      setFases(numSet(cfg.fases));
      setItens(strSet(cfg.itens));
      setTipos(strSet(cfg.tipos));
      setDifs(strSet(cfg.difs));
      if (typeof cfg.quantidade === "number") setQuantidade(cfg.quantidade);
      if (cfg.modo === "fase" || cfg.modo === "livre") setModo(cfg.modo);
      // Seleção atual (multi) e, para provas salvas antes, a antiga
      // (uma fase, uma fonte, um nível ou "misto" = 1, 2 e 3 marcados).
      const fasesAval = numSet(cfg.fasesAvaliacao);
      if (fasesAval.size > 0) setFasesSel(fasesAval);
      else if (typeof cfg.faseSel === "number") setFasesSel(new Set([cfg.faseSel]));
      const fontesAval = strSet(cfg.fontesAvaliacao);
      if (fontesAval.size > 0) setFontes(fontesAval);
      else if (cfg.fonte === "geradas") setFontes(new Set(["msa"]));
      else if (cfg.fonte === "banco") setFontes(new Set(["banco"]));
      else if (cfg.fonte === "mistura") setFontes(new Set(["msa", "banco"]));
      if (typeof cfg.qtdBanco === "number") setQtdBanco(cfg.qtdBanco);
      if (typeof cfg.qtdTotal === "number") setQtdTotal(Math.max(1, Math.min(60, cfg.qtdTotal)));
      const niveisAval = numSet(cfg.niveisAvaliacao);
      if (niveisAval.size > 0) setNiveis(niveisAval);
      else if (cfg.nivel === 1 || cfg.nivel === 2 || cfg.nivel === 3) setNiveis(new Set([cfg.nivel]));
      else if (cfg.nivel === "misto") setNiveis(new Set([1, 2, 3]));
      setNiveisLivre(numSet(cfg.niveisLivre));
    } catch {
      /* filtros antigos ilegíveis: mantém os atuais */
    }
    setSelecionadas(qs.map((q) => normalizarQuestaoLayout(q)));
    setNome(exam.nome);
    setTurma(exam.turma);
    setData(exam.data ?? "");
    setExamId(exam.id);
    setVersao("A");
    setErro("");
    setAviso(`Prova "${exam.nome}" reaberta com ${qs.length} questões.`);
    setTab("montar");
  }

  function novaProva() {
    setSelecionadas([]);
    setNome("");
    setTurma("");
    setData("");
    setExamId(null);
    setAviso("");
    setErro("");
    setTab("montar");
  }

  if (state.isPending) {
    return (
      <div className="min-h-screen bg-[var(--bg)] px-4 py-10 text-[var(--text)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <p>Carregando o banco de questões do MSA…</p>
      </div>
    );
  }
  if (state.error) {
    return (
      <div className="min-h-screen bg-[var(--bg)] px-4 py-10 text-[var(--text)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <p className="font-semibold">Não consegui carregar o banco de questões.</p>
        <button type="button" className={`${btnPrimary} mt-4`} onClick={() => state.refetch()}>
          Tentar de novo
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-40">
        <nav aria-label="Seções" className="grid grid-cols-2 gap-2 pt-4 sm:flex">
          {(
            [
              ["montar", "Montar prova"],
              ["banco", `Banco (${questions.length})`],
              ["provas", `Provas salvas (${exams.length})`],
              ["calculadora", "Calculadora de nota"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
              className={`flex-1 rounded-lg px-2 py-2.5 text-sm font-semibold ${
                tab === key
                  ? "bg-[var(--accent)] text-[var(--on-accent)]"
                  : "border border-[var(--border)] bg-[var(--surface)]"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {tab === "montar" && (
          <section aria-label="Montar prova" className="mt-5 space-y-6">
            <div className="flex overflow-hidden rounded-lg border border-[var(--border)]" role="group" aria-label="Modo de montagem">
              {(
                [
                  ["fase", `Avaliação por fases (${qtdTotal})`],
                  ["livre", "Livre (banco)"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={modo === key}
                  onClick={() => setModo(key)}
                  className={`flex-1 px-2 py-2.5 text-sm font-semibold ${
                    modo === key ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {modo === "fase" && (
              <div className="space-y-4">
                <div>
                  <h2 className="font-serif text-xl font-bold">
                    Avaliação · {qtdTotal} {qtdTotal === 1 ? "questão" : "questões"}
                  </h2>
                  <p className="mt-1 text-sm text-[var(--dim)]">
                    Marque uma ou mais fases, níveis e fontes — avaliação final ou semestral é só
                    marcar várias fases. As questões se distribuem pelas fases marcadas
                    {blocoHino > 0
                      ? `, com bloco de ${blocoHino} de análise de um hino sorteado da base dos 486`
                      : ", sem bloco de hino nesse tamanho"}
                    . Gabarito comentado com referência de página. {TOTAL_MOLDES} moldes geradores;
                    bloco de hino usa {TOTAL_HINOS_BLOCO} hinos com dados conferidos.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <label htmlFor="qtd-total" className="text-sm font-semibold">
                      Quantas questões aplicar:
                    </label>
                    <input
                      id="qtd-total"
                      aria-label="Quantas questões aplicar"
                      type="number"
                      min={1}
                      max={60}
                      value={qtdTotal}
                      onChange={(e) => {
                        const n = Math.max(1, Math.min(60, Number(e.target.value) || 1));
                        setQtdTotal(n);
                        setQtdBanco((atual) => Math.max(1, Math.min(atual, Math.max(1, n - (n >= 10 ? 3 : n >= 6 ? 2 : n >= 3 ? 1 : 0)))));
                      }}
                      className="w-20 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base"
                    />
                  </div>
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={labelClass}>Fases do MSA</span>
                    <button
                      type="button"
                      className="mb-1 text-xs font-semibold text-[var(--accent)] underline"
                      onClick={() => setFasesSel(new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]))}
                    >
                      Todas
                    </button>
                    <button
                      type="button"
                      className="mb-1 text-xs font-semibold text-[var(--accent)] underline"
                      onClick={() => setFasesSel(new Set())}
                    >
                      Limpar
                    </button>
                    {fasesSel.size > 0 && (
                      <span className="mb-1 text-xs text-[var(--dim)]">
                        {fasesSel.size} {fasesSel.size === 1 ? "fase marcada" : "fases marcadas"}
                      </span>
                    )}
                  </div>
                  <div className="space-y-2" role="group" aria-label="Fases do MSA">
                    {[1, 2, 3, 4].map((per) => (
                      <div key={per} className="flex flex-wrap items-center gap-1.5">
                        <span className="w-20 text-xs font-bold text-[var(--dim)]">{per}º período</span>
                        {(PERIODO_FASES[per] ?? []).map((f) => (
                          <button
                            key={f}
                            type="button"
                            aria-pressed={fasesSel.has(f)}
                            className={chipClass(fasesSel.has(f))}
                            onClick={() => setFasesSel(toggle(fasesSel, f))}
                          >
                            Fase {f}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <span className={labelClass}>Níveis das questões</span>
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Níveis das questões">
                    {(
                      [
                        [1, "Nível 1", "Só MSA: pergunta direta do conteúdo do MSA"],
                        [2, "Nível 2", "MSA + banco, com exemplo nas questões geradas"],
                        [3, "Nível 3", "MSA + banco, com elaboração nas questões geradas"],
                      ] as const
                    ).map(([n, label, dica]) => (
                      <button
                        key={n}
                        type="button"
                        title={dica}
                        aria-label={`${label} — ${dica}`}
                        aria-pressed={niveis.has(n)}
                        className={chipClass(niveis.has(n))}
                        onClick={() => {
                          const novos = toggle(niveis, n);
                          setNiveis(novos);
                          // O nível define a fonte: só nível 1 é só MSA;
                          // com 2 ou 3 o banco entra junto (dá pra desmarcar).
                          if (novos.size === 1 && novos.has(1)) setFontes(new Set(["msa"]));
                          else if (novos.has(2) || novos.has(3))
                            setFontes((atual) => new Set([...atual, "msa", "banco"]));
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <p className="mt-1.5 text-sm text-[var(--dim)]">
                    Pode marcar mais de um nível. Nível 1 é só MSA; 2 e 3 trazem o banco junto.
                  </p>
                </div>
                <div>
                  <span className={labelClass}>Fonte</span>
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Fonte das questões">
                    {(
                      [
                        ["msa", "MSA", "Questões geradas do conteúdo do MSA"],
                        ["banco", "Banco", "Questões do banco (MSA + Caderno de Exercícios)"],
                      ] as const
                    ).map(([key, label, dica]) => (
                      <button
                        key={key}
                        type="button"
                        title={dica}
                        aria-label={`Fonte ${label} — ${dica}`}
                        aria-pressed={fontes.has(key)}
                        className={chipClass(fontes.has(key))}
                        onClick={() => setFontes(toggle(fontes, key))}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {fontes.has("msa") && fontes.has("banco") && (
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <label htmlFor="qtd-banco" className="text-sm font-medium">
                        Questões do banco (de {qtdTotal}):
                      </label>
                      <input
                        id="qtd-banco"
                        aria-label="Questões do banco"
                        type="number"
                        min={1}
                        max={maxBancoMistura}
                        value={Math.min(qtdBanco, maxBancoMistura)}
                        onChange={(e) => setQtdBanco(Math.max(1, Math.min(maxBancoMistura, Number(e.target.value) || 1)))}
                        className="w-20 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base"
                      />
                      <span className="text-sm text-[var(--dim)]">
                        {qtdTotal - Math.min(qtdBanco, maxBancoMistura)} geradas
                        {blocoHino > 0 ? ` (inclui bloco de ${blocoHino} do hino)` : ""} · banco das
                        fases marcadas: {bancoAvaliacao.length} questões
                      </span>
                    </div>
                  )}
                  {fontes.has("banco") && !fontes.has("msa") && (
                    <p className="mt-2 text-sm text-[var(--dim)]">
                      Banco das fases marcadas: {bancoAvaliacao.length} questões (você pediu{" "}
                      {qtdTotal}).
                    </p>
                  )}
                </div>
                {!podeGerar && (
                  <p className="text-sm font-medium text-[var(--warn)]">
                    Marque pelo menos uma fase, um nível e uma fonte para gerar.
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={btnPrimary}
                    disabled={!podeGerar}
                    onClick={() => gerarAvaliacao(false)}
                  >
                    Gerar avaliação
                  </button>
                  {selecionadas.length > 0 && (
                    <button
                      type="button"
                      className={btnGhost}
                      disabled={!podeGerar}
                      onClick={() => gerarAvaliacao(true)}
                    >
                      Regenerar (novos sorteios)
                    </button>
                  )}
                </div>
                <details className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
                  <summary className="cursor-pointer font-semibold">
                    Cobertura de moldes das fases marcadas
                  </summary>
                  {fasesOrd.length === 0 ? (
                    <p className="mt-2 text-sm text-[var(--dim)]">Nenhuma fase marcada.</p>
                  ) : (
                    fasesOrd.map((f) => (
                      <div key={f} className="mt-3">
                        <p className="text-xs font-bold tracking-wide text-[var(--dim)]">FASE {f}</p>
                        <ul className="mt-1 space-y-1 text-sm">
                          {(cobertura(topics).find((c) => c.fase === f)?.itens ?? []).map((i) => (
                            <li key={i.item} className="flex justify-between gap-2">
                              <span>
                                {i.item} {i.titulo}
                              </span>
                              <span className={i.moldes === 0 ? "font-bold text-[var(--warn)]" : "text-[var(--dim)]"}>
                                {i.moldes === 0 ? "sem molde gerador" : `${i.moldes} ${i.moldes === 1 ? "molde" : "moldes"}`}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))
                  )}
                  <p className="mt-2 text-xs text-[var(--dim)]">
                    Todas as 16 fases e os 61 itens têm molde gerador. No bloco de hino ficam fora 6
                    hinos com divergência de leitura pendente (231, 233, 235, 248, 342 e 393) e a
                    pergunta de ritmo inicial não sai para 4 hinos de classificação incerta (45, 252,
                    300 e 393).
                  </p>
                </details>
              </div>
            )}

            {modo === "livre" && (
              <>
            <div>
              <h2 className="font-serif text-xl font-bold">Recorte da prova</h2>
              <p className="mt-1 text-sm text-[var(--dim)]">
                Escolha período, fases e itens do MSA. Sem marcar fase/item/tipo, vale tudo do período.
              </p>
            </div>

            <div>
              <span className={labelClass}>Período</span>
              <div className="flex flex-wrap gap-2">
                {[1, 2, 3, 4].map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={periodos.has(p)}
                    className={chipClass(periodos.has(p))}
                    onClick={() => {
                      setPeriodos(toggle(periodos, p));
                      setFases(new Set());
                      setItens(new Set());
                    }}
                  >
                    {p}º período
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className={labelClass}>Fases</span>
              <div className="flex flex-wrap gap-2">
                {fasesDisponiveis.map((f) => (
                  <button
                    key={f}
                    type="button"
                    aria-pressed={fases.has(f)}
                    className={chipClass(fases.has(f))}
                    onClick={() => {
                      setFases(toggle(fases, f));
                      setItens(new Set());
                    }}
                  >
                    Fase {f}
                  </button>
                ))}
              </div>
            </div>

            <details className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
              <summary className="cursor-pointer font-semibold">
                Itens/tópicos{itens.size > 0 ? ` (${itens.size} marcados)` : " (todos)"}
              </summary>
              <div className="mt-3 space-y-3">
                {[...new Set(topicosDoRecorte.map((t) => t.fase))].map((fase) => (
                  <div key={fase}>
                    <p className="text-xs font-bold tracking-wide text-[var(--dim)]">FASE {fase}</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {topicosDoRecorte
                        .filter((t) => t.fase === fase)
                        .map((t) => {
                          const key = `${t.fase}:${t.item}`;
                          const n = questions.filter((q) => q.modulo !== "instrutor" && q.fase === t.fase && q.item === t.item).length;
                          return (
                            <button
                              key={key}
                              type="button"
                              aria-pressed={itens.has(key)}
                              className={chipClass(itens.has(key))}
                              onClick={() => setItens(toggle(itens, key))}
                            >
                              {t.item} {t.titulo} · pág. {t.pagina} ({n})
                            </button>
                          );
                        })}
                    </div>
                  </div>
                ))}
                {topicosDoRecorte.length === 0 && (
                  <p className="text-sm text-[var(--dim)]">Nenhum tópico nesse recorte.</p>
                )}
              </div>
            </details>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <span className={labelClass}>Tipos de questão</span>
                <div className="flex flex-wrap gap-2">
                  {TIPOS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={tipos.has(t)}
                      className={chipClass(tipos.has(t))}
                      onClick={() => setTipos(toggle(tipos, t))}
                    >
                      {TIPO_LABEL[t]}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className={labelClass}>Nível</span>
                <div className="flex flex-wrap gap-2">
                  {[1, 2, 3].map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={niveisLivre.has(n)}
                      className={chipClass(niveisLivre.has(n))}
                      onClick={() => setNiveisLivre(toggle(niveisLivre, n))}
                    >
                      Nível {n}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-xs text-[var(--dim)]">
                  Banco e caderno são nível 1 até você reclassificar em Editar.
                </p>
              </div>
              <div>
                <span className={labelClass}>Dificuldade</span>
                <div className="flex flex-wrap gap-2">
                  {DIFS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={difs.has(d)}
                      className={chipClass(difs.has(d))}
                      onClick={() => setDifs(toggle(difs, d))}
                    >
                      {DIF_LABEL[d]}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label htmlFor="quantidade" className={labelClass}>
                  Nº de questões
                </label>
                <input
                  id="quantidade"
                  type="number"
                  min={1}
                  max={60}
                  value={quantidade}
                  onChange={(e) => setQuantidade(Math.max(1, Math.min(60, Number(e.target.value) || 1)))}
                  className="w-24 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base"
                />
              </div>
              <button type="button" className={btnPrimary} onClick={sortear}>
                Sortear questões
              </button>
              <p className="pb-2 text-sm text-[var(--dim)]">
                Recorte atual: <strong className="text-[var(--text)]">{pool.length}</strong>{" "}
                {pool.length === 1 ? "questão" : "questões"} no banco
              </p>
            </div>

              </>
            )}

            {aviso && (
              <p role="status" className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm">
                {aviso}
              </p>
            )}
            {erro && (
              <p role="alert" className="rounded-lg bg-[var(--warn-bg)] px-3 py-2 text-sm font-medium text-[var(--danger)]">
                {erro}
              </p>
            )}

            {selecionadas.length > 0 && (
              <>
                <div>
                  <h2 className="font-serif text-xl font-bold">
                    Prova montada · {selecionadas.length}{" "}
                    {selecionadas.length === 1 ? "questão" : "questões"}
                  </h2>
                  {conferirCount > 0 && (
                    <p className="mt-1 rounded-lg bg-[var(--warn-bg)] px-3 py-2 text-sm font-medium text-[var(--warn)]">
                      ⚠ {conferirCount}{" "}
                      {conferirCount === 1
                        ? "questão marcada para conferir o gabarito"
                        : "questões marcadas para conferir o gabarito"}{" "}
                      antes de aplicar.
                    </p>
                  )}
                </div>

                <ol className="space-y-3">
                  {selecionadas.map((q, i) => (
                    <li
                      key={`${q.id}-${i}`}
                      className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3"
                    >
                      <div className="flex items-start gap-2">
                        <span className="font-serif text-lg font-bold">{i + 1}.</span>
                        <div className="min-w-0 flex-1">
                          <EnunciadoTexto texto={q.enunciado} className="whitespace-pre-line font-serif text-base leading-relaxed" />
                          {q.visual && (
                            <MusicSymbol spec={q.visual} label={`Símbolo musical da questão ${i + 1}`} />
                          )}
                          <ImagensEnunciado imagens={q.imagens} numero={i + 1} />
                          <AlternativasLista q={q} />
                          <RespostaLinha q={q} />
                          {q.explicacao_curta && (
                            <p className="mt-1 text-sm text-[var(--dim)]">Gabarito comentado: {q.explicacao_curta}</p>
                          )}
                          <div className="mt-1.5 flex flex-wrap items-center gap-2">
                            <RefLine q={q} />
                            {q.origem === "gerada" && (
                              <span className="inline-block rounded bg-[var(--accent)] px-1.5 py-0.5 text-xs font-bold text-[var(--on-accent)]">
                                Gerada
                              </span>
                            )}
                            {q.origem === "hino" && (
                              <span className="inline-block rounded bg-[var(--ok)] px-1.5 py-0.5 text-xs font-bold text-white">
                                Análise de hino{hinoBloco ? ` nº ${hinoBloco}` : ""}
                              </span>
                            )}
                            {q.modulo === "instrutor" && (
                              <span className="inline-block rounded bg-[var(--warn-bg)] px-1.5 py-0.5 text-xs font-bold text-[var(--warn)]">
                                Complementar preservada
                              </span>
                            )}
                            {q.modulo === "caderno" && (
                              <span className="inline-block rounded bg-[var(--accent)] px-1.5 py-0.5 text-xs font-bold text-[var(--on-accent)]">
                                Caderno
                              </span>
                            )}
                            {q.conferir_gabarito && <ConferirBadge />}
                          </div>
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5 pl-7">
                        <button type="button" className={btnGhost} onClick={() => trocarQuestao(i)}>
                          Trocar
                        </button>
                        <button
                          type="button"
                          className={btnGhost}
                          aria-label={`Subir questão ${i + 1}`}
                          onClick={() => mover(i, -1)}
                          disabled={i === 0}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className={btnGhost}
                          aria-label={`Descer questão ${i + 1}`}
                          onClick={() => mover(i, 1)}
                          disabled={i === selecionadas.length - 1}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className={btnGhost}
                          onClick={() => setSelecionadas(selecionadas.filter((_, j) => j !== i))}
                        >
                          Remover
                        </button>
                      </div>
                    </li>
                  ))}
                </ol>

                <details className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
                  <summary className="cursor-pointer font-semibold">Adicionar questão do recorte manualmente</summary>
                  <ul className="mt-2 space-y-2">
                    {pool
                      .filter((q) => !selecionadas.some((s) => s.id === q.id))
                      .slice(0, 60)
                      .map((q) => (
                        <li key={q.id} className="flex items-start gap-2 border-t border-[var(--border)] pt-2">
                          <div className="min-w-0 flex-1">
                            <EnunciadoTexto texto={q.enunciado} className="whitespace-pre-line text-sm leading-relaxed" />
                            <ImagensEnunciado imagens={q.imagens} />
                            <RefLine q={q} />
                          </div>
                          <button
                            type="button"
                            className={btnGhost}
                            aria-label={`Adicionar questão: ${q.enunciado.slice(0, 60)}`}
                            onClick={() => setSelecionadas([...selecionadas, q])}
                          >
                            + Adicionar
                          </button>
                        </li>
                      ))}
                    {pool.every((q) => selecionadas.some((s) => s.id === q.id)) && (
                      <li className="text-sm text-[var(--dim)]">Todas as questões do recorte já estão na prova.</li>
                    )}
                  </ul>
                </details>

                <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
                  <h3 className="font-serif text-lg font-bold">Cabeçalho e salvar</h3>
                  <div>
                    <label htmlFor="nome-prova" className={labelClass}>
                      Nome da prova
                    </label>
                    <input
                      {...FIELDS.saveExam.nome}
                      id="nome-prova"
                      value={nome}
                      onChange={(e) => setNome(e.target.value)}
                      placeholder="Ex.: Avaliação do 1º período - MSA"
                      className={inputClass}
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="turma" className={labelClass}>
                        Turma
                      </label>
                      <input
                        {...FIELDS.saveExam.turma}
                        id="turma"
                        value={turma}
                        onChange={(e) => setTurma(e.target.value)}
                        placeholder="Ex.: Turma 2027 - sábado"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="data-prova" className={labelClass}>
                        Data da prova
                      </label>
                      <input
                        id="data-prova"
                        type="date"
                        value={data}
                        onChange={(e) => setData(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                  </div>
                  <p className="text-sm text-[var(--dim)]">
                    Período no cabeçalho: {periodoProva ? `${periodoProva}º período` : "em branco para preencher à mão"}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={btnPrimary}
                      disabled={saveExam.isPending || !nome.trim()}
                      onClick={() => saveExam.mutate()}
                    >
                      {examId ? "Salvar alterações" : "Salvar prova"}
                    </button>
                    <button type="button" className={btnGhost} onClick={novaProva}>
                      Nova prova
                    </button>
                  </div>
                  {!nome.trim() && <p className="text-sm text-[var(--warn)]">Dê um nome à prova para salvar.</p>}
                </div>
              </>
            )}
          </section>
        )}


        {tab === "banco" && <Banco questions={questions} topics={topics} onChanged={invalidate} />}

        {tab === "provas" && (
          <Provas exams={exams} onOpen={abrirProva} onChanged={invalidate} onNew={novaProva} />
        )}

        {/* Mantida montada (oculta) para não perder os valores ao trocar de aba */}
        <div hidden={tab !== "calculadora"}>
          <CalculadoraNota />
        </div>
      </main>

      {tab === "montar" && selecionadas.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 border-t border-[var(--border)] bg-[var(--surface)] pb-safe">
          <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center gap-2 px-4 py-3">
            <div className="flex overflow-hidden rounded-lg border border-[var(--border)]" role="group" aria-label="Versão da prova">
              {(["A", "B"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={versao === v}
                  onClick={() => setVersao(v)}
                  className={`px-3 py-2 text-sm font-bold ${
                    versao === v ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface)]"
                  }`}
                >
                  Versão {v}
                </button>
              ))}
            </div>
            <button type="button" className={`${btnPrimary} flex-1`} onClick={() => void gerarPdf(false)}>
              PDF da prova
            </button>
            <button type="button" className={`${btnGhost} flex-1 py-2.5 font-semibold`} onClick={() => void gerarPdf(true)}>
              PDF do gabarito
            </button>
            <p className="w-full text-xs text-[var(--dim)]">
              {versao === "A"
                ? "Versão A: ordem montada acima. Versão B embaralha questões e alternativas, com gabarito próprio."
                : "Versão B: questões e alternativas embaralhadas. Gere o gabarito B para corrigir essa versão."}
            </p>
          </div>
        </div>
      )}

      {pdfPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Prévia do PDF: ${pdfPreview.titulo}`}
          className="fixed inset-0 z-50 flex flex-col bg-[var(--bg)]"
        >
          <SafeAreaTopScrim backgroundColor="var(--bg)" />
          <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center gap-2 px-4 py-3">
            <button
              type="button"
              className={`${btnPrimary} px-5 py-3 text-base`}
              onClick={voltarPdf}
              aria-label="Voltar para a prova"
            >
              ← Voltar
            </button>
            <h2 className="order-3 w-full min-w-0 font-serif text-lg font-bold sm:order-none sm:w-auto sm:flex-1">
              {pdfPreview.titulo}
            </h2>
            <button type="button" className={`${btnGhost} font-semibold`} onClick={baixarPdf}>
              Baixar PDF
            </button>
            <button type="button" className={`${btnGhost} font-semibold`} onClick={() => void compartilharPdf()}>
              Compartilhar
            </button>
          </div>
          <div className="mx-auto w-full max-w-3xl flex-1 overflow-hidden px-4 pb-safe">
            <iframe src={pdfPreview.url} title={`PDF ${pdfPreview.titulo}`} className="h-full w-full border-0" />
          </div>
          <div className="border-t border-[var(--border)] bg-[var(--surface)] pb-safe">
            <div className="mx-auto flex w-full max-w-3xl items-center gap-2 px-4 py-3">
              <button
                type="button"
                className={`${btnPrimary} flex-1 py-3 text-base`}
                onClick={voltarPdf}
                aria-label="Voltar para a prova"
              >
                ← Voltar para a prova
              </button>
              <button type="button" className={`${btnGhost} flex-1 py-3 font-semibold`} onClick={baixarPdf}>
                Baixar PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {(pdfGerando || pdfErro) && !pdfPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={pdfErro ? "Erro ao gerar o PDF" : "Gerando o PDF"}
          className="fixed inset-0 z-50 flex flex-col bg-[var(--bg)]"
        >
          <SafeAreaTopScrim backgroundColor="var(--bg)" />
          <div className="mx-auto flex w-full max-w-3xl items-center gap-2 px-4 py-3">
            <button
              type="button"
              className={`${btnPrimary} px-5 py-3 text-base`}
              onClick={voltarPdf}
              aria-label="Voltar para a prova"
            >
              ← Voltar
            </button>
            <h2 className="min-w-0 flex-1 font-serif text-lg font-bold">
              {pdfErro ? "PDF não gerado" : "Gerando PDF…"}
            </h2>
          </div>
          <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            {pdfErro ? (
              <>
                <p role="alert" className="max-w-md text-base">
                  {pdfErro.mensagem}
                </p>
                <button
                  type="button"
                  className={`${btnPrimary} w-full max-w-sm py-3 text-base`}
                  onClick={() => void gerarPdf(pdfErro.gabarito)}
                >
                  Tentar gerar de novo
                </button>
              </>
            ) : (
              <p className="max-w-md text-base text-[var(--dim)]" role="status">
                Montando o PDF {pdfGerando?.gabarito ? "do gabarito" : "da prova"}… Se demorar, toque em
                Voltar: a prova continua montada, nada se perde.
              </p>
            )}
          </div>
          <div className="border-t border-[var(--border)] bg-[var(--surface)] pb-safe">
            <div className="mx-auto w-full max-w-3xl px-4 py-3">
              <button
                type="button"
                className={`${btnPrimary} w-full py-3 text-base`}
                onClick={voltarPdf}
                aria-label="Voltar para a prova"
              >
                ← Voltar para a prova
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function fmtBR(valor: number, casas: number): string {
  return valor.toLocaleString("pt-BR", {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  });
}

function parseNumero(texto: string): number | null {
  const limpo = texto.trim().replace(",", ".");
  if (!limpo) return null;
  const n = Number(limpo);
  return Number.isFinite(n) ? n : null;
}

function CalculadoraNota() {
  const [total, setTotal] = useState("100");
  const [questoes, setQuestoes] = useState("15");
  const [acertos, setAcertos] = useState("");

  const totalN = parseNumero(total);
  const questoesN = parseNumero(questoes);
  const acertosN = parseNumero(acertos);

  let erro = "";
  if (total.trim() && (totalN === null || totalN <= 0)) erro = "Informe a nota total da prova (maior que zero).";
  else if (questoes.trim() && (questoesN === null || questoesN <= 0 || !Number.isInteger(questoesN)))
    erro = "Informe o número de questões (inteiro, maior que zero).";
  else if (
    acertos.trim() &&
    (acertosN === null || acertosN < 0 || !Number.isInteger(acertosN) || (questoesN !== null && acertosN > questoesN))
  )
    erro = "Os acertos vão de 0 até o número de questões.";

  const valido =
    !erro && totalN !== null && totalN > 0 && questoesN !== null && questoesN > 0;
  // Base da tabelinha: independe dos acertos (ex.: acertos acima do novo
  // total de questões não pode fazer a tabelinha sumir).
  const baseValida =
    totalN !== null && totalN > 0 && questoesN !== null && questoesN > 0 && Number.isInteger(questoesN);
  const valorPorQuestao = valido ? totalN / questoesN : null;
  const pontos = valorPorQuestao !== null && acertosN !== null && acertos.trim() ? valorPorQuestao * acertosN : null;
  // Nota final já dividida por 10: 76 pontos viram 7,6.
  const nota = pontos !== null ? pontos / 10 : null;

  const ajustarAcertos = (delta: number) => {
    const atual = acertosN ?? 0;
    const teto = questoesN !== null && questoesN > 0 ? questoesN : Number.MAX_SAFE_INTEGER;
    setAcertos(String(Math.max(0, Math.min(teto, atual + delta))));
  };

  // Tabelinha rápida recalculada da nota total e da quantidade de questões
  // digitadas: uma linha por acerto possível, nota já dividida por 10.
  const linhasTabela =
    baseValida && questoesN !== null && questoesN <= 500
      ? Array.from({ length: questoesN + 1 }, (_, i) => questoesN - i)
      : [];

  const usarTabela = (n: number) => {
    setAcertos(String(n));
  };

  return (
    <section aria-label="Calculadora de nota" className="mt-5 space-y-5">
      <div>
        <h2 className="font-serif text-xl font-bold">Calculadora de nota</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Digite a nota total, as questões e os acertos. A nota final já sai dividida por 10 — 76 pontos
          viram 7,6.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className={labelClass} htmlFor="calc-total">
            Nota total
          </label>
          <input
            id="calc-total"
            aria-label="Nota total da prova"
            className={inputClass}
            inputMode="decimal"
            value={total}
            onChange={(e) => setTotal(e.target.value)}
          />
        </div>
        <div>
          <label className={labelClass} htmlFor="calc-questoes">
            Questões
          </label>
          <input
            id="calc-questoes"
            aria-label="Número de questões"
            className={inputClass}
            inputMode="numeric"
            value={questoes}
            onChange={(e) => setQuestoes(e.target.value)}
          />
        </div>
        <div>
          <label className={labelClass} htmlFor="calc-acertos">
            Acertos
          </label>
          <input
            id="calc-acertos"
            aria-label="Acertos"
            className={inputClass}
            inputMode="numeric"
            placeholder="0"
            value={acertos}
            onChange={(e) => setAcertos(e.target.value)}
          />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button type="button" className={`${btnGhost} flex-1 py-2.5 font-semibold`} onClick={() => ajustarAcertos(-1)}>
          − 1 acerto
        </button>
        <button type="button" className={`${btnGhost} flex-1 py-2.5 font-semibold`} onClick={() => ajustarAcertos(1)}>
          + 1 acerto
        </button>
        <button
          type="button"
          className={`${btnGhost} flex-1 py-2.5 font-semibold`}
          onClick={() => {
            setTotal("100");
            setQuestoes("15");
            setAcertos("");
          }}
        >
          Limpar
        </button>
      </div>

      {erro && <p className="text-sm font-medium text-[var(--warn)]">{erro}</p>}

      <div className="grid grid-cols-3 gap-3" aria-live="polite">
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-center">
          <p className="text-xs font-semibold text-[var(--dim)]">Valor por questão</p>
          <p className="mt-1 text-xl font-bold">{valorPorQuestao !== null ? fmtBR(valorPorQuestao, 2) : "—"}</p>
        </div>
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-center">
          <p className="text-xs font-semibold text-[var(--dim)]">Pontos</p>
          <p className="mt-1 text-xl font-bold">{pontos !== null ? fmtBR(pontos, 1) : "—"}</p>
        </div>
        <div className="rounded-lg bg-[var(--accent)] px-3 py-3 text-center text-[var(--on-accent)]">
          <p className="text-xs font-semibold">Nota (0 a 10)</p>
          <p className="mt-1 text-2xl font-bold">{nota !== null ? fmtBR(nota, 1) : "—"}</p>
        </div>
      </div>

      <div>
        <h3 className="font-serif text-lg font-bold">
          Tabelinha rápida
          {baseValida && totalN !== null && questoesN !== null
            ? ` · ${questoesN} ${questoesN === 1 ? "questão" : "questões"} valendo ${fmtBR(totalN, Number.isInteger(totalN) ? 0 : 2)}`
            : ""}
        </h3>
        <p className="mt-1 text-sm text-[var(--dim)]">Toque numa linha para lançar os acertos na calculadora.</p>
        {linhasTabela.length === 0 && (
          <p className="mt-3 text-sm text-[var(--dim)]">
            Informe a nota total e a quantidade de questões para montar a tabelinha.
          </p>
        )}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {linhasTabela.map((n) => {
            const notaTabela =
              totalN !== null && questoesN !== null ? fmtBR(((totalN / questoesN) * n) / 10, 1) : "—";
            const ativa = acertosN === n && acertos.trim() !== "";
            return (
              <button
                key={n}
                type="button"
                aria-pressed={ativa}
                aria-label={`${n} acertos, nota ${notaTabela}`}
                onClick={() => usarTabela(n)}
                className={`rounded-lg px-3 py-2.5 text-left ${
                  ativa
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "border border-[var(--border)] bg-[var(--surface)]"
                }`}
              >
                <span className="text-sm">{n} {n === 1 ? "acerto" : "acertos"}</span>
                <span className="float-right text-base font-bold">{notaTabela}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Banco({
  questions,
  topics,
  onChanged,
}: {
  questions: Question[];
  topics: Topic[];
  onChanged: () => void;
}) {
  const [busca, setBusca] = useState("");
  const [periodoFiltro, setPeriodoFiltro] = useState(0);
  const [tipoFiltro, setTipoFiltro] = useState("");
  const [origemFiltro, setOrigemFiltro] = useState("");
  const [soConferir, setSoConferir] = useState(false);
  const [limite, setLimite] = useState(60);
  const [editing, setEditing] = useState<Question | "nova" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [erro, setErro] = useState("");

  const del = useMutation({
    mutationFn: (id: string) => api.deleteQuestion({ id }),
    onSuccess: () => {
      setConfirmDelete(null);
      onChanged();
    },
    onError: (e) => setErro(`Não consegui excluir: ${e instanceof Error ? e.message : String(e)}`),
  });

  const filtered = questions.filter(
    (q) =>
      (periodoFiltro === 0 || q.periodo === periodoFiltro) &&
      (!tipoFiltro || q.tipo === tipoFiltro) &&
      (!origemFiltro || q.modulo === origemFiltro) &&
      (!soConferir || q.conferir_gabarito) &&
      (!busca.trim() ||
        `${q.enunciado} ${q.titulo_topico} ${q.item} ${q.tema}`.toLowerCase().includes(busca.trim().toLowerCase())),
  );
  const conferirTotal = questions.filter((q) => q.conferir_gabarito).length;
  const cadernoTotal = questions.filter((q) => q.modulo === "caderno").length;
  const msaTotal = questions.filter((q) => q.modulo === "msa").length;
  const preservadasTotal = questions.filter((q) => q.modulo === "instrutor").length;

  if (editing) {
    return (
      <QuestionForm
        initial={editing === "nova" ? null : editing}
        topics={topics}
        onCancel={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          onChanged();
        }}
      />
    );
  }

  return (
    <section aria-label="Banco de questões" className="mt-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-serif text-xl font-bold">Banco de questões</h2>
        <button type="button" className={btnPrimary} onClick={() => setEditing("nova")}>
          + Nova questão
        </button>
      </div>
      <p className="text-sm text-[var(--dim)]">
        {msaTotal} questões do banco MSA · {cadernoTotal} exercícios do Caderno de Exercícios v2.4
        (com imagens, gabarito a conferir)
        {preservadasTotal > 0
          ? ` · ${preservadasTotal} ${preservadasTotal === 1 ? "complementar preservada" : "complementares preservadas"} fora do sorteio`
          : ""}{" "}
        · {conferirTotal} marcadas para conferir o gabarito. Editar o banco não altera provas já salvas.
      </p>
      <div className="grid gap-2 sm:grid-cols-4">
        <div>
          <label htmlFor="busca-banco" className={labelClass}>
            Buscar
          </label>
          <input
            id="busca-banco"
            value={busca}
            onChange={(e) => { setBusca(e.target.value); setLimite(60); }}
            placeholder="enunciado, tópico, item…"
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="filtro-periodo" className={labelClass}>
            Período
          </label>
          <select
            id="filtro-periodo"
            value={periodoFiltro}
            onChange={(e) => { setPeriodoFiltro(Number(e.target.value)); setLimite(60); }}
            className={inputClass}
          >
            <option value={0}>Todos</option>
            {[1, 2, 3, 4].map((p) => (
              <option key={p} value={p}>
                {p}º período
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="filtro-tipo" className={labelClass}>
            Tipo
          </label>
          <select
            id="filtro-tipo"
            value={tipoFiltro}
            onChange={(e) => { setTipoFiltro(e.target.value); setLimite(60); }}
            className={inputClass}
          >
            <option value="">Todos</option>
            {TIPOS.map((t) => (
              <option key={t} value={t}>
                {TIPO_LABEL[t]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="filtro-origem" className={labelClass}>
            Origem
          </label>
          <select
            id="filtro-origem"
            value={origemFiltro}
            onChange={(e) => {
              setOrigemFiltro(e.target.value);
              setLimite(60);
            }}
            className={inputClass}
          >
            <option value="">Todas</option>
            <option value="msa">Banco MSA</option>
            <option value="caderno">Caderno de Exercícios</option>
            <option value="instrutor">Complementar preservada</option>
          </select>
        </div>
      </div>
      <label className="flex items-center gap-2 rounded-lg bg-[var(--warn-bg)] px-3 py-2.5 text-sm font-medium">
        <input
          type="checkbox"
          checked={soConferir}
          onChange={(e) => {
            setSoConferir(e.target.checked);
            setLimite(60);
          }}
          className="h-5 w-5"
        />
        Só gabarito a conferir ({conferirTotal}) — fila para marcar a certa em Editar
      </label>
      {erro && (
        <p role="alert" className="rounded-lg bg-[var(--warn-bg)] px-3 py-2 text-sm font-medium text-[var(--danger)]">
          {erro}
        </p>
      )}
      <p className="text-sm text-[var(--dim)]">
        Mostrando {Math.min(limite, filtered.length)} de {filtered.length} (banco com {questions.length})
      </p>
      <ul className="space-y-3">
        {filtered.slice(0, limite).map((q) => (
          <li key={q.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
            <EnunciadoTexto texto={q.enunciado} className="whitespace-pre-line font-serif text-base leading-relaxed" />
            <ImagensEnunciado imagens={q.imagens} />
            <AlternativasLista q={q} />
            <RespostaLinha q={q} />
            {q.explicacao_curta && <p className="mt-1 text-sm text-[var(--dim)]">{q.explicacao_curta}</p>}
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <RefLine q={q} />
              {q.modulo === "instrutor" && (
                <span className="inline-block rounded bg-[var(--warn-bg)] px-1.5 py-0.5 text-xs font-bold text-[var(--warn)]">
                  Complementar preservada
                </span>
              )}
              {q.modulo === "caderno" && (
                <span className="inline-block rounded bg-[var(--accent)] px-1.5 py-0.5 text-xs font-bold text-[var(--on-accent)]">
                  Caderno
                </span>
              )}
              {q.nivel ? (
                <span className="inline-block rounded border border-[var(--border)] px-1.5 py-0.5 text-xs font-bold">
                  Nível {q.nivel}
                </span>
              ) : null}
              {q.conferir_gabarito && <ConferirBadge />}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button type="button" className={btnGhost} onClick={() => setEditing(q)}>
                {q.conferir_gabarito && !q.resposta ? "Editar e marcar gabarito" : "Editar"}
              </button>
              {confirmDelete === q.id ? (
                <>
                  <button
                    type="button"
                    className="rounded-lg bg-[var(--danger)] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    disabled={del.isPending}
                    onClick={() => del.mutate(q.id)}
                  >
                    Confirmar exclusão
                  </button>
                  <button type="button" className={btnGhost} onClick={() => setConfirmDelete(null)}>
                    Cancelar
                  </button>
                </>
              ) : (
                <button type="button" className={btnGhost} onClick={() => setConfirmDelete(q.id)}>
                  Excluir
                </button>
              )}
            </div>
          </li>
        ))}
        {filtered.length === 0 && (
          <li className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-sm text-[var(--dim)]">
            Nenhuma questão com esses filtros.
          </li>
        )}
      </ul>
      {filtered.length > limite && (
        <button type="button" className={`${btnGhost} w-full py-2.5 font-semibold`} onClick={() => setLimite(limite + 60)}>
          Mostrar mais 60 (faltam {filtered.length - limite})
        </button>
      )}
    </section>
  );
}

function QuestionForm({
  initial,
  topics,
  onCancel,
  onSaved,
}: {
  initial: Question | null;
  topics: Topic[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const primeiroTopico = topics[0];
  const [periodo, setPeriodo] = useState(initial?.periodo ?? primeiroTopico?.periodo ?? 1);
  const [fase, setFase] = useState(initial?.fase ?? primeiroTopico?.fase ?? 1);
  const [item, setItem] = useState(initial?.item ?? primeiroTopico?.item ?? "1.1");
  const [titulo, setTitulo] = useState(initial?.titulo_topico ?? primeiroTopico?.titulo ?? "");
  const [pagina, setPagina] = useState(initial?.pagina_ref ?? primeiroTopico?.pagina ?? 9);
  const [tipo, setTipo] = useState(initial?.tipo ?? "multipla_escolha");
  const [dificuldade, setDificuldade] = useState(initial?.dificuldade ?? "media");
  const [enunciado, setEnunciado] = useState(initial?.enunciado ?? "");
  const [alternativas, setAlternativas] = useState<string[]>(
    initial?.alternativas && initial.alternativas.length >= 2 ? [...initial.alternativas] : ["", "", "", ""],
  );
  const [resposta, setResposta] = useState(initial?.resposta ?? "A");
  const [nivelQ, setNivelQ] = useState(initial?.nivel ?? 1);
  const [explicacao, setExplicacao] = useState(initial?.explicacao_curta ?? "");
  const [conferir, setConferir] = useState(initial?.conferir_gabarito ?? false);
  const [erro, setErro] = useState("");

  const save = useMutation({
    mutationFn: () =>
      api.saveQuestion({
        id: initial?.id ?? null,
        periodo,
        fase,
        item: item.trim(),
        titulo_topico: titulo.trim(),
        pagina_ref: pagina,
        tipo: tipo as Question["tipo"],
        dificuldade: dificuldade as Question["dificuldade"],
        enunciado: enunciado.trim(),
        alternativas: tipo === "multipla_escolha" ? alternativas.map((a) => a.trim()) : null,
        resposta: resposta.trim(),
        explicacao_curta: explicacao.trim(),
        conferir_gabarito: conferir,
        modulo: initial?.modulo ?? "msa",
        tema: initial?.tema ?? "",
        fonte: initial?.fonte ?? "",
        nivel: nivelQ,
        imagens: initial?.imagens ?? [],
      }),
    onSuccess: onSaved,
    onError: (e) => setErro(`Não consegui salvar: ${e instanceof Error ? e.message : String(e)}`),
  });

  function aplicarTopico(key: string) {
    const t = topics.find((x) => `${x.fase}:${x.item}` === key);
    if (!t) return;
    setPeriodo(t.periodo);
    setFase(t.fase);
    setItem(t.item);
    setTitulo(t.titulo);
    setPagina(t.pagina);
  }

  function validarESalvar() {
    if (!enunciado.trim()) return setErro("Escreva o enunciado da questão.");
    if (!titulo.trim()) return setErro("Informe o título do tópico (ou escolha um item do índice).");
    if (!item.trim()) return setErro("Informe o item (ex.: 2.4).");
    if (tipo === "multipla_escolha" && alternativas.some((a) => !a.trim()))
      return setErro(`Preencha as ${alternativas.length} alternativas.`);
    if (!resposta.trim() && !conferir)
      return setErro("Informe a resposta/gabarito — ou marque “conferir gabarito” para deixar a conferir.");
    setErro("");
    save.mutate();
  }

  return (
    <section aria-label={initial ? "Editar questão" : "Nova questão"} className="mt-5 space-y-4">
      <h2 className="font-serif text-xl font-bold">{initial ? "Editar questão" : "Nova questão"}</h2>

      {initial?.modulo === "instrutor" && (
        <p className="rounded-lg bg-[var(--warn-bg)] px-3 py-2 text-sm font-medium text-[var(--warn)]">
          Questão complementar preservada · item {initial.item} · {initial.fonte}
        </p>
      )}
      {initial?.modulo === "caderno" && (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm">
          <p className="font-medium">{initial.fonte}</p>
          <p className="text-[var(--dim)]">
            Importado sem gabarito: marque a alternativa certa (ou registre o critério) e desmarque
            “conferir gabarito” quando conferir.
          </p>
          <EnunciadoTexto texto={initial.enunciado} className="mt-1 whitespace-pre-line leading-relaxed" />
          <ImagensEnunciado imagens={initial.imagens} />
          <AlternativasLista q={initial} />
        </div>
      )}
      {initial?.modulo !== "instrutor" && fase > 0 && (
      <div>
        <label htmlFor="topico-indice" className={labelClass}>
          Item do índice do MSA (preenche período, fase, tópico e página)
        </label>
        <select
          id="topico-indice"
          value={`${fase}:${item}`}
          onChange={(e) => aplicarTopico(e.target.value)}
          className={inputClass}
        >
          {topics.map((t) => (
            <option key={`${t.fase}:${t.item}`} value={`${t.fase}:${t.item}`}>
              {t.periodo}º período · Fase {t.fase} · {t.item} {t.titulo} · pág. {t.pagina}
            </option>
          ))}
        </select>
      </div>
      )}

      {initial?.modulo !== "instrutor" && (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <label htmlFor="q-periodo" className={labelClass}>
            Período
          </label>
          <select id="q-periodo" value={periodo} onChange={(e) => setPeriodo(Number(e.target.value))} className={inputClass}>
            {[1, 2, 3, 4].map((p) => (
              <option key={p} value={p}>
                {p}º
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="q-fase" className={labelClass}>
            Fase
          </label>
          <input
            {...FIELDS.saveQuestion.fase}
            id="q-fase"
            value={fase}
            onChange={(e) => setFase(Math.max(0, Math.min(16, Number(e.target.value) || 0)))}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="q-item" className={labelClass}>
            Item
          </label>
          <input {...FIELDS.saveQuestion.item} id="q-item" value={item} onChange={(e) => setItem(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="q-pagina" className={labelClass}>
            Página ref.
          </label>
          <input
            {...FIELDS.saveQuestion.pagina_ref}
            id="q-pagina"
            value={pagina}
            onChange={(e) => setPagina(Math.max(0, Math.min(999, Number(e.target.value) || 0)))}
            className={inputClass}
          />
        </div>
      </div>
      )}

      <div>
        <label htmlFor="q-titulo" className={labelClass}>
          Título do tópico
        </label>
        <input {...FIELDS.saveQuestion.titulo_topico} id="q-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} className={inputClass} />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="q-tipo" className={labelClass}>
            Tipo
          </label>
          <select
            id="q-tipo"
            value={tipo}
            onChange={(e) => {
              const t = e.target.value as Question["tipo"];
              setTipo(t);
              if (t === "multipla_escolha" && resposta && !LETRAS.includes(resposta)) setResposta("A");
              if (t === "verdadeiro_falso" && !["Verdadeiro", "Falso"].includes(resposta)) setResposta("Verdadeiro");
            }}
            className={inputClass}
          >
            {TIPOS.map((t) => (
              <option key={t} value={t}>
                {TIPO_LABEL[t]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="q-dificuldade" className={labelClass}>
            Dificuldade
          </label>
          <select
            id="q-dificuldade"
            value={dificuldade}
            onChange={(e) => setDificuldade(e.target.value as Question["dificuldade"])}
            className={inputClass}
          >
            {DIFS.map((d) => (
              <option key={d} value={d}>
                {DIF_LABEL[d]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="q-nivel" className={labelClass}>
            Nível
          </label>
          <select
            id="q-nivel"
            value={nivelQ}
            onChange={(e) => setNivelQ(Number(e.target.value))}
            className={inputClass}
          >
            <option value={1}>Nível 1 · direto do MSA</option>
            <option value={2}>Nível 2 · com exemplo</option>
            <option value={3}>Nível 3 · elaboração</option>
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="q-enunciado" className={labelClass}>
          Enunciado
        </label>
        <textarea
          {...FIELDS.saveQuestion.enunciado}
          id="q-enunciado"
          value={enunciado}
          onChange={(e) => setEnunciado(e.target.value)}
          rows={3}
          className={inputClass}
          placeholder={
            tipo === "completar" ? "Use ______ para a lacuna. Ex.: Complete: a semibreve vale ______ semínimas." : ""
          }
        />
        <p className="mt-1 text-xs text-[var(--dim)]">
          Fórmula de compasso no meio da frase: escreva [[formula:3/4]] e ela é desenhada empilhada,
          na tela e no PDF.
        </p>
      </div>

      {tipo === "multipla_escolha" && (
        <div className="space-y-2">
          <span className={labelClass}>Alternativas ({alternativas.length})</span>
          {alternativas.map((alt, j) => (
            <div key={j}>
              <div className="flex items-center gap-2">
                <span className="w-6 font-bold">{"abcde"[j]})</span>
                <input
                  aria-label={`Alternativa ${"abcde"[j]}`}
                  value={alt}
                  onChange={(e) =>
                    setAlternativas(alternativas.map((a, k) => (k === j ? e.target.value : a)))
                  }
                  className={inputClass}
                />
                {alternativas.length > 2 && (
                  <button
                    type="button"
                    className={btnGhost}
                    aria-label={`Remover alternativa ${"abcde"[j]}`}
                    onClick={() => setAlternativas(alternativas.filter((_, k) => k !== j))}
                  >
                    −
                  </button>
                )}
              </div>
              {initial && (
                <span className="mt-1 flex items-center gap-2 pl-8">
                  <ImagensAlternativa imagens={initial.imagens} alt={j} />
                </span>
              )}
            </div>
          ))}
          {alternativas.length < 5 && (
            <button
              type="button"
              className={btnGhost}
              onClick={() => setAlternativas([...alternativas, ""])}
            >
              + Adicionar alternativa
            </button>
          )}
        </div>
      )}

      <div>
        <label htmlFor="q-resposta" className={labelClass}>
          {tipo === "multipla_escolha"
            ? "Alternativa correta"
            : tipo === "verdadeiro_falso"
              ? "Resposta"
              : "Resposta / critério de correção"}
        </label>
        {tipo === "multipla_escolha" ? (
          <select id="q-resposta" value={resposta} onChange={(e) => setResposta(e.target.value)} className={inputClass}>
            <option value="">Ainda não conferida (gabarito a conferir)</option>
            {alternativas.map((alt, j) => (
              <option key={j} value={LETRAS[j]}>
                {"abcde"[j]}) {ehAlternativaFigura(alt) ? `figura da alternativa ${"abcde"[j]}` : alt || "…"}
              </option>
            ))}
          </select>
        ) : tipo === "verdadeiro_falso" ? (
          <select id="q-resposta" value={resposta} onChange={(e) => setResposta(e.target.value)} className={inputClass}>
            <option value="Verdadeiro">Verdadeiro</option>
            <option value="Falso">Falso</option>
          </select>
        ) : (
          <textarea
            {...FIELDS.saveQuestion.resposta}
          id="q-resposta"
            value={resposta}
            onChange={(e) => setResposta(e.target.value)}
            rows={2}
            className={inputClass}
          />
        )}
      </div>

      <div>
        <label htmlFor="q-explicacao" className={labelClass}>
          Explicação curta (vai no gabarito)
        </label>
        <textarea
          {...FIELDS.saveQuestion.explicacao_curta}
          id="q-explicacao"
          value={explicacao}
          onChange={(e) => setExplicacao(e.target.value)}
          rows={2}
          className={inputClass}
        />
      </div>

      <label className="flex items-center gap-2 rounded-lg bg-[var(--warn-bg)] px-3 py-2.5 text-sm font-medium">
        <input
          type="checkbox"
          checked={conferir}
          onChange={(e) => setConferir(e.target.checked)}
          className="h-5 w-5"
        />
        ⚠ Conferir gabarito antes de aplicar (marca visível na prova montada e no gabarito)
      </label>

      {erro && (
        <p role="alert" className="rounded-lg bg-[var(--warn-bg)] px-3 py-2 text-sm font-medium text-[var(--danger)]">
          {erro}
        </p>
      )}

      <div className="flex flex-wrap gap-2 pb-6">
        <button type="button" className={btnPrimary} disabled={save.isPending} onClick={validarESalvar}>
          {initial ? "Salvar questão" : "Adicionar ao banco"}
        </button>
        <button type="button" className={btnGhost} onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </section>
  );
}

function Provas({
  exams,
  onOpen,
  onChanged,
  onNew,
}: {
  exams: Exam[];
  onOpen: (exam: Exam) => void;
  onChanged: () => void;
  onNew: () => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const [erro, setErro] = useState("");

  const duplicate = useMutation({
    mutationFn: (id: number) => api.duplicateExam({ id }),
    onSuccess: onChanged,
    onError: (e) => setErro(`Não consegui duplicar: ${e instanceof Error ? e.message : String(e)}`),
  });
  const del = useMutation({
    mutationFn: (id: number) => api.deleteExam({ id }),
    onSuccess: () => {
      setConfirmDelete(null);
      onChanged();
    },
    onError: (e) => setErro(`Não consegui excluir: ${e instanceof Error ? e.message : String(e)}`),
  });

  function countQuestoes(exam: Exam): number {
    try {
      const parsed: unknown = JSON.parse(exam.questoes);
      return Array.isArray(parsed) ? parsed.length : 0;
    } catch {
      return 0;
    }
  }

  return (
    <section aria-label="Provas salvas" className="mt-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-serif text-xl font-bold">Provas salvas</h2>
        <button type="button" className={btnPrimary} onClick={onNew}>
          + Nova prova
        </button>
      </div>
      {erro && (
        <p role="alert" className="rounded-lg bg-[var(--warn-bg)] px-3 py-2 text-sm font-medium text-[var(--danger)]">
          {erro}
        </p>
      )}
      {exams.length === 0 && (
        <p className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-sm text-[var(--dim)]">
          Nenhuma prova salva ainda. Monte uma na aba Montar prova, sorteie as questões e salve com nome e turma.
        </p>
      )}
      <ul className="space-y-3">
        {exams.map((exam) => (
          <li key={exam.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
            <p className="font-serif text-lg font-bold">{exam.nome}</p>
            <p className="text-sm text-[var(--dim)]">
              {exam.turma ? `Turma: ${exam.turma} · ` : ""}
              {exam.periodo ? `${exam.periodo}º período · ` : ""}
              {fmtDataBR(exam.data)} · {countQuestoes(exam)} questões
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button type="button" className={btnPrimary} onClick={() => onOpen(exam)}>
                Abrir
              </button>
              <button
                type="button"
                className={btnGhost}
                disabled={duplicate.isPending}
                onClick={() => duplicate.mutate(exam.id)}
              >
                Duplicar
              </button>
              {confirmDelete === exam.id ? (
                <>
                  <button
                    type="button"
                    className="rounded-lg bg-[var(--danger)] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    disabled={del.isPending}
                    onClick={() => del.mutate(exam.id)}
                  >
                    Confirmar exclusão
                  </button>
                  <button type="button" className={btnGhost} onClick={() => setConfirmDelete(null)}>
                    Cancelar
                  </button>
                </>
              ) : (
                <button type="button" className={btnGhost} onClick={() => setConfirmDelete(exam.id)}>
                  Excluir
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
