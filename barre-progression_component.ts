import { Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-barre-progression',
  standalone: true,
  template: `
    <div class="libelle">Question {{ courant() }} / {{ total() }}</div>
    <div class="piste" role="progressbar" [attr.aria-valuenow]="pourcentage()"
         aria-valuemin="0" aria-valuemax="100">
      <div class="rempli" [style.width.%]="pourcentage()"></div>
    </div>
  `,
  styles: [`
    .libelle { font-size: .85rem; margin-bottom: .25rem; opacity: .8; }
    .piste { height: 10px; background: #e5e7eb; border-radius: 999px; overflow: hidden; }
    .rempli { height: 100%; background: #4f46e5; transition: width .3s ease; }
  `],
})
export class BarreProgressionComponent {
  courant = input.required<number>();
  total = input.required<number>();
  pourcentage = computed(() =>
    this.total() ? Math.round((this.courant() / this.total()) * 100) : 0
  );
}
