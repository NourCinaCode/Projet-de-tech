import { Injectable, WritableSignal, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { QuizService } from './quiz.service'; // fourni par le membre 1 (adapter le chemin)
import { TimerService } from './timer.service';
import {
  DetailReponse, EtatSegment, Jokers, ParametresSession, QuestionSession, Quiz, ResultatQuiz,
} from '../models/quiz.model';
import {
  BONUS_TEMPS_SECONDES, CLE_DERNIER_RESULTAT, JOKERS_INITIAUX, PARAMS_DEFAUT, POINTS_BASE,
  POINTS_MAX_PAR_QUESTION, attribuerBadges, calculerPoints, calculerSerieMax, cleSession,
  estCorrecte, preparerQuestions,
} from '../utils/session.utils';

interface SnapshotSession {
  version: 1;
  quizId: number;
  params: ParametresSession;
  seed: number;
  index: number;
  reponses: (number | null)[];
  verrouillees: boolean[];
  marquees: boolean[];
  points: number[];
  temps: number[];
  cinquanteUtilise: boolean[];
  elimines: number[][];
  serie: number;
  jokers: Jokers;
  chronoTotal: number;
  chronoRestant: number;
}

const somme = (t: readonly number[]) => t.reduce((a, b) => a + b, 0);

/**
 * « Store » de la session de quiz (état + règles métier).
 * Le composant reste fin : il ne fait qu'afficher et relayer les événements.
 * À fournir au niveau du composant : providers: [TimerService, QuizSessionService]
 */
@Injectable()
export class QuizSessionService {
  private readonly timer = inject(TimerService);
  private readonly quizService = inject(QuizService);
  private readonly router = inject(Router);

  // --- État
  readonly quiz = signal<Quiz | null>(null);
  readonly params = signal<ParametresSession>(PARAMS_DEFAUT);
  readonly questions = signal<QuestionSession[]>([]);
  readonly index = signal(0);
  readonly reponses = signal<(number | null)[]>([]);
  readonly verrouillees = signal<boolean[]>([]);
  readonly marquees = signal<boolean[]>([]);
  readonly points = signal<number[]>([]);
  readonly temps = signal<number[]>([]);
  readonly cinquanteUtilise = signal<boolean[]>([]);
  readonly elimines = signal<number[][]>([]);
  readonly serie = signal(0);
  readonly jokers = signal<Jokers>({ ...JOKERS_INITIAUX });
  readonly sorties = signal(0);
  readonly termine = signal(false);
  readonly tempsEcoule = signal(false); // temps global écoulé : on attend le clic « Voir les résultats »

  private seed = 0;
  private dehors = false; // fenêtre quittée
  private bloqueJusqua = 0; // garde-fou anti clic « de retour de fenêtre »
  private debutQuestion = Date.now();
  private jokersInitiaux: Jokers = { ...JOKERS_INITIAUX };

  // --- Dérivés
  readonly estExamen = computed(() => this.params().mode === 'examen');
  readonly total = computed(() => this.questions().length);
  readonly question = computed(() => this.questions()[this.index()] ?? null);
  readonly estDerniere = computed(() => this.index() === this.total() - 1);
  readonly choix = computed(() => this.reponses()[this.index()] ?? null);
  readonly verrouillee = computed(() => this.verrouillees()[this.index()] ?? false);
  readonly marqueeCourante = computed(() => this.marquees()[this.index()] ?? false);
  readonly optionsEliminees = computed(() => this.elimines()[this.index()] ?? []);
  readonly correctionVisible = computed(() => !this.estExamen() && this.verrouillee());
  readonly estCorrect = computed(
    () => this.correctionVisible() && this.choix() === this.question()?.indexBonneReponse
  );
  readonly pointsQuestion = computed(() => this.points()[this.index()] ?? 0);
  readonly pointsTotal = computed(() => somme(this.points()));
  readonly nbRepondues = computed(() => this.reponses().filter(r => r !== null).length);
  readonly nbSansReponse = computed(() => this.total() - this.nbRepondues());
  readonly nbMarquees = computed(() => this.marquees().filter(Boolean).length);

  readonly etatsSegments = computed<EtatSegment[]>(() =>
    this.questions().map((q, i) => {
      const rep = this.reponses()[i];
      if (!this.estExamen() && this.verrouillees()[i]) {
        return rep === null ? 'ignoree' : rep === q.indexBonneReponse ? 'correcte' : 'incorrecte';
      }
      if (this.marquees()[i]) return 'marquee';
      return rep !== null ? 'repondue' : 'vide';
    })
  );

  readonly peutCinquante = computed(() => {
    const q = this.question();
    return !this.estExamen() && !!q && q.options.length >= 3 && this.jokers().cinquante > 0
      && !this.verrouillee() && !(this.cinquanteUtilise()[this.index()]);
  });
  readonly peutPasser = computed(() => !this.estExamen() && this.jokers().passer > 0 && !this.verrouillee());
  readonly peutTemps = computed(() => !this.estExamen() && this.jokers().temps > 0 && !this.termine() && !this.tempsEcoule());

  // --- Initialisation / reprise
  initialiser(quizId: number, params: ParametresSession, forcerNouveau = false): boolean {
    const quiz = this.quizService.getQuizById(quizId);
    if (!quiz || !quiz.questions.length) return false;
    this.quiz.set(quiz);

    if (!forcerNouveau) {
      const snap = this.lireSnapshot(quizId);
      if (snap && this.restaurer(quiz, snap)) return true;
    }
    this.supprimerSnapshot(quizId);
    return this.demarrerNouvelle(quiz, params);
  }

  private demarrerNouvelle(quiz: Quiz, params: ParametresSession): boolean {
    this.seed = Math.floor(Math.random() * 0xffffffff);
    const qs = preparerQuestions(quiz, params, this.seed);
    if (!qs.length) return false;
    this.appliquerEtatVide(qs, params);
    const duree = params.chrono === 'question'
      ? params.secondesParQuestion
      : Math.max(10, Math.round(quiz.dureeSecondes * (qs.length / quiz.questions.length)));
    this.timer.demarrer(duree, () => this.surTempsEcoule());
    this.debutQuestion = Date.now();
    this.sauvegarder();
    return true;
  }

  private restaurer(quiz: Quiz, s: SnapshotSession): boolean {
    if (s.version !== 1) return false;
    const qs = preparerQuestions(quiz, s.params, s.seed);
    if (!qs.length || s.reponses.length !== qs.length) return false;
    this.seed = s.seed;
    this.appliquerEtatVide(qs, s.params);
    this.index.set(Math.min(Math.max(s.index, 0), qs.length - 1));
    this.reponses.set(s.reponses);
    this.verrouillees.set(s.verrouillees);
    this.marquees.set(s.marquees);
    this.points.set(s.points);
    this.temps.set(s.temps);
    this.cinquanteUtilise.set(s.cinquanteUtilise);
    this.elimines.set(s.elimines);
    this.serie.set(s.serie);
    this.jokers.set(s.jokers);
    this.timer.demarrer(s.chronoTotal, () => this.surTempsEcoule(), s.chronoRestant);
    if (s.params.chrono === 'question' && s.verrouillees[this.index()]) this.timer.arreter();
    this.debutQuestion = Date.now();
    return true;
  }

  private appliquerEtatVide(qs: QuestionSession[], params: ParametresSession): void {
    const n = qs.length;
    this.params.set(params);
    this.questions.set(qs);
    this.index.set(0);
    this.reponses.set(Array<number | null>(n).fill(null));
    this.verrouillees.set(Array<boolean>(n).fill(false));
    this.marquees.set(Array<boolean>(n).fill(false));
    this.points.set(Array<number>(n).fill(0));
    this.temps.set(Array<number>(n).fill(0));
    this.cinquanteUtilise.set(Array<boolean>(n).fill(false));
    this.elimines.set(Array.from({ length: n }, () => [] as number[]));
    this.serie.set(0);
    this.sorties.set(0);
    this.termine.set(false);
    this.tempsEcoule.set(false);
    this.jokersInitiaux = params.mode === 'examen' ? { cinquante: 0, passer: 0, temps: 0 } : { ...JOKERS_INITIAUX };
    this.jokers.set({ ...this.jokersInitiaux });
  }

  // --- Actions
  choisir(i: number): void {
    const q = this.question();
    if (!q || this.bloque() || this.timer.enPause() || this.verrouillee()) return;
    if (i < 0 || i >= q.options.length || this.optionsEliminees().includes(i)) return;
    // En examen, recliquer sur la réponse choisie la désélectionne
    this.majTab(this.reponses, this.index(), this.estExamen() && this.choix() === i ? null : i);
    this.sauvegarder();
  }

  valider(): void {
    if (this.estExamen() || this.verrouillee() || this.choix() === null || this.timer.enPause() || this.bloque()) return;
    this.verrouillerCourante();
  }

  suivant(): void {
    if (this.bloque() || this.timer.enPause()) return;
    if (!this.estExamen() && !this.verrouillee()) return;
    if (this.estDerniere()) {
      if (!this.estExamen()) this.terminer();
      return;
    }
    this.aller(this.index() + 1);
  }

  precedent(): void {
    if (this.estExamen()) this.aller(this.index() - 1);
  }

  aller(i: number): void {
    if (this.bloque() || this.timer.enPause() || i < 0 || i >= this.total() || i === this.index()) return;
    if (!this.estExamen() && (i !== this.index() + 1 || !this.verrouillee())) return;
    if (this.estExamen()) this.cumulerTemps();
    this.index.set(i);
    this.debutQuestion = Date.now();
    if (this.params().chrono === 'question') {
      this.timer.demarrer(this.params().secondesParQuestion, () => this.surTempsEcoule());
    }
    this.sauvegarder();
  }

  basculerMarque(): void {
    if (this.bloque()) return;
    this.majTab(this.marquees, this.index(), !this.marqueeCourante());
    this.sauvegarder();
  }

  // --- Jokers (entraînement uniquement)
  cinquante(): void {
    const q = this.question();
    if (!q || this.bloque() || !this.peutCinquante()) return;
    const i = this.index();
    const mauvaises = q.options
      .map((_, k) => k)
      .filter(k => k !== q.indexBonneReponse && !this.optionsEliminees().includes(k))
      .sort(() => Math.random() - 0.5);
    const aSupprimer = mauvaises.slice(0, Math.min(2, mauvaises.length - 1));
    this.majTab(this.elimines, i, [...this.optionsEliminees(), ...aSupprimer]);
    if (this.choix() !== null && aSupprimer.includes(this.choix()!)) this.majTab(this.reponses, i, null);
    this.majTab(this.cinquanteUtilise, i, true);
    this.jokers.update(j => ({ ...j, cinquante: j.cinquante - 1 }));
    this.sauvegarder();
  }

  tempsBonus(): void {
    if (this.bloque() || !this.peutTemps()) return;
    this.timer.ajouter(BONUS_TEMPS_SECONDES);
    this.jokers.update(j => ({ ...j, temps: j.temps - 1 }));
    this.sauvegarder();
  }

  passer(): void {
    if (this.bloque() || !this.peutPasser()) return;
    this.jokers.update(j => ({ ...j, passer: j.passer - 1 }));
    this.majTab(this.reponses, this.index(), null);
    this.verrouillerCourante();
    this.suivant();
  }

  // --- Pause (entraînement) et anti-triche (examen)
  pause(): void {
    if (this.estExamen() || this.termine() || !this.timer.actif()) return;
    if (!this.verrouillee()) this.cumulerTemps();
    this.timer.pause();
  }

  reprendre(): void {
    if (!this.timer.enPause()) return;
    this.timer.reprendre();
    this.debutQuestion = Date.now();
  }

  /**
   * L'étudiant quitte la fenêtre/onglet : on passe directement à la question suivante (sans pause).
   * - Entraînement : si la question n'était pas encore validée, elle compte comme sans réponse (0 pt).
   *   Sur la dernière question, le quiz se termine.
   * - Examen : on passe à la question suivante (sauf sur la dernière). Le chrono continue.
   */
  quitterFenetre(): void {
    if (this.dehors || this.termine() || this.tempsEcoule()) return;
    this.dehors = true;
    this.sorties.update(n => n + 1);

    if (this.estExamen()) {
      if (!this.estDerniere()) this.aller(this.index() + 1);
      return;
    }
    if (!this.verrouillee()) {
      this.majTab(this.reponses, this.index(), null);
      this.verrouillerCourante();
    }
    if (this.estDerniere()) this.terminer();
    else this.aller(this.index() + 1);
  }

  /** Retour dans la fenêtre : on ignore les clics/touches pendant 0,7 s (le clic de retour ne doit rien valider) */
  revenirFenetre(): void {
    if (!this.dehors) return;
    this.dehors = false;
    this.bloqueJusqua = Date.now() + 700;
  }

  abandonner(): void {
    const q = this.quiz();
    this.termine.set(true);
    this.timer.arreter();
    if (q) this.supprimerSnapshot(q.id);
    this.router.navigate(['/catalogue']);
  }

  // --- Fin
  terminer(): void {
    const quiz = this.quiz();
    if (!quiz || this.termine()) return;
    if (this.estExamen()) this.cumulerTemps();
    else if (!this.verrouillee()) this.verrouillerCourante();
    this.termine.set(true);
    this.timer.arreter();

    const resultat = this.construireResultat(quiz);
    try {
      sessionStorage.setItem(CLE_DERNIER_RESULTAT, JSON.stringify(resultat));
    } catch { /* stockage indisponible : le state de navigation suffit */ }
    this.supprimerSnapshot(quiz.id);
    this.router.navigate(['/resultats'], { state: { resultat } });
  }

  sauvegarder(): void {
    const quiz = this.quiz();
    if (!quiz || this.termine()) return;
    const snap: SnapshotSession = {
      version: 1,
      quizId: quiz.id,
      params: this.params(),
      seed: this.seed,
      index: this.index(),
      reponses: this.reponses(),
      verrouillees: this.verrouillees(),
      marquees: this.marquees(),
      points: this.points(),
      temps: this.temps(),
      cinquanteUtilise: this.cinquanteUtilise(),
      elimines: this.elimines(),
      serie: this.serie(),
      jokers: this.jokers(),
      chronoTotal: this.timer.total(),
      chronoRestant: this.timer.tempsRestant(),
    };
    try {
      sessionStorage.setItem(cleSession(quiz.id), JSON.stringify(snap));
    } catch { /* ignoré */ }
  }

  // --- Interne
  private verrouillerCourante(): void {
    const q = this.question();
    if (!q || this.verrouillee()) return;
    const i = this.index();
    const rep = this.reponses()[i];
    const t = this.cumulerTemps();
    const correct = rep !== null && rep === q.indexBonneReponse;
    const pts = calculerPoints({
      correct,
      ratioTemps: 1 - t / this.tempsReference(),
      serie: this.serie(),
      cinquante: this.cinquanteUtilise()[i],
    });
    this.serie.update(s => (correct ? s + 1 : 0));
    this.majTab(this.points, i, pts);
    this.majTab(this.verrouillees, i, true);
    if (this.params().chrono === 'question') this.timer.arreter();
    this.sauvegarder();
  }

  private surTempsEcoule(): void {
    if (this.params().chrono === 'global') {
      // Pas de saut brutal vers les résultats : on affiche d'abord « Temps écoulé »
      this.timer.arreter();
      this.tempsEcoule.set(true);
    } else if (!this.verrouillee()) {
      this.verrouillerCourante(); // la réponse sélectionnée (ou aucune) est validée
    }
  }

  private bloque(): boolean {
    return this.termine() || this.tempsEcoule() || Date.now() < this.bloqueJusqua;
  }

  private tempsReference(): number {
    const p = this.params();
    return p.chrono === 'question' ? p.secondesParQuestion : Math.max(this.timer.total() / Math.max(this.total(), 1), 1);
  }

  private cumulerTemps(): number {
    const now = Date.now();
    const i = this.index();
    const cumul = (this.temps()[i] ?? 0) + (now - this.debutQuestion) / 1000;
    this.majTab(this.temps, i, cumul);
    this.debutQuestion = now;
    return cumul;
  }

  private construireResultat(quiz: Quiz): ResultatQuiz {
    const examen = this.estExamen();
    const reps = this.reponses();
    const details: DetailReponse[] = this.questions().map((q, i) => {
      const ok = estCorrecte({ indexChoisi: reps[i], indexBonneReponse: q.indexBonneReponse });
      return {
        questionId: q.id,
        texte: q.texte,
        options: q.options,
        indexBonneReponse: q.indexBonneReponse,
        indexChoisi: reps[i],
        explication: q.explication,
        tempsSecondes: Math.round((this.temps()[i] ?? 0) * 10) / 10,
        points: examen ? (ok ? POINTS_BASE : 0) : this.points()[i] ?? 0,
        marquee: this.marquees()[i],
        jokerCinquante: this.cinquanteUtilise()[i],
      };
    });
    const score = details.filter(estCorrecte).length;
    const serieMax = calculerSerieMax(details);
    const j = this.jokers(), ini = this.jokersInitiaux;
    const jokersUtilises = (ini.cinquante - j.cinquante) + (ini.passer - j.passer) + (ini.temps - j.temps);
    const repondues = details.filter(d => d.indexChoisi !== null);
    const tempsMoyen = repondues.length ? somme(repondues.map(d => d.tempsSecondes)) / repondues.length : 0;
    const mode = this.params().mode;

    return {
      quizId: quiz.id,
      titre: quiz.titre,
      score,
      total: details.length,
      points: somme(details.map(d => d.points)),
      pointsMax: details.length * (examen ? POINTS_BASE : POINTS_MAX_PAR_QUESTION),
      serieMax,
      dureeUtilisee: Math.round(somme(this.temps())),
      date: new Date().toISOString(),
      mode,
      params: this.params(),
      jokersUtilises,
      sortiesOnglet: this.sorties(),
      badges: attribuerBadges({ score, total: details.length, serieMax, jokersUtilises, mode, tempsMoyen }),
      details,
    };
  }

  private lireSnapshot(quizId: number): SnapshotSession | null {
    try {
      const brut = sessionStorage.getItem(cleSession(quizId));
      return brut ? (JSON.parse(brut) as SnapshotSession) : null;
    } catch {
      return null;
    }
  }

  private supprimerSnapshot(quizId: number): void {
    try { sessionStorage.removeItem(cleSession(quizId)); } catch { /* ignoré */ }
  }

  private majTab<T>(s: WritableSignal<T[]>, i: number, v: T): void {
    s.update(a => {
      const c = [...a];
      c[i] = v;
      return c;
    });
  }
}
