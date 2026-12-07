import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ResultatQuiz } from '../models/quiz.model';

@Component({
  selector: 'app-resultats',
  standalone: true,
  imports: [RouterLink],
  template: `
    @if (resultat; as r) {
      <section class="carte">
        <h2>Résultats : {{ r.titre }}</h2>
        <div class="score">{{ r.score }} / {{ r.total }}</div>
        <div class="pct" [class.bon]="pourcentage >= 50">{{ pourcentage }} %</div>
        <p class="message">{{ message }}</p>
        <p class="temps">Temps utilisé : {{ formaterTemps(r.dureeUtilisee) }}</p>

        <div class="actions">
          <a class="btn" [routerLink]="['/quiz', r.quizId]">🔁 Rejouer</a>
          <a class="btn secondaire" routerLink="/catalogue">📚 Catalogue</a>
        </div>
      </section>

      <h3>Correction détaillée</h3>
      @for (d of r.details; track $index) {
        <article class="detail" [class.juste]="d.indexChoisi === d.indexBonneReponse">
          <strong>{{ $index + 1 }}. {{ d.texte }}</strong>
          <p>
            Votre réponse :
            <span class="rep">{{ d.indexChoisi === null ? 'Sans réponse' : d.options[d.indexChoisi] }}</span>
          </p>
          @if (d.indexChoisi !== d.indexBonneReponse) {
            <p>Bonne réponse : <span class="bonne">{{ d.options[d.indexBonneReponse] }}</span></p>
          }
        </article>
      }
    } @else {
      <p>Aucun résultat disponible. <a routerLink="/catalogue">Retour au catalogue</a></p>
    }
  `,
  styles: [`
    :host { display: block; max-width: 640px; margin: 0 auto; padding: 1rem; }
    .carte { text-align: center; padding: 1.5rem; border-radius: 14px; background: #eef2ff; color: #111; }
    .score { font-size: 3rem; font-weight: 800; }
    .pct { font-size: 1.4rem; color: #dc2626; }
    .pct.bon { color: #16a34a; }
    .actions { display: flex; gap: .6rem; justify-content: center; margin-top: 1rem; }
    .btn { padding: .6rem 1.2rem; border-radius: 10px; background: #4f46e5; color: #fff; text-decoration: none; }
    .btn.secondaire { background: #fff; color: #4f46e5; border: 2px solid #4f46e5; }
    .detail { margin: .6rem 0; padding: .8rem 1rem; border-inline-start: 5px solid #dc2626; background: #fef2f2; color: #111; border-radius: 8px; }
    .detail.juste { border-color: #16a34a; background: #f0fdf4; }
    .bonne { color: #16a34a; font-weight: 700; }
    .rep { font-weight: 600; }
  `],
})
export class ResultatsComponent {
  private readonly router = inject(Router);

  readonly resultat: ResultatQuiz | null = this.charger();

  get pourcentage(): number {
    const r = this.resultat;
    return r && r.total ? Math.round((r.score / r.total) * 100) : 0;
  }

  get message(): string {
    const p = this.pourcentage;
    if (p === 100) return '🏆 Parfait !';
    if (p >= 75) return '🎉 Excellent travail !';
    if (p >= 50) return '👍 Bien, continuez !';
    return '💪 Courage, réessayez !';
  }

  formaterTemps(s: number): string {
    return `${Math.floor(s / 60)} min ${s % 60} s`;
  }

  private charger(): ResultatQuiz | null {
    const depuisNav = (history.state as { resultat?: ResultatQuiz } | null)?.resultat;
    if (depuisNav) return depuisNav;
    const brut = sessionStorage.getItem('quizmaster:dernierResultat');
    return brut ? (JSON.parse(brut) as ResultatQuiz) : null;
  }
}
