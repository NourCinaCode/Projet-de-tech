import {
  Badge, DetailReponse, Jokers, ModeChrono, ModeQuiz,
  ParametresSession, Quiz, QuestionSession,
} from '../models/quiz.model';

export const CLE_DERNIER_RESULTAT = 'quizmaster:dernierResultat';
export const cleSession = (quizId: number) => `quizmaster:session:${quizId}`;

// Barème
export const POINTS_BASE = 100;
export const BONUS_VITESSE_MAX = 50;
export const BONUS_SERIE = 10;
export const SERIE_MAX_BONUS = 5;
export const POINTS_MAX_PAR_QUESTION = POINTS_BASE + BONUS_VITESSE_MAX + BONUS_SERIE * SERIE_MAX_BONUS;
export const BONUS_TEMPS_SECONDES = 15;
export const JOKERS_INITIAUX: Jokers = { cinquante: 2, passer: 1, temps: 1 };

export const PARAMS_DEFAUT: ParametresSession = {
  mode: 'entrainement',
  chrono: 'global',
  secondesParQuestion: 30,
  melangerQuestions: false,
  melangerOptions: true,
  questionIds: null,
};

const borner = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

interface ParamLike { get(nom: string): string | null; }

/** Lit les paramètres depuis l'URL : ?mode=examen&chrono=question&spq=20&mq=1&mo=0&ids=1,4 */
export function lireParametres(q: ParamLike): ParametresSession {
  const mode: ModeQuiz = q.get('mode') === 'examen' ? 'examen' : 'entrainement';
  // Le chrono par question n'a de sens qu'en entraînement
  const chrono: ModeChrono = mode === 'entrainement' && q.get('chrono') === 'question' ? 'question' : 'global';
  const spq = borner(Math.round(Number(q.get('spq')) || PARAMS_DEFAUT.secondesParQuestion), 5, 300);
  const ids = (q.get('ids') ?? '')
    .split(',')
    .filter(s => s.trim() !== '')
    .map(Number)
    .filter(Number.isFinite);
  return {
    mode,
    chrono,
    secondesParQuestion: spq,
    melangerQuestions: q.get('mq') === '1',
    melangerOptions: q.get('mo') !== '0',
    questionIds: ids.length ? ids : null,
  };
}

export function parametresVersQuery(p: ParametresSession): Record<string, string> {
  const q: Record<string, string> = {
    mode: p.mode,
    chrono: p.chrono,
    spq: String(p.secondesParQuestion),
    mq: p.melangerQuestions ? '1' : '0',
    mo: p.melangerOptions ? '1' : '0',
  };
  if (p.questionIds?.length) q['ids'] = p.questionIds.join(',');
  return q;
}

// --- Aléatoire reproductible (mulberry32) : permet de reprendre une session après rechargement
export function creerRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function melanger<T>(tab: readonly T[], rng: () => number): T[] {
  const c = [...tab];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}

export function preparerQuestions(quiz: Quiz, params: ParametresSession, seed: number): QuestionSession[] {
  const rng = creerRng(seed);
  let base = quiz.questions;
  if (params.questionIds) base = base.filter(q => params.questionIds!.includes(q.id));
  if (params.melangerQuestions) base = melanger(base, rng);
  return base.map(q => {
    if (!params.melangerOptions) return { ...q };
    const ordre = melanger(q.options.map((_, i) => i), rng);
    return {
      id: q.id,
      texte: q.texte,
      options: ordre.map(i => q.options[i]),
      indexBonneReponse: ordre.indexOf(q.indexBonneReponse),
      explication: q.explication,
    };
  });
}

// --- Score
export function calculerPoints(p: { correct: boolean; ratioTemps: number; serie: number; cinquante: boolean }): number {
  if (!p.correct) return 0;
  const bonusVitesse = Math.round(BONUS_VITESSE_MAX * borner(p.ratioTemps, 0, 1));
  const bonusSerie = BONUS_SERIE * Math.min(p.serie, SERIE_MAX_BONUS);
  const brut = POINTS_BASE + bonusVitesse + bonusSerie;
  return p.cinquante ? Math.round(brut / 2) : brut;
}

type Choix = Pick<DetailReponse, 'indexChoisi' | 'indexBonneReponse'>;
export const estCorrecte = (d: Choix) => d.indexChoisi !== null && d.indexChoisi === d.indexBonneReponse;

export function calculerSerieMax(details: readonly Choix[]): number {
  let max = 0, cur = 0;
  for (const d of details) {
    cur = estCorrecte(d) ? cur + 1 : 0;
    max = Math.max(max, cur);
  }
  return max;
}

export function attribuerBadges(r: {
  score: number; total: number; serieMax: number; jokersUtilises: number; mode: ModeQuiz; tempsMoyen: number;
}): Badge[] {
  const pct = r.total ? r.score / r.total : 0;
  const b: Badge[] = [];
  if (r.total > 0 && r.score === r.total) b.push({ code: 'parfait', icone: '🏆', libelle: 'Sans faute' });
  if (r.serieMax >= 5) b.push({ code: 'serie', icone: '🔥', libelle: `Série de ${r.serieMax}` });
  if (r.mode === 'entrainement' && pct >= 0.8 && r.jokersUtilises === 0)
    b.push({ code: 'sans-joker', icone: '🧠', libelle: 'Sans joker' });
  if (pct >= 0.6 && r.tempsMoyen > 0 && r.tempsMoyen <= 8)
    b.push({ code: 'eclair', icone: '⚡', libelle: 'Éclair' });
  if (r.mode === 'examen' && pct >= 0.8) b.push({ code: 'examen', icone: '🎓', libelle: 'Mention examen' });
  if (r.total >= 10) b.push({ code: 'marathon', icone: '🏃', libelle: 'Marathon' });
  return b;
}

export function formaterDuree(secondes: number): string {
  const t = Math.round(secondes);
  const m = Math.floor(t / 60);
  const s = t % 60;
  return m > 0 ? `${m} min ${s.toString().padStart(2, '0')} s` : `${s} s`;
}
