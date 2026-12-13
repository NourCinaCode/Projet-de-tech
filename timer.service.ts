import { Injectable, OnDestroy, computed, signal } from '@angular/core';

export type EtatTimer = 'arrete' | 'actif' | 'pause';
export type NiveauTimer = 'normal' | 'attention' | 'critique';

/**
 * Chrono basé sur des Signals.
 * - Calcul sur l'horloge (Date.now) : pas de dérive, même si l'onglet est en arrière-plan.
 * - Pause / reprise, ajout de temps (joker), restauration après rechargement.
 * À fournir au niveau du composant : providers: [TimerService]
 */
@Injectable()
export class TimerService implements OnDestroy {
  private readonly _total = signal(0);
  private readonly _restant = signal(0);
  private readonly _etat = signal<EtatTimer>('arrete');
  private handle: ReturnType<typeof setInterval> | null = null;
  private fin = 0; // timestamp (ms) de fin prévue
  private onFin: (() => void) | null = null;

  readonly total = this._total.asReadonly();
  readonly tempsRestant = this._restant.asReadonly();
  readonly etat = this._etat.asReadonly();
  readonly actif = computed(() => this._etat() === 'actif');
  readonly enPause = computed(() => this._etat() === 'pause');
  readonly tempsEcoule = computed(() => Math.max(this._total() - this._restant(), 0));
  readonly ratio = computed(() => (this._total() ? this._restant() / this._total() : 0));
  readonly niveau = computed<NiveauTimer>(() => {
    if (this._etat() === 'arrete') return 'normal';
    if (this._restant() <= 10 || this.ratio() <= 0.1) return 'critique';
    if (this.ratio() <= 0.25) return 'attention';
    return 'normal';
  });
  readonly formate = computed(() => {
    const s = this._restant();
    const p = (n: number) => n.toString().padStart(2, '0');
    return `${p(Math.floor(s / 60))}:${p(s % 60)}`;
  });

  demarrer(secondes: number, onFin?: () => void, restant: number = secondes): void {
    this.nettoyer();
    this._total.set(secondes);
    this._restant.set(restant);
    this.onFin = onFin ?? null;
    this.lancer(restant * 1000);
  }

  pause(): void {
    if (this._etat() !== 'actif') return;
    const reste = this.calculerReste();
    this.nettoyer();
    this._restant.set(reste);
    this._etat.set('pause');
  }

  reprendre(): void {
    if (this._etat() !== 'pause') return;
    this.lancer(this._restant() * 1000);
  }

  /** Ajoute du temps (joker « +15 s ») */
  ajouter(secondes: number): void {
    this._total.update(t => t + secondes);
    this._restant.update(r => r + secondes);
    if (this._etat() === 'actif') this.fin += secondes * 1000;
  }

  arreter(): void {
    this.nettoyer();
    this._etat.set('arrete');
  }

  ngOnDestroy(): void {
    this.arreter();
  }

  private lancer(ms: number): void {
    this.fin = Date.now() + ms;
    this._etat.set('actif');
    this.handle = setInterval(() => this.tick(), 250);
  }

  private calculerReste(): number {
    return Math.max(Math.ceil((this.fin - Date.now()) / 1000), 0);
  }

  private tick(): void {
    const reste = this.calculerReste();
    if (reste !== this._restant()) this._restant.set(reste);
    if (reste === 0) {
      const cb = this.onFin;
      this.arreter();
      cb?.();
    }
  }

  private nettoyer(): void {
    if (this.handle) {
      clearInterval(this.handle);
      this.handle = null;
    }
  }
}
