
export interface Question {
  text: string;
  answer: string;
  category: string;
  points: number;
  hint: string;
}

export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';

export interface GameState {
  playerName: string;
  avatarUrl?: string;
  score: number;
  streak: number;
  difficulty: Difficulty;
  answeredIndices: {
    EASY: number[];
    MEDIUM: number[];
    HARD: number[];
  };
  hintsRemaining: number;
  currentQuestionIndex: number;
  isPaused: boolean;
  gameComplete: boolean;
  accuracy: number;
  totalCorrect: number;
  totalAnswered: number;
  powerUpActive: 'DOUBLE' | 'FREEZE' | 'BOOST' | null;
  powerUpTime: number;
  volume: number;
  isMuted: boolean;
}
