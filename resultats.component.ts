import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DetailReponse, ResultatQuiz } from '../models/quiz.model';
import {
  CLE_DERNIER_RESULTAT, estCorrecte, formaterDuree, parametresVersQuery,
} from '../utils/session.utils';

type Filtre = 'toutes' | 'erreurs' | 'correctes' | 'sans-reponse' | 'marquees';

@Component({
  selector: 'app-resultats',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (resultat; as r) {
      @if (celebration) {
        <div class="confetti" aria-hidden="true">
          @for (c of confettis; track $index) {
            <span [style.left.%]="c.gauche" [style.animationDelay.s]="c.delai"
                  [style.animationDuration.s]="c.duree" [style.background]="c.couleur"></span>
          }
        </div>
      }

      <section class="hero">
        <div class="donut">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle class="fond" cx="60" cy="60" r="54" />
            <circle class="arc" cx="60" cy="60" r="54" transform="rotate(-90 60 60)"
                    [style.stroke]="couleur" [attr.stroke-dasharray]="circ" [attr.stroke-dashoffset]="decalage" />
          </svg>
          <div class="centre"><strong>{{ r.score }}/{{ r.total }}</strong><span>{{ pourcentage }} %</span></div>
        </div>
        <div class="texte">
          <h2>{{ message }}</h2>
          <p class="sous">{{ r.titre }} · {{ r.mode === 'examen' ? '🎓 Examen' : '🏋️ Entraînement' }}</p>
          <p class="points">⭐ {{ r.points }} / {{ r.pointsMax }} pts</p>
          @if (r.badges.length) {
            <div class="badges">
              @for (b of r.badges; track b.code) { <span class="chip">{{ b.icone }} {{ b.libelle }}</span> }
            </div>
          }
        </div>
      </section>

      <section class="stats">
        <div><span>⏱ Durée</span><b>{{ formaterDuree(r.dureeUtilisee) }}</b></div>
        <div><span>⚡ Moyenne / question</span><b>{{ tempsMoyen }} s</b></div>
        <div><span>🔥 Meilleure série</span><b>{{ r.serieMax }}</b></div>
        @if (r.mode === 'entrainement') { <div><span>🧰 Jokers utilisés</span><b>{{ r.jokersUtilises }}</b></div> }
        @if (r.mode === 'examen' && r.sortiesOnglet > 0) { <div><span>👀 Sorties d'onglet</span><b>{{ r.sortiesOnglet }}</b></div> }
      </section>

      <div class="actions">
        <a class="btn" [routerLink]="['/quiz', r.quizId]" [queryParams]="requeteRejouer">🔁 Rejouer</a>
        @if (erreursIds.length) {
          <a class="btn" [routerLink]="['/quiz', r.quizId]" [queryParams]="requeteErreurs">🎯 Refaire les erreurs ({{ erreursIds.length }})</a>
        }
        <button type="button" class="btn sec" (click)="partager()">{{ copie() ? '✅ Copié !' : '📤 Partager' }}</button>
        <a class="btn sec" routerLink="/catalogue">📚 Catalogue</a>
      </div>

      <h3>Temps par question</h3>
      <div class="barres" role="img" aria-label="Temps passé par question">
        @for (d of r.details; track $index) {
          <div class="barre" [attr.data-etat]="etat(d)" [style.height.%]="hauteur(d)"
               [title]="'Q' + ($index + 1) + ' : ' + d.tempsSecondes + ' s'"></div>
        }
      </div>

      <h3>Correction détaillée</h3>
      <div class="filtres" role="tablist">
        @for (f of filtres; track f.code) {
          <button type="button" role="tab" [attr.aria-selected]="filtre() === f.code"
                  [class.actif]="filtre() === f.code" (click)="filtre.set(f.code)">
            {{ f.libelle }} ({{ compte(f.code) }})
          </button>
        }
      </div>

      @for (item of detailsFiltres(); track item.i) {
        <article class="detail" [attr.data-etat]="etat(item.d)">
          <header>
            <strong>{{ item.i + 1 }}. {{ item.d.texte }}</strong>
            <span class="meta">
              @if (item.d.marquee) { 🚩 }
              @if (item.d.jokerCinquante) { 🎯 }
              {{ item.d.tempsSecondes }} s · {{ item.d.points }} pts
            </span>
          </header>
          <ul>
            @for (o of item.d.options; track $index) {
              <li [class.juste]="$index === item.d.indexBonneReponse"
                  [class.faux]="$index === item.d.indexChoisi && $index !== item.d.indexBonneReponse">
                {{ $index === item.d.indexBonneReponse ? '✓' : $index === item.d.indexChoisi ? '✗' : '•' }} {{ o }}
              </li>
            }
          </ul>
          @if (item.d.indexChoisi === null) { <p class="note">Sans réponse</p> }
          @if (item.d.explication) { <p class="explication">💡 {{ item.d.explication }}</p> }
        </article>
      } @empty {
        <p class="vide">Aucune question dans cette catégorie.</p>
      }
    } @else {
      <p class="vide">Aucun résultat disponible. <a routerLink="/catalogue">Retour au catalogue</a></p>
    }
  `,
  styles: [`
    :host { --qm-primaire: #4f46e5; --qm-carte: #eef2ff; --qm-texte: #111827; --qm-bord: #d1d5db;
      display: block; max-width: 720px; margin: 0 auto; padding: 1rem; color: var(--qm-texte); position: relative; }
    @media (prefers-color-scheme: dark) { :host { --qm-carte: #1e1b4b; --qm-texte: #f3f4f6; --qm-bord: #4b5563; } }
    .hero { display: flex; gap: 1.2rem; align-items: center; padding: 1.2rem; border-radius: 18px; background: var(--qm-carte); flex-wrap: wrap; }
    .donut { position: relative; width: 140px; height: 140px; flex: none; }
    .donut svg { width: 100%; height: 100%; }
    .donut .fond { fill: none; stroke: rgba(128, 128, 128, .25); stroke-width: 10; }
    .donut .arc { fill: none; stroke-width: 10; stroke-linecap: round; transition: stroke-dashoffset 1s ease; }
    .centre { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; }
    .centre strong { font-size: 1.6rem; }
    .texte h2 { margin: 0 0 .2rem; }
    .sous, .points { margin: .15rem 0; opacity: .85; }
    .badges { display: flex; gap: .4rem; flex-wrap: wrap; margin-top: .5rem; }
    .chip { padding: .25rem .6rem; border-radius: 999px; background: #fef3c7; color: #78350f; font-size: .8rem; font-weight: 600; }
    .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: .6rem; margin: 1rem 0; }
    .stats div { padding: .7rem; border: 1px solid var(--qm-bord); border-radius: 12px; display: grid; gap: .2rem; }
    .stats span { font-size: .75rem; opacity: .75; }
    .actions { display: flex; gap: .5rem; flex-wrap: wrap; }
    .btn { padding: .6rem 1.1rem; border-radius: 10px; background: var(--qm-primaire); color: #fff; text-decoration: none;
      border: 2px solid var(--qm-primaire); font-size: .95rem; cursor: pointer; }
    .btn.sec { background: transparent; color: var(--qm-primaire); }
    h3 { margin: 1.5rem 0 .6rem; }
    .barres { display: flex; align-items: flex-end; gap: 4px; height: 90px; padding: .4rem; border: 1px solid var(--qm-bord); border-radius: 12px; }
    .barre { flex: 1; min-height: 4px; border-radius: 4px 4px 0 0; background: #9ca3af; }
    .barre[data-etat='correcte'] { background: #16a34a; }
    .barre[data-etat='incorrecte'] { background: #dc2626; }
    .filtres { display: flex; gap: .4rem; flex-wrap: wrap; margin-bottom: .6rem; }
    .filtres button { padding: .35rem .8rem; border-radius: 999px; border: 1px solid var(--qm-bord); background: transparent; color: inherit; cursor: pointer; font-size: .85rem; }
    .filtres button.actif { background: var(--qm-primaire); border-color: var(--qm-primaire); color: #fff; }
    .detail { margin: .6rem 0; padding: .8rem 1rem; border-inline-start: 5px solid #9ca3af; border-radius: 10px; background: rgba(128, 128, 128, .08); }
    .detail[data-etat='correcte'] { border-color: #16a34a; }
    .detail[data-etat='incorrecte'] { border-color: #dc2626; }
    .detail header { display: flex; justify-content: space-between; gap: .6rem; flex-wrap: wrap; }
    .meta { font-size: .8rem; opacity: .75; }
    .detail ul { list-style: none; padding: 0; margin: .5rem 0 0; display: grid; gap: .25rem; }
    .detail li { padding: .25rem .5rem; border-radius: 6px; }
    .detail li.juste { background: #dcfce7; color: #14532d; font-weight: 600; }
    .detail li.faux { background: #fee2e2; color: #7f1d1d; }
    .note { font-size: .85rem; opacity: .75; margin: .4rem 0 0; }
    .explication { font-size: .9rem; margin: .5rem 0 0; }
    .vide { text-align: center; opacity: .75; padding: 1rem; }
    .confetti { position: fixed; inset: 0; pointer-events: none; overflow: hidden; z-index: 40; }
    .confetti span { position: absolute; top: -12px; width: 8px; height: 14px; opacity: .9; animation: chute linear forwards; }
    @keyframes chute { to { transform: translateY(105vh) rotate(540deg); opacity: .8; } }
    @media (prefers-reduced-motion: reduce) { .confetti { display: none; } .donut .arc { transition: none; } }
  `],
})
export class ResultatsComponent {
  readonly resultat: ResultatQuiz | null = this.charger();
  readonly circ = 2 * Math.PI * 54;
  readonly filtre = signal<Filtre>('toutes');
  readonly copie = signal(false);
  readonly formaterDuree = formaterDuree;

  readonly filtres: { code: Filtre; libelle: string }[] = [
    { code: 'toutes', libelle: 'Toutes' },
    { code: 'erreurs', libelle: 'Erreurs' },
    { code: 'correctes', libelle: 'Correctes' },
    { code: 'sans-reponse', libelle: 'Sans réponse' },
    { code: 'marquees', libelle: 'Marquées' },
  ];

  readonly pourcentage = this.resultat?.total ? Math.round((this.resultat.score / this.resultat.total) * 100) : 0;
  readonly decalage = this.circ * (1 - this.pourcentage / 100);
  readonly couleur = this.pourcentage >= 75 ? '#16a34a' : this.pourcentage >= 50 ? '#f59e0b' : '#dc2626';
  readonly celebration = this.pourcentage >= 80;
  readonly confettis = Array.from({ length: 36 }, (_, i) => ({
    gauche: Math.round(Math.random() * 100),
    delai: Math.round(Math.random() * 20) / 10,
    duree: 2.5 + Math.round(Math.random() * 20) / 10,
    couleur: ['#4f46e5', '#16a34a', '#f59e0b', '#dc2626', '#06b6d4'][i % 5],
  }));

  readonly erreursIds = (this.resultat?.details ?? []).filter(d => !estCorrecte(d)).map(d => d.questionId);
  readonly requeteRejouer = this.resultat ? { ...parametresVersQuery({ ...this.resultat.params, questionIds: null }), nouveau: '1' } : {};
  readonly requeteErreurs = this.resultat
    ? { ...parametresVersQuery({ ...this.resultat.params, questionIds: this.erreursIds }), nouveau: '1' }
    : {};

  readonly tempsMoyen = (() => {
    const rep = (this.resultat?.details ?? []).filter(d => d.indexChoisi !== null);
    return rep.length ? Math.round((rep.reduce((a, d) => a + d.tempsSecondes, 0) / rep.length) * 10) / 10 : 0;
  })();
  private readonly tempsMax = Math.max(...(this.resultat?.details ?? []).map(d => d.tempsSecondes), 1);

  readonly detailsFiltres = computed(() =>
    (this.resultat?.details ?? [])
      .map((d, i) => ({ d, i }))
      .filter(({ d }) => this.correspond(d, this.filtre()))
  );

  get message(): string {
    const p = this.pourcentage;
    if (p === 100) return '🏆 Parfait !';
    if (p >= 80) return '🎉 Excellent travail !';
    if (p >= 50) return '👍 Bien joué, continuez !';
    return '💪 Courage, réessayez !';
  }

  etat(d: DetailReponse): 'correcte' | 'incorrecte' | 'ignoree' {
    return d.indexChoisi === null ? 'ignoree' : estCorrecte(d) ? 'correcte' : 'incorrecte';
  }

  hauteur(d: DetailReponse): number {
    return Math.max((d.tempsSecondes / this.tempsMax) * 100, 5);
  }

  compte(f: Filtre): number {
    return (this.resultat?.details ?? []).filter(d => this.correspond(d, f)).length;
  }

  async partager(): Promise<void> {
    const r = this.resultat;
    if (!r) return;
    const texte = `🎯 QuizMaster · ${r.titre}\nScore : ${r.score}/${r.total} (${this.pourcentage} %) · ${r.points} pts`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'QuizMaster', text: texte });
      } else {
        await navigator.clipboard.writeText(texte);
        this.copie.set(true);
        setTimeout(() => this.copie.set(false), 2000);
      }
    } catch { /* partage annulé */ }
  }

  private correspond(d: DetailReponse, f: Filtre): boolean {
    switch (f) {
      case 'erreurs': return d.indexChoisi !== null && !estCorrecte(d);
      case 'correctes': return estCorrecte(d);
      case 'sans-reponse': return d.indexChoisi === null;
      case 'marquees': return d.marquee;
      default: return true;
    }
  }

  private charger(): ResultatQuiz | null {
    const nav = (history.state as { resultat?: ResultatQuiz } | null)?.resultat;
    if (nav) return nav;
    try {
      const brut = sessionStorage.getItem(CLE_DERNIER_RESULTAT);
      return brut ? (JSON.parse(brut) as ResultatQuiz) : null;
    } catch {
      return null;
    }
  }
}
