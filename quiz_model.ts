// À partager avec le membre 1 (QuizService) et le membre 3 (Historique)
export interface Question {
  id: number;
  texte: string;
  options: string[];
  indexBonneReponse: number;
}

export interface Quiz {
  id: number;
  titre: string;
  categorie?: string;
  dureeSecondes: number; // durée totale du quiz
  questions: Question[];
}

export interface DetailReponse {
  texte: string;
  options: string[];
  indexBonneReponse: number;
  indexChoisi: number | null; // null = sans réponse
}

export interface ResultatQuiz {
  quizId: number;
  titre: string;
  score: number;
  total: number;
  dureeUtilisee: number; // en secondes
  date: string; // ISO
  details: DetailReponse[];
}
