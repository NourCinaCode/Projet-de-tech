import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { EtatSegment } from '../models/quiz.model';

const LIBELLES: Record<EtatSegment, string> = {
  vide: 'sans réponse',
  repondue: 'répondue',
  marquee: 'marquée',
  correcte: 'correcte',
  incorrecte: 'incorrecte',
  ignoree: 'passée',
};

/** Barre segmentée : un segment par question, colorée selon son état, cliquable en mode examen. */
@Component({
  selector: 'app-barre-progression',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="entete">
      <span>Question {{ courant() }} / {{ total() }}</span>
      <span class="pct">{{ pourcentage() }} %</span>
    </div>
    <div class="segments" role="list">
      @for (etat of segments(); track $index) {
        <button type="button" class="seg" role="listitem"
                [attr.data-etat]="etat"
                [class.courant]="$index + 1 === courant()"
                [attr.aria-current]="$index + 1 === courant() ? 'step' : null"
                [attr.aria-label]="'Question ' + ($index + 1) + ' : ' + libelle(etat)"
                [disabled]="!navigable()"
                (click)="aller.emit($index)"></button>
      }
    </div>
  `,
  styles: [`
    :host { display: block; margin: .75rem 0; }
    .entete { display: flex; justify-content: space-between; font-size: .85rem; opacity: .8; margin-bottom: .35rem; }
    .segments { display: flex; gap: 3px; }
    .seg { flex: 1; height: 10px; min-width: 4px; border: 0; padding: 0; border-radius: 4px;
      background: var(--qm-piste, #d1d5db); transition: background .25s, transform .15s; }
    .seg:not(:disabled) { cursor: pointer; }
    .seg:not(:disabled):hover { transform: scaleY(1.5); }
    .seg[data-etat='repondue'] { background: #6366f1; }
    .seg[data-etat='marquee'] { background: #f59e0b; }
    .seg[data-etat='correcte'] { background: #16a34a; }
    .seg[data-etat='incorrecte'] { background: #dc2626; }
    .seg[data-etat='ignoree'] { background: #9ca3af; }
    .seg.courant { outline: 2px solid var(--qm-primaire, #4f46e5); outline-offset: 2px; }
  `],
})
export class BarreProgressionComponent {
  courant = input.required<number>(); // 1..total
  total = input.required<number>();
  etats = input<EtatSegment[]>([]);
  navigable = input(false);
  aller = output<number>(); // index 0-based

  segments = computed<EtatSegment[]>(() =>
    Array.from({ length: this.total() }, (_, i) => this.etats()[i] ?? 'vide')
  );
  pourcentage = computed(() => (this.total() ? Math.round((this.courant() / this.total()) * 100) : 0));

  libelle(e: EtatSegment): string {
    return LIBELLES[e];
  }
}
