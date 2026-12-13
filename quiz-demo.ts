import { Injectable } from '@angular/core';
import { Quiz } from '../models/quiz.model';

// Quiz de démonstration pour tester la partie membre 2 sans attendre le membre 1.
export const DEMO_QUIZ: Quiz = {
  id: 1,
  titre: 'Angular : les bases',
  categorie: 'Web',
  dureeSecondes: 120,
  questions: [
    { id: 1, texte: 'Quel décorateur déclare un composant ?', options: ['@Component', '@Injectable', '@NgModule', '@Directive'], indexBonneReponse: 0, explication: '@Component associe une classe à un template et à des styles.' },
    { id: 2, texte: 'Quelle fonction crée un état réactif ?', options: ['observable()', 'signal()', 'subject()', 'state()'], indexBonneReponse: 1, explication: 'signal() crée un Signal inscriptible lu avec mySignal().' },
    { id: 3, texte: 'Quelle syntaxe affiche un bloc conditionnel (Angular 17) ?', options: ['*ngIf', '@if', '[if]', '{{ if }}'], indexBonneReponse: 1 },
    { id: 4, texte: 'Quel service permet de naviguer par code ?', options: ['HttpClient', 'FormBuilder', 'Router', 'ActivatedRoute'], indexBonneReponse: 2 },
    { id: 5, texte: 'Quelle classe gère un tableau dynamique de contrôles de formulaire ?', options: ['FormGroup', 'FormArray', 'FormControl', 'NgForm'], indexBonneReponse: 1, explication: 'FormArray est utilisé pour les listes dynamiques (ex. questions d\'un quiz).' },
  ],
};

/** À copier dans services/quiz.service.ts le temps des tests (le membre 1 fournira la vraie version). */
@Injectable({ providedIn: 'root' })
export class QuizService {
  getQuizById(id: number): Quiz | undefined {
    return id === DEMO_QUIZ.id ? DEMO_QUIZ : undefined;
  }
}
