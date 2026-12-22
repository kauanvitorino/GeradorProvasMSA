// Versão GitHub Pages: sem servidor. Banco de questões e provas salvas
// ficam no aparelho de quem usa (localStorage), semeados na primeira abertura
// com as 78 questões de redação própria + índice de tópicos do MSA.
import { SEED } from "./seed-data";

export type Question = {
  id: string;
  periodo: number;
  fase: number;
  item: string;
  titulo_topico: string;
  pagina_ref: number;
  tipo: "multipla_escolha" | "verdadeiro_falso" | "completar" | "dissertativa" | "pratica_pauta";
  dificuldade: "facil" | "media" | "dificil";
  enunciado: string;
  alternativas: string[] | null;
  resposta: string;
  explicacao_curta: string;
  conferir_gabarito: boolean;
  modulo: "msa" | "instrutor";
  tema: string;
  fonte: string;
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

function seedState(): State {
  const seed = SEED as unknown as {
    questoes: Array<Omit<Question, "modulo" | "tema" | "fonte">>;
    topicos: Topic[];
  };
  return {
    questions: seed.questoes.map((q) => ({ ...q, modulo: "msa" as const, tema: "", fonte: "" })),
    topics: seed.topicos,
    exams: [],
  };
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as State;
      if (Array.isArray(parsed.questions) && Array.isArray(parsed.topics) && Array.isArray(parsed.exams)) {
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

function save(state: State) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // sem espaço/permissão: a sessão continua em memória
  }
}

let cache: State | null = null;
function db(): State {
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
