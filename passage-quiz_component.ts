import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { BarreProgressionComponent } from '../barre-progression/barre-progression.component';
import { TimerService } from '../services/timer.service';
import { QuizService } from '../services/quiz.service'; // fourni par le membre 1
import { DetailReponse, Quiz, ResultatQuiz } from '../models/quiz.model';

@Component({
  selector: 'app-passage-quiz',
  standalone: true,
  imports: [BarreProgressionComponent],
  template: `
    @if (quiz(); as q) {
      <header class="entete">
        <h2>{{ q.titre }}</h2>
        <div class="chrono" [class.urgence]="timer.urgence()">⏱ {{ timer.formate() }}</div>
      </header>

      <app-barre-progression [courant]="index() + 1" [total]="total()" />

      @if (question(); as qu) {
        <h3 class="enonce">{{ qu.texte }}</h3>

        <div class="options">
          @for (opt of qu.options; track $index) {
            <button type="button" class="option" [class]="'option ' + classeOption($index)"
                    [disabled]="valide()" (click)="choisir($index)">
              <span class="lettre">{{ lettres[$index] }}</span> {{ opt }}
            </button>
          }
        </div>

        @if (valide()) {
          <p class="feedback" [class.ok]="selection() === qu.indexBonneReponse">
            {{ selection() === qu.indexBonneReponse
                ? '✅ Bonne réponse !'
                : '❌ Mauvaise réponse. Bonne réponse : ' + qu.options[qu.indexBonneReponse] }}
          </p>
        }

        <div class="actions">
          @if (!valide()) {
            <button type="button" class="primaire" [disabled]="selection() === null"
                    (click)="valider()">Valider</button>
          } @else {
            <button type="button" class="primaire" (click)="suivant()">
              {{ estDerniere() ? 'Voir les résultats' : 'Question suivante' }}
            </button>
          }
        </div>
      }
    }
  `,
  styles: [`
    :host { display: block; max-width: 640px; margin: 0 auto; padding: 1rem; }
    .entete { display: flex; justify-content: space-between; align-items: center; }
    .chrono { font-weight: 700; font-variant-numeric: tabular-nums; }
    .chrono.urgence { color: #dc2626; animation: pulse 1s infinite; }
    @keyframes pulse { 50% { opacity: .5; } }
    .enonce { margin: 1.25rem 0 .75rem; }
    .options { display: grid; gap: .6rem; }
    .option { text-align: start; padding: .75rem 1rem; border: 2px solid #d1d5db;
      border-radius: 10px; background: #fff; color: #111; cursor: pointer; font-size: 1rem; }
    .option:hover:not(:disabled) { border-color: #4f46e5; }
    .option.selectionne { border-color: #4f46e5; background: #eef2ff; }
    .option.correcte { border-color: #16a34a; background: #dcfce7; }
    .option.incorrecte { border-color: #dc2626; background: #fee2e2; }
    .lettre { display: inline-block; width: 1.6rem; font-weight: 700; }
    .feedback { margin-top: 1rem; font-weight: 600; color: #dc2626; }
    .feedback.ok { color: #16a34a; }
    .actions { margin-top: 1.25rem; }
    .primaire { padding: .7rem 1.4rem; border: 0; border-radius: 10px; background: #4f46e5;
      color: #fff; font-size: 1rem; cursor: pointer; }
    .primaire:disabled { opacity: .5; cursor: not-allowed; }
  `],
})
export class PassageQuizComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly quizService = inject(QuizService);
  readonly timer = inject(TimerService);

  readonly lettres = ['A', 'B', 'C', 'D', 'E', 'F'];

  readonly quiz = signal<Quiz | null>(null);
  readonly index = signal(0);
  readonly selection = signal<number | null>(null);
  readonly valide = signal(false);
  private readonly reponses = signal<(number | null)[]>([]);
  private termine = false;

  readonly question = computed(() => this.quiz()?.questions[this.index()] ?? null);
  readonly total = computed(() => this.quiz()?.questions.length ?? 0);
  readonly estDerniere = computed(() => this.index() === this.total() - 1);

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    const q = this.quizService.getQuizById(id);
    if (!q || !q.questions.length) {
      this.router.navigate(['/catalogue']);
      return;
    }
    this.quiz.set(q);
    this.reponses.set(Array(q.questions.length).fill(null));
    this.timer.demarrer(q.dureeSecondes, () => this.terminer());
  }

  ngOnDestroy(): void {
    this.timer.arreter();
  }

  choisir(i: number): void {
    if (!this.valide()) this.selection.set(i);
  }

  valider(): void {
    const choix = this.selection();
    if (choix === null || this.valide()) return;
    this.valide.set(true);
    this.reponses.update(r => {
      const copie = [...r];
      copie[this.index()] = choix;
      return copie;
    });
  }

  suivant(): void {
    if (this.estDerniere()) {
      this.terminer();
      return;
    }
    this.index.update(i => i + 1);
    this.selection.set(null);
    this.valide.set(false);
  }

  classeOption(i: number): string {
    const q = this.question();
    if (!q) return '';
    if (!this.valide()) return this.selection() === i ? 'selectionne' : '';
    if (i === q.indexBonneReponse) return 'correcte';
    if (i === this.selection()) return 'incorrecte';
    return '';
  }

  /** Fin du quiz (dernière question ou temps écoulé) : calcul du score et redirection */
  private terminer(): void {
    const q = this.quiz();
    if (this.termine || !q) return;
    this.termine = true;
    this.timer.arreter();

    // Temps écoulé : on garde un choix fait mais non validé
    const reps = [...this.reponses()];
    if (!this.valide() && this.selection() !== null) reps[this.index()] = this.selection();

    const details: DetailReponse[] = q.questions.map((qu, i) => ({
      texte: qu.texte,
      options: qu.options,
      indexBonneReponse: qu.indexBonneReponse,
      indexChoisi: reps[i],
    }));
    const score = details.filter(d => d.indexChoisi === d.indexBonneReponse).length;

    const resultat: ResultatQuiz = {
      quizId: q.id,
      titre: q.titre,
      score,
      total: q.questions.length,
      dureeUtilisee: this.timer.tempsEcoule(),
      date: new Date().toISOString(),
      details,
    };
    sessionStorage.setItem('quizmaster:dernierResultat', JSON.stringify(resultat));
    this.router.navigate(['/resultats'], { state: { resultat } });
  }
}
