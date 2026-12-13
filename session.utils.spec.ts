import { Quiz } from '../models/quiz.model';
import {
  PARAMS_DEFAUT, attribuerBadges, calculerPoints, calculerSerieMax, lireParametres,
  melanger, creerRng, preparerQuestions,
} from './session.utils';

const quiz: Quiz = {
  id: 1, titre: 'Test', dureeSecondes: 60,
  questions: [
    { id: 1, texte: 'Q1', options: ['a', 'b', 'c', 'd'], indexBonneReponse: 2 },
    { id: 2, texte: 'Q2', options: ['w', 'x', 'y', 'z'], indexBonneReponse: 0 },
    { id: 3, texte: 'Q3', options: ['1', '2', '3', '4'], indexBonneReponse: 3 },
  ],
};

describe('session.utils', () => {
  it('mélange de façon reproductible avec la même graine', () => {
    expect(melanger([1, 2, 3, 4, 5], creerRng(42))).toEqual(melanger([1, 2, 3, 4, 5], creerRng(42)));
  });

  it('conserve la bonne réponse après mélange des options', () => {
    for (let seed = 0; seed < 50; seed++) {
      const qs = preparerQuestions(quiz, { ...PARAMS_DEFAUT, melangerOptions: true }, seed);
      qs.forEach((q, k) => {
        const orig = quiz.questions[k];
        expect(q.options[q.indexBonneReponse]).toBe(orig.options[orig.indexBonneReponse]);
      });
    }
  });

  it('filtre les questions par identifiants', () => {
    const qs = preparerQuestions(quiz, { ...PARAMS_DEFAUT, questionIds: [2, 3] }, 1);
    expect(qs.map(q => q.id)).toEqual([2, 3]);
  });

  it('calcule les points (vitesse, série, 50/50)', () => {
    expect(calculerPoints({ correct: false, ratioTemps: 1, serie: 3, cinquante: false })).toBe(0);
    expect(calculerPoints({ correct: true, ratioTemps: 1, serie: 0, cinquante: false })).toBe(150);
    expect(calculerPoints({ correct: true, ratioTemps: 0, serie: 3, cinquante: false })).toBe(130);
    expect(calculerPoints({ correct: true, ratioTemps: 0, serie: 0, cinquante: true })).toBe(50);
  });

  it('calcule la meilleure série', () => {
    const d = (c: number | null) => ({ indexChoisi: c, indexBonneReponse: 1 });
    expect(calculerSerieMax([d(1), d(1), d(0), d(1), d(1), d(1), d(null)])).toBe(3);
  });

  it('attribue les badges', () => {
    const codes = attribuerBadges({ score: 5, total: 5, serieMax: 5, jokersUtilises: 0, mode: 'entrainement', tempsMoyen: 4 })
      .map(b => b.code);
    expect(codes).toEqual(['parfait', 'serie', 'sans-joker', 'eclair']);
  });

  it('lit les paramètres de l\'URL', () => {
    const q = new URLSearchParams('mode=examen&chrono=question&ids=1,4&mq=1');
    const p = lireParametres(q);
    expect(p.mode).toBe('examen');
    expect(p.chrono).toBe('global'); // forcé en examen
    expect(p.questionIds).toEqual([1, 4]);
    expect(p.melangerQuestions).toBeTrue();
  });
});
