import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { TimerService } from './timer.service';

describe('TimerService', () => {
  let timer: TimerService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [TimerService] });
    timer = TestBed.inject(TimerService);
  });

  it('décompte puis appelle onFin une seule fois', fakeAsync(() => {
    const fin = jasmine.createSpy('fin');
    timer.demarrer(3, fin);
    tick(1000);
    expect(timer.tempsRestant()).toBe(2);
    tick(2000);
    expect(timer.tempsRestant()).toBe(0);
    expect(fin).toHaveBeenCalledTimes(1);
    expect(timer.etat()).toBe('arrete');
  }));

  it('met en pause et reprend sans perdre de temps', fakeAsync(() => {
    timer.demarrer(10);
    tick(3000);
    timer.pause();
    tick(5000);
    expect(timer.tempsRestant()).toBe(7);
    timer.reprendre();
    tick(2000);
    expect(timer.tempsRestant()).toBe(5);
    timer.arreter();
  }));

  it('ajoute du temps', fakeAsync(() => {
    timer.demarrer(10);
    timer.ajouter(15);
    expect(timer.tempsRestant()).toBe(25);
    expect(timer.total()).toBe(25);
    timer.arreter();
  }));

  it('passe en niveau critique sous 10 secondes', fakeAsync(() => {
    timer.demarrer(60);
    tick(51000);
    expect(timer.niveau()).toBe('critique');
    timer.arreter();
  }));
});
