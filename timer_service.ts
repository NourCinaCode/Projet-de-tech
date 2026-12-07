import { Injectable, OnDestroy, computed, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class TimerService implements OnDestroy {
  private readonly _total = signal(0);
  private readonly _restant = signal(0);
  private readonly _actif = signal(false);
  private handle: ReturnType<typeof setInterval> | null = null;
  private onFin: (() => void) | null = null;

  readonly tempsRestant = this._restant.asReadonly();
  readonly actif = this._actif.asReadonly();
  readonly tempsEcoule = computed(() => this._total() - this._restant());
  readonly pourcentage = computed(() =>
    this._total() ? (this._restant() / this._total()) * 100 : 0
  );
  readonly urgence = computed(() => this._actif() && this._restant() <= 10);
  readonly formate = computed(() => {
    const s = this._restant();
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
  });

  demarrer(secondes: number, onFin?: () => void): void {
    this.arreter();
    this._total.set(secondes);
    this._restant.set(secondes);
    this._actif.set(true);
    this.onFin = onFin ?? null;
    this.handle = setInterval(() => {
      const r = Math.max(this._restant() - 1, 0);
      this._restant.set(r);
      if (r === 0) {
        const cb = this.onFin;
        this.arreter();
        cb?.();
      }
    }, 1000);
  }

  arreter(): void {
    if (this.handle) {
      clearInterval(this.handle);
      this.handle = null;
    }
    this._actif.set(false);
  }

  ngOnDestroy(): void {
    this.arreter();
  }
}
