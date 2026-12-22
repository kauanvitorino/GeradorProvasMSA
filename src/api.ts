// Versão GitHub Pages: sem servidor. Banco de questões e provas salvas
// ficam no aparelho de quem usa (localStorage), semeados na primeira abertura
// com as 78 questões de redação própria + índice de tópicos do MSA e os 317
// exercícios importados do Caderno de Exercícios v2.4 (gabarito a conferir).
import { SEED } from "./seed-data";
import { CADERNO_317 } from "./caderno-seed";
import { normalizarQuestaoLayout } from "./questao-layout";

export type ImagemQuestao = {
  arquivo: string;
  largura: number;
  altura: number;
  alt: number | null;
};
export type Question = {
  id: string;
  periodo: number;
  fase: number;
  item: string;
  titulo_topico: string;
  pagina_ref: number;
  tipo:
    | "multipla_escolha"
    | "verdadeiro_falso"
    | "completar"
    | "dissertativa"
    | "pratica_pauta"
    | "pratica_oral"
    | "pesquisa";
  dificuldade: "facil" | "media" | "dificil";
  enunciado: string;
  alternativas: string[] | null;
  resposta: string;
  explicacao_curta: string;
  conferir_gabarito: boolean;
  modulo: "msa" | "instrutor" | "caderno";
  tema: string;
  fonte: string;
  nivel: number;
  imagens: ImagemQuestao[];
};
export type Topic = { periodo: number; fase: number; item: string; titulo: string; pagina: number };
export type Exam = {
  id: number;
  nome: string;
  turma: string;
  periodo: number | null;
  data: string | null;
  config: string;
  questoes: string;
  updated_at: string;
};
export type State = { questions: Question[]; topics: Topic[]; exams: Exam[] };
type StoredState = State & { seedFlags?: string[] };
export type QuestionIn = Omit<Question, "id"> & { id: string | null };
export type ExamIn = {
  id: number | null;
  nome: string;
  turma: string;
  periodo: number | null;
  data: string | null;
  config: string;
  questoes: string;
};

const KEY = "gerador-provas-msa-v1";

function seedQuestions(): Question[] {
  const seed = SEED as unknown as {
    questoes: Array<Omit<Question, "modulo" | "tema" | "fonte" | "nivel" | "imagens">>;
  };
  return seed.questoes.map((q) => ({
    ...q,
    modulo: "msa" as const,
    tema: "",
    fonte: "",
    nivel: 1,
    imagens: [],
  }));
}

function cadernoQuestions(): Question[] {
  return CADERNO_317 as unknown as Question[];
}

function seedState(): StoredState {
  const seed = SEED as unknown as { topicos: Topic[] };
  return {
    questions: [...seedQuestions(), ...cadernoQuestions()],
    topics: seed.topicos,
    exams: [],
    seedFlags: ["caderno-317"],
  };
}

// Questões gravadas por versões anteriores podem não ter nivel/imagens;
// as importadas antes da correção de layout (parênteses achatados,
// alternativas-imagem sem marcador) são normalizadas sem tocar no gabarito.
function normalize(q: Question): Question {
  return normalizarQuestaoLayout({
    ...q,
    nivel: typeof q.nivel === "number" ? q.nivel : 1,
    imagens: Array.isArray(q.imagens) ? q.imagens : [],
  });
}

function load(): StoredState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredState;
      if (Array.isArray(parsed.questions) && Array.isArray(parsed.topics) && Array.isArray(parsed.exams)) {
        parsed.questions = parsed.questions.map(normalize);
        // Importa os 317 uma única vez (flag): quem já usava o site ganha o
        // banco novo sem perder edições/provas; excluir depois não ressuscita.
        if (!parsed.seedFlags?.includes("caderno-317")) {
          const existentes = new Set(parsed.questions.map((q) => q.id));
          parsed.questions.push(...cadernoQuestions().filter((q) => !existentes.has(q.id)));
          parsed.seedFlags = [...(parsed.seedFlags ?? []), "caderno-317"];
          save(parsed);
        }
        return parsed;
      }
    }
  } catch {
    // armazenamento indisponível/corrompido: volta ao banco inicial
  }
  const state = seedState();
  save(state);
  return state;
}

function save(state: StoredState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // sem espaço/permissão: a sessão continua em memória
  }
}

let cache: StoredState | null = null;
function db(): StoredState {
  if (!cache) cache = load();
  return cache;
}

export const api = {
  async getState(_args: Record<string, never>): Promise<State> {
    const s = db();
    return {
      questions: [...s.questions].sort(
        (a, b) => a.periodo - b.periodo || a.fase - b.fase || a.item.localeCompare(b.item) || a.id.localeCompare(b.id),
      ),
      topics: [...s.topics].sort((a, b) => a.fase - b.fase || a.item.localeCompare(b.item)),
      exams: [...s.exams].sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    };
  },
  async saveQuestion(args: QuestionIn): Promise<{ id: string }> {
    const s = db();
    const values = { ...args, alternativas: args.tipo === "multipla_escolha" ? args.alternativas : null };
    if (args.id) {
      const i = s.questions.findIndex((q) => q.id === args.id);
      if (i < 0) throw new Error("Questão não encontrada para editar.");
      s.questions[i] = { ...values, id: args.id };
      save(s);
      return { id: args.id };
    }
    const id = `q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    s.questions.push({ ...values, id });
    save(s);
    return { id };
  },
  async deleteQuestion(args: { id: string }): Promise<{ ok: boolean }> {
    const s = db();
    s.questions = s.questions.filter((q) => q.id !== args.id);
    save(s);
    return { ok: true };
  },
  async saveExam(args: ExamIn): Promise<{ id: number }> {
    const s = db();
    const now = new Date().toISOString();
    if (args.id) {
      const i = s.exams.findIndex((e) => e.id === args.id);
      if (i < 0) throw new Error("Prova não encontrada para atualizar.");
      s.exams[i] = { ...args, id: args.id, updated_at: now };
      save(s);
      return { id: args.id };
    }
    const id = s.exams.reduce((m, e) => Math.max(m, e.id), 0) + 1;
    s.exams.push({ ...args, id, updated_at: now });
    save(s);
    return { id };
  },
  async duplicateExam(args: { id: number }): Promise<{ id: number }> {
    const s = db();
    const orig = s.exams.find((e) => e.id === args.id);
    if (!orig) throw new Error("Prova não encontrada para duplicar.");
    const id = s.exams.reduce((m, e) => Math.max(m, e.id), 0) + 1;
    s.exams.push({
      ...orig,
      id,
      nome: `${orig.nome} (cópia)`.slice(0, 160),
      updated_at: new Date().toISOString(),
    });
    save(s);
    return { id };
  },
  async deleteExam(args: { id: number }): Promise<{ ok: boolean }> {
    const s = db();
    s.exams = s.exams.filter((e) => e.id !== args.id);
    save(s);
    return { ok: true };
  },
};
