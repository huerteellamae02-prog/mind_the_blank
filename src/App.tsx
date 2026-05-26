/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * MIND THE BLANK - SURVEYOR PROTOCOL (WEB EDITION)
 * -----------------------------------------------
 * This application is built using React 18 + Vite + Tailwind CSS.
 * 
 * NOTE FOR KIVY (PYTHON) INTEGRATION:
 * While this is a web-based implementation, the logic (GameState, Sync Protocols) 
 * is designed to be easily ported to Kivy's Python framework and KV language.
 * The Flexbox/Grid layouts in this edition map directly to Kivy's FloatLayout 
 * and GridLayout architectures for seamless mobile transition.
 */

import { useState, useEffect, useRef, useMemo, ChangeEvent } from 'react';
import { motion, AnimatePresence, useAnimation } from 'motion/react';
import { 
  Trophy, 
  Settings, 
  Play, 
  Pause, 
  LifeBuoy, 
  Zap, 
  User, 
  Award, 
  Clock, 
  CheckCircle2, 
  XCircle,
  ChevronRight,
  RotateCcw,
  Home,
  Sparkles,
  Flame,
  Target,
  ImagePlus,
  Volume2,
  VolumeX,
  Music
} from 'lucide-react';
import { Difficulty, GameState, Question } from './types';
import { EASY_QUESTIONS, MEDIUM_QUESTIONS, HARD_QUESTIONS } from './constants';
import { sounds } from './lib/sounds';

const QUESTIONS: Record<Difficulty, Question[]> = {
  EASY: EASY_QUESTIONS,
  MEDIUM: MEDIUM_QUESTIONS,
  HARD: HARD_QUESTIONS,
};

const TOTAL_QUESTIONS = Object.values(QUESTIONS).flat().length;

const DIFFICULTY_CONFIG = {
  EASY: { time: 25, label: 'Easy', color: 'text-accent', bg: 'bg-accent', penalty: 2 },
  MEDIUM: { time: 15, label: 'Medium', color: 'text-warning', bg: 'bg-warning', penalty: 10 },
  HARD: { time: 8, label: 'Hard', color: 'text-danger', bg: 'bg-danger', penalty: 25 },
};

// --- Interactive Game-Feel Components ---

const Particle = ({ color }: { color: string, key?: any }) => {
  const angle = Math.random() * Math.PI * 2;
  const distance = Math.random() * 180 + 70;
  const size = Math.random() * 8 + 4;
  return (
    <motion.div
      initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
      animate={{ 
        x: Math.cos(angle) * distance, 
        y: Math.sin(angle) * distance, 
        opacity: 0,
        scale: 0,
        rotate: 360
      }}
      transition={{ duration: 1, ease: "easeOut" }}
      className={`absolute rounded-full ${color} shadow-[0_0_20px_currentColor] blur-[1px]`}
      style={{ width: size, height: size }}
    />
  );
};

const FloatingCubes = () => (
  <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden" style={{ perspective: '1200px' }}>
    <div className="mesh-bg" />
    <div className="absolute inset-0 opacity-20 [mask-image:radial-gradient(ellipse_at_center,black,transparent)] bg-[url('https://www.transparenttextures.com/patterns/carbon-fibre.png')]" />
    
    {/* Depth Stars */}
    {[...Array(40)].map((_, i) => (
      <motion.div
        key={`star-${i}`}
        className="absolute w-0.5 h-0.5 bg-white rounded-full"
        style={{
          left: `${Math.random() * 100}%`,
          top: `${Math.random() * 100}%`,
        }}
        animate={{
          opacity: [0.2, 0.8, 0.2],
          scale: [1, 1.5, 1],
        }}
        transition={{
          duration: 3 + Math.random() * 5,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      />
    ))}

    {/* 3D Geometric Elements */}
    {[...Array(20)].map((_, i) => (
      <motion.div
        key={i}
        className="absolute border border-white/5 rounded-2xl backdrop-blur-[1px]"
        style={{
          width: i * 6 + 40,
          height: i * 6 + 40,
          left: `${(i * 19) % 100}%`,
          top: `${(i * 23) % 100}%`,
          boxShadow: `inset 0 0 30px rgba(46,196,182,${0.05 + (i % 5) * 0.02})`,
          background: i % 3 === 0 ? 'linear-gradient(135deg, rgba(255,255,255,0.03), transparent)' : 'transparent',
        }}
        animate={{
          rotateX: [0, 180, 360],
          rotateY: [0, 360, 0],
          rotateZ: [0, 90, 0],
          y: [0, i % 2 === 0 ? -120 : 120],
          z: [-100, 150, -100],
          opacity: [0.03, 0.12, 0.03],
          scale: [0.8, 1.1, 0.8]
        }}
        transition={{
          duration: 18 + i,
          repeat: Infinity,
          ease: "linear"
        }}
      />
    ))}
  </div>
);

const ActiveVisualizerBars = ({ colorClass = 'bg-accent' }: { colorClass?: string }) => (
  <div className="flex items-end gap-[3px] h-[18px]">
    <motion.span 
      className={`w-[3px] rounded-full ${colorClass}`} 
      animate={{ height: ["20%", "100%", "20%"] }} 
      transition={{ duration: 0.6, repeat: Infinity, ease: "easeInOut", delay: 0.1 }} 
    />
    <motion.span 
      className={`w-[3px] rounded-full ${colorClass}`} 
      animate={{ height: ["40%", "80%", "40%"] }} 
      transition={{ duration: 0.5, repeat: Infinity, ease: "easeInOut", delay: 0.2 }} 
    />
    <motion.span 
      className={`w-[3px] rounded-full ${colorClass}`} 
      animate={{ height: ["10%", "90%", "10%"] }} 
      transition={{ duration: 0.7, repeat: Infinity, ease: "easeInOut", delay: 0.3 }} 
    />
    <motion.span 
      className={`w-[3px] rounded-full ${colorClass}`} 
      animate={{ height: ["30%", "70%", "30%"] }} 
      transition={{ duration: 0.4, repeat: Infinity, ease: "easeInOut", delay: 0.4 }} 
    />
  </div>
);

const DecorBoard = () => {
  const letters = [
    ['M', 'I', 'N', 'D'],
    ['T', 'H', 'E'],
    ['B', 'L', 'A', 'N', 'K']
  ];
  return (
    <div className="glass p-6 sm:p-8 rounded-[2rem] border border-white/5 relative overflow-hidden flex flex-col items-center gap-5 bg-slate-900/40 shadow-inner">
      <div className="absolute top-0 right-0 w-32 h-32 bg-accent/5 rounded-full blur-2xl pointer-events-none animate-pulse" />
      <div className="absolute bottom-0 left-0 w-32 h-32 bg-pink-500/5 rounded-full blur-2xl pointer-events-none animate-pulse" />
      
      <div className="flex items-center gap-2">
        <Sparkles className="w-3.5 h-3.5 text-accent animate-spin-slow" />
        <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.25em]">Sync Module Active</span>
      </div>
      
      <div className="flex flex-col gap-2.5">
        {letters.map((row, rIdx) => (
          <div key={rIdx} className="flex gap-2 justify-center">
            {row.map((char, cIdx) => (
              <motion.div
                key={cIdx}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-slate-950/80 border border-white/10 flex items-center justify-center text-xs sm:text-sm font-black italic shadow-inner"
                style={{ color: '#2ec4b6' }}
                animate={{
                  borderColor: [
                    'rgba(255,255,255,0.05)',
                    char === 'M' || char === 'N' || char === 'B' ? '#2ec4b6' : '#ec4899',
                    'rgba(255,255,255,0.05)'
                  ],
                  color: [
                    '#94a3b8',
                    char === 'M' || char === 'N' || char === 'B' ? '#2ec4b6' : '#ec4899',
                    '#94a3b8'
                  ],
                  scale: [1, 1.08, 1],
                  y: [0, -2, 0]
                }}
                transition={{
                  duration: 3,
                  repeat: Infinity,
                  delay: (rIdx * 3 + cIdx) * 0.12,
                  ease: "easeInOut"
                }}
              >
                {char}
              </motion.div>
            ))}
          </div>
        ))}
      </div>
      
      <div className="flex items-center gap-3 mt-1.5 bg-black/30 px-4 py-2 rounded-full border border-white/5">
        <ActiveVisualizerBars colorClass="bg-accent" />
        <span className="text-[9px] font-black text-accent uppercase tracking-widest leading-none">Acoustic Engine Live</span>
      </div>
    </div>
  );
};

const AVATARS = [
  'Echo', 'Volt', 'Nova', 'Cortex', 'Pulse', 'Aura'
].map(name => `https://api.dicebear.com/7.x/bottts-neutral/svg?seed=${name}&backgroundColor=0f172a&eyes=glow,round,sensor&mouth=smile,square,bulge`);

export default function App() {
  const [screen, setScreen] = useState<'login' | 'instructions' | 'game' | 'complete'>('login');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [loginInput, setLoginInput] = useState('');
  const [gameState, setGameState] = useState<GameState>({
    playerName: '',
    avatarUrl: AVATARS[0],
    score: 0,
    streak: 0,
    difficulty: 'EASY',
    answeredIndices: { EASY: [], MEDIUM: [], HARD: [] },
    hintsRemaining: 5,
    currentQuestionIndex: -1,
    isPaused: false,
    gameComplete: false,
    accuracy: 0,
    totalCorrect: 0,
    totalAnswered: 0,
    powerUpActive: null,
    powerUpTime: 0,
    volume: 0.5,
    isMuted: false,
  });

  const [selectedDifficulty, setSelectedDifficulty] = useState<Difficulty>('EASY');
  const [bgmStyle, setBgmStyle] = useState<string>(sounds.getBGMStyle());


  const fileInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    sounds.setVolume(gameState.volume);
    sounds.updateBGMVolume(gameState.volume);
  }, [gameState.volume]);

  useEffect(() => {
    sounds.setMuted(gameState.isMuted);
  }, [gameState.isMuted]);

  useEffect(() => {
    sounds.setBGMStyle(bgmStyle as any);
  }, [bgmStyle]);
  
  const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        alert('Transmission Data Cluster too large (Max 2MB)');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setGameState(prev => ({ ...prev, avatarUrl: reader.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  const [timeLeft, setTimeLeft] = useState(15);
  const [answer, setAnswer] = useState('');
  const [message, setMessage] = useState<{ text: string; color: string } | null>(null);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | 'timeout' | null>(null);
  const [shake, setShake] = useState(false);
  const [particles, setParticles] = useState<number[]>([]);
  const [floatingScore, setFloatingScore] = useState<{ val: string; id: number } | null>(null);

  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const controls = useAnimation();

  const currentQuestion = useMemo(() => {
    if (gameState.currentQuestionIndex === -1) return null;
    return QUESTIONS[gameState.difficulty][gameState.currentQuestionIndex];
  }, [gameState.difficulty, gameState.currentQuestionIndex]);

  // Load from local storage
  useEffect(() => {
    const saved = localStorage.getItem('mind_the_blank_state');
    if (saved) {
      const parsed = JSON.parse(saved);
      setGameState(parsed);
      setLoginInput(parsed.playerName || '');
    }
  }, []);

  // Save to local storage
  useEffect(() => {
    if (gameState.playerName) {
      localStorage.setItem('mind_the_blank_state', JSON.stringify(gameState));
    }
  }, [gameState]);

  // Timer logic
  useEffect(() => {
    if (screen === 'game' && !gameState.isPaused && !gameState.gameComplete && !feedback) {
      timerRef.current = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            handleTimeOut();
            return 0;
          }
          if (prev <= 6) { // Trigger at 5, 4, 3, 2, 1
            sounds.playWarning();
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [screen, gameState.isPaused, gameState.gameComplete, feedback]);

  const handleTimeOut = () => {
    sounds.playTimeout();
    const penalty = DIFFICULTY_CONFIG[gameState.difficulty].penalty;
    setMessage({ text: `TIME OUT • -${penalty} POINTS`, color: 'text-danger' });
    setFeedback('timeout');
    setShake(true);
    setGameState(prev => ({ ...prev, score: Math.max(0, prev.score - penalty) }));
    setTimeout(() => setShake(false), 500);
    updateStats(false);
    setTimeout(nextQuestion, 2000);
  };

  const startNewGame = (name: string, difficulty: Difficulty = 'EASY') => {
    // Ensure music starts on direct user interaction
    sounds.unlock();
    sounds.playBGM();

    // Reset avatar if the name identity has changed
    const identityChanged = gameState.playerName && name !== gameState.playerName;
    
    const newState: GameState = {
      playerName: name,
      avatarUrl: identityChanged ? AVATARS[0] : (gameState.avatarUrl || AVATARS[0]),
      score: 0,
      streak: 0,
      difficulty: difficulty,
      answeredIndices: { EASY: [], MEDIUM: [], HARD: [] },
      hintsRemaining: 5,
      currentQuestionIndex: -1,
      isPaused: false,
      gameComplete: false,
      accuracy: 0,
      totalCorrect: 0,
      totalAnswered: 0,
      powerUpActive: null,
      powerUpTime: 0,
      volume: gameState.volume,
      isMuted: gameState.isMuted,
    };
    setGameState(newState);
    setScreen('instructions');
  };

  const loadNextQuestionIndex = (state: GameState) => {
    const pool = QUESTIONS[state.difficulty];
    const answered = state.answeredIndices[state.difficulty];
    for (let i = 0; i < pool.length; i++) {
      if (!answered.includes(i)) return i;
    }
    return -1;
  };

  const startQuiz = () => {
    sounds.unlock();
    sounds.playBGM();
    const qIndex = loadNextQuestionIndex(gameState);
    setGameState(prev => ({ ...prev, currentQuestionIndex: qIndex }));
    setScreen('game');
    setTimeLeft(DIFFICULTY_CONFIG[gameState.difficulty].time);
    setAnswer('');
    setMessage(null);
    setFeedback(null);
  };

  const checkAnswer = () => {
    if (feedback || !answer.trim()) return;
    
    sounds.playClick();

    const currentQ = QUESTIONS[gameState.difficulty][gameState.currentQuestionIndex];
    if (!currentQ) return;
    
    const isCorrect = answer.toLowerCase().trim() === currentQ.answer.toLowerCase();

    if (isCorrect) {
      sounds.playCorrect();
      const isCritical = Math.random() < 0.2;
      const multiplier = (Math.floor(gameState.streak / 5) + 1) * (isCritical ? 2 : 1);
      const bonus = timeLeft > 10 ? 5 : timeLeft > 5 ? 2 : 0;
      const totalPoints = (currentQ.points + bonus) * multiplier;
      
      setGameState(prev => ({
        ...prev,
        score: prev.score + totalPoints,
        streak: prev.streak + 1,
        totalCorrect: prev.totalCorrect + 1,
      }));
      setFloatingScore({ val: isCritical ? `CRITICAL +${totalPoints}` : `+${totalPoints}`, id: Date.now() });
      setMessage({ 
        text: isCritical ? "CRITICAL HIT! • SCORE DOUBLED" : `CORRECT! • ${multiplier > 1 ? `X${multiplier} BONUS ACTIVE` : 'GOOD JOB!'}`, 
        color: isCritical ? 'text-gold underline decoration-gold/40 underline-offset-4' : 'text-success' 
      });
      setFeedback('correct');
      setParticles(Array.from({ length: isCritical ? 30 : 15 }, (_, i) => Date.now() + i));
    } else {
      sounds.playWrongAnswer();
      const penalty = DIFFICULTY_CONFIG[gameState.difficulty].penalty;
      setGameState(prev => ({
        ...prev,
        streak: 0,
        score: Math.max(0, prev.score - penalty)
      }));
      setMessage({ text: `WRONG • -${penalty} POINTS • Answer: ${currentQ.answer.toUpperCase()}`, color: 'text-danger' });
      setFeedback('wrong');
      setShake(true);
      setTimeout(() => setShake(false), 500);
    }

    updateStats(isCorrect);
    setTimeout(nextQuestion, 2000);
  };

  const updateStats = (isCorrect: boolean) => {
    setGameState(prev => {
      const newAnswered = { ...prev.answeredIndices };
      newAnswered[prev.difficulty] = [...newAnswered[prev.difficulty], prev.currentQuestionIndex];
      
      const totalAnswered = prev.totalAnswered + 1;
      const totalCorrect = isCorrect ? prev.totalCorrect + 1 : prev.totalCorrect;
      
      return {
        ...prev,
        answeredIndices: newAnswered,
        totalAnswered,
        totalCorrect,
        accuracy: (totalCorrect / totalAnswered) * 100
      };
    });
  };

  useEffect(() => {
    if (gameState.gameComplete && screen !== 'complete') {
      sounds.playWin();
      setScreen('complete');
    }
  }, [gameState.gameComplete, screen]);

  const nextQuestion = () => {
    setFloatingScore(null);
    setGameState(prev => {
      let nextDifficulty = prev.difficulty;
      if (prev.answeredIndices[prev.difficulty].length >= QUESTIONS[prev.difficulty].length) {
        if (prev.difficulty === 'EASY') nextDifficulty = 'MEDIUM';
        else if (prev.difficulty === 'MEDIUM') nextDifficulty = 'HARD';
        else return { ...prev, gameComplete: true };
      }

      const tempState = { ...prev, difficulty: nextDifficulty };
      const nextIndex = loadNextQuestionIndex(tempState);

      if (nextIndex === -1 && nextDifficulty === 'HARD') {
        return { ...prev, gameComplete: true };
      }

      // Reset for next question
      setAnswer('');
      setMessage(null);
      setFeedback(null);
      setTimeLeft(DIFFICULTY_CONFIG[nextDifficulty].time);

      return {
        ...prev,
        difficulty: nextDifficulty,
        currentQuestionIndex: nextIndex
      };
    });
  };

  const [hintActive, setHintActive] = useState(false);

  const useHint = () => {
    const hintCost = gameState.difficulty === 'HARD' ? 10 : 5;
    if (gameState.hintsRemaining > 0 && !feedback && gameState.score >= hintCost) {
      sounds.playClick();
      const currentQ = QUESTIONS[gameState.difficulty][gameState.currentQuestionIndex];
      setMessage({ text: `Hint: ${currentQ.hint}`, color: 'text-info' });
      setHintActive(true);
      setTimeout(() => setHintActive(false), 2000);
      setGameState(prev => ({ 
        ...prev, 
        hintsRemaining: prev.hintsRemaining - 1,
        score: Math.max(0, prev.score - hintCost)
      }));
    } else if (gameState.score < hintCost) {
      setMessage({ text: `Need ${hintCost} points for hint!`, color: 'text-warning' });
    }
  };

  const activatePowerUp = () => {
    const powerUpCost = gameState.difficulty === 'HARD' ? 40 : 20;
    if (gameState.score >= powerUpCost && !gameState.powerUpActive && !feedback) {
      sounds.playPowerUp();
      const effects: ('DOUBLE' | 'FREEZE' | 'BOOST')[] = ['DOUBLE', 'FREEZE', 'BOOST'];
      const effect = effects[Math.floor(Math.random() * effects.length)];
      
      setGameState(prev => ({
        ...prev,
        score: prev.score - powerUpCost,
        powerUpActive: effect,
        powerUpTime: effect === 'BOOST' ? 0 : 5,
        streak: effect === 'BOOST' ? prev.streak + 3 : prev.streak
      }));

      setMessage({ text: `POWER ACTIVATED: ${effect}!`, color: 'text-gold' });

      if (effect !== 'BOOST') {
        setTimeout(() => {
          setGameState(prev => ({ ...prev, powerUpActive: null, powerUpTime: 0 }));
          setMessage({ text: "Power-up expired", color: 'text-slate-400' });
        }, 5000);
      }
    } else if (gameState.score < powerUpCost) {
      setMessage({ text: `Need ${powerUpCost} points for Power!`, color: 'text-warning' });
    }
  };

  const FeedbackOverlay = () => (
    <AnimatePresence>
      {feedback && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.3 }}
          exit={{ opacity: 0 }}
          className={`fixed inset-0 z-0 pointer-events-none ${feedback === 'correct' ? 'bg-success' : 'bg-danger'}`}
        />
      )}
    </AnimatePresence>
  );

  const resetStats = () => {
    if (confirm("RE-INITIALIZE ALL TRANSMISSION STATISTICS? Progress in all sectors will be wiped.")) {
      setGameState(prev => ({
        ...prev,
        score: 0,
        streak: 0,
        answeredIndices: { EASY: [], MEDIUM: [], HARD: [] },
        hintsRemaining: 5,
        currentQuestionIndex: -1,
        gameComplete: false,
        accuracy: 0,
        totalCorrect: 0,
        totalAnswered: 0,
        powerUpActive: null,
        powerUpTime: 0,
      }));
      sounds.playClick();
    }
  };

  const resetAllData = () => {
    if (confirm("Are you sure you want to reset all progress?")) {
      localStorage.removeItem('mind_the_blank_state');
      window.location.reload();
    }
  };

  const togglePause = () => {
    if (screen === 'game' && !feedback && !gameState.gameComplete) {
      const newPaused = !gameState.isPaused;
      setGameState(prev => ({ ...prev, isPaused: newPaused }));
      if (!newPaused) {
        sounds.unlock();
        sounds.playBGM();
      }
    }
  };

  const handleResume = () => {
    sounds.unlock();
    sounds.playBGM();
    if (loginInput && loginInput !== gameState.playerName) {
      // Identity changed: start fresh for the new player to avoid leaking old profile data/picture
      startNewGame(loginInput, selectedDifficulty);
    } else {
      if (gameState.gameComplete) {
        setScreen('complete');
      } else {
        setScreen('game');
      }
    }
  };

  return (
    <>
      <FloatingCubes />
      <FeedbackOverlay />

      <div className="min-h-screen relative overflow-x-hidden p-3 sm:p-6 flex flex-col font-sans selection:bg-accent/30">
      
      <main className="flex-1 flex flex-col items-center justify-center w-full max-w-5xl mx-auto z-10 relative pt-28 sm:pt-24">
        {/* Hidden File Input for Avatar Upload */}
        <input 
          type="file" 
          ref={fileInputRef} 
          className="hidden" 
          accept="image/*" 
          onChange={handleImageUpload}
        />

        <AnimatePresence mode="wait">
          {screen === 'login' && (
            <motion.div
              key="login"
              initial={{ opacity: 0, scale: 0.9, rotateY: -10 }}
              animate={{ opacity: 1, scale: 1, rotateY: 0 }}
              exit={{ opacity: 0, scale: 1.1, rotateY: 10 }}
              className="glass p-6 sm:p-10 rounded-[2rem] sm:rounded-[3rem] w-full max-w-md neo-shadow flex flex-col gap-6 sm:gap-10 border border-white/5 bg-slate-900/80"
              style={{ perspective: 1000 }}
            >
              <div className="text-center space-y-3">
                <div className="inline-flex p-3 bg-accent/10 rounded-2xl border border-accent/20 mb-2">
                  <Sparkles className="w-8 h-8 text-accent animate-pulse" />
                </div>
                <motion.h1 
                  className="text-2xl xs:text-3xl sm:text-6xl font-black tracking-tighter text-white uppercase italic leading-[0.9]"
                  animate={{ textShadow: ["0 0 10px rgba(46,196,182,0)", "0 0 20px rgba(46,196,182,0.4)", "0 0 10px rgba(46,196,182,0)"] }}
                  transition={{ duration: 3, repeat: Infinity }}
                >
                  MIND <span className="text-accent underline decoration-accent/30 decoration-4 underline-offset-4">THE</span> BLANK
                </motion.h1>
                <p className="text-slate-400 text-xs sm:text-sm font-bold uppercase tracking-[0.2em]">Word Puzzle Game</p>
              </div>

              <div className="space-y-6">
                <div className="space-y-2">
                  <label className="text-xs font-black text-slate-400 uppercase tracking-widest px-1">Your Name</label>
                  <div className="relative group">
                    <User className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600 w-5 h-5 group-focus-within:text-accent transition-colors" />
                    <input 
                      type="text" 
                      className="w-full bg-black/40 border border-white/5 rounded-2xl py-4 sm:py-5 pl-12 pr-4 text-white placeholder:text-slate-700 focus:outline-none focus:ring-2 focus:ring-accent/40 transition-all font-bold tracking-tight text-lg"
                      placeholder="NAME..."
                      value={loginInput}
                      onChange={(e) => setLoginInput(e.target.value.toUpperCase())}
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="text-xs font-black text-slate-400 uppercase tracking-widest px-1">Game Sector</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['EASY', 'MEDIUM', 'HARD'] as Difficulty[]).map((d) => (
                  <motion.button
                    key={d}
                    whileHover={{ scale: 1.02, brightness: 1.1 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      sounds.playClick();
                      setSelectedDifficulty(d);
                    }}
                    className={`py-4 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all border ${
                      selectedDifficulty === d 
                        ? `${DIFFICULTY_CONFIG[d].bg} text-secondary border-transparent shadow-lg` 
                        : 'bg-white/5 text-slate-400 border-white/10 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {d}
                  </motion.button>
                    ))}
                  </div>
                </div>

                <motion.button 
                  id="startButton"
                  whileHover={{ scale: 1.02, brightness: 1.1 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    if (loginInput) {
                      sounds.unlock();
                      sounds.playStart();
                      sounds.playBGM();
                      startNewGame(loginInput, selectedDifficulty);
                    }
                  }}
                  disabled={!loginInput}
                  className="w-full bg-accent hover:brightness-110 disabled:opacity-30 text-secondary font-black py-5 rounded-2xl transition-all flex items-center justify-center gap-3 group shadow-[0_20px_40px_rgba(46,196,182,0.15)] text-xs uppercase tracking-[0.2em]"
                >
                  START GAME <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </motion.button>

                {gameState.playerName && (
                  <motion.button 
                    whileHover={{ scale: 1.02, backgroundColor: "rgba(255, 255, 255, 0.1)" }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      sounds.playClick();
                      sounds.unlock();
                      sounds.playBGM(); 
                      handleResume();
                    }}
                    className="w-full bg-white/5 text-white font-black py-5 rounded-2xl transition-all border border-white/10 text-xs uppercase tracking-[0.2em] flex items-center justify-center gap-3 backdrop-blur-md shadow-lg shadow-black/20"
                  >
                    RESUME ACTIVE SYNC
                  </motion.button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-white/5 rounded-2xl border border-white/5 text-center group hover:bg-white/10 transition-colors">
                  <div className="text-2xl font-black text-success group-hover:scale-110 transition-transform">{TOTAL_QUESTIONS}</div>
                  <div className="text-xs text-slate-500 font-bold uppercase tracking-widest">Sectors</div>
                </div>
                <div className="p-4 bg-white/5 rounded-2xl border border-white/5 text-center group hover:bg-white/10 transition-colors">
                  <div className="text-2xl font-black text-info italic group-hover:scale-110 transition-transform">3.0</div>
                  <div className="text-xs text-slate-500 font-bold uppercase tracking-widest">Core</div>
                </div>
              </div>
            </motion.div>
          )}

          {screen === 'instructions' && (
            <motion.div
              key="instructions"
              initial={{ opacity: 0, x: 50 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -50 }}
              className="glass p-6 sm:p-12 rounded-[2.5rem] w-full max-w-2xl neo-shadow flex flex-col gap-8 sm:gap-10 border border-white/5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-6">
                <div className="space-y-1">
                  <h2 className="text-2xl sm:text-4xl font-black text-white flex items-center gap-3 italic tracking-tighter uppercase">
                    <Target className="text-warning h-8 w-8 animate-pulse" /> How to Play
                  </h2>
                  <p className="text-slate-400 font-bold text-xs uppercase tracking-widest px-1">Instructions</p>
                </div>
                <div className="bg-white/5 px-4 py-2 rounded-xl text-xs font-black text-slate-300 self-start sm:self-auto border border-white/10 uppercase tracking-widest">
                  Agent: {gameState.playerName}
                </div>
              </div>

              <motion.div 
                initial="hidden"
                animate="visible"
                variants={{
                  visible: { transition: { staggerChildren: 0.15 } }
                }}
                className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-6"
              >
                {[
                  { title: 'Easy', desc: 'Warm Up', icon: CheckCircle2, color: 'text-success' },
                  { title: 'Medium', desc: 'Challenge', icon: Zap, color: 'text-warning' },
                  { title: 'Hard', desc: 'Mastery', icon: Trophy, color: 'text-danger' },
                ].map((item) => (
                  <motion.div 
                    key={item.title} 
                    variants={{
                      hidden: { opacity: 0, y: 20 },
                      visible: { opacity: 1, y: 0 }
                    }}
                    className="p-4 sm:p-5 bg-white/5 rounded-2xl sm:rounded-3xl border border-white/5 space-y-2 sm:space-y-3 group hover:bg-white/10 transition-colors shadow-lg hover:shadow-accent/5"
                  >
                    <div className={`p-2 sm:p-3 bg-white/5 rounded-xl sm:rounded-2xl w-fit ${item.color} shadow-inner`}>
                      <item.icon className="w-6 h-6 sm:w-8 sm:h-8 group-hover:scale-110 group-hover:rotate-12 transition-transform" />
                    </div>
                    <h3 className="font-black text-white uppercase tracking-wider text-xs">{item.title}</h3>
                    <p className="text-xs text-slate-400 leading-tight font-bold uppercase tracking-tight opacity-70">{item.desc}</p>
                  </motion.div>
                ))}
              </motion.div>

              <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-4 gap-4 bg-white/5 p-6 rounded-3xl border border-white/5">
                {[
                  { step: '01', title: 'Read', desc: 'Find the missing word', icon: Target },
                  { step: '02', title: 'Type', desc: 'Enter your answer', icon: User },
                  { step: '03', title: 'Submit', desc: 'Press Enter or Submit', icon: ChevronRight },
                  { step: '04', title: 'Score', desc: 'Earn points & bonuses', icon: Zap },
                ].map((s) => (
                  <div key={s.step} className="space-y-1 text-center">
                    <div className="text-[10px] font-black text-accent tracking-widest uppercase mb-1">Step {s.step}</div>
                    <div className="text-white font-black text-sm uppercase italic">{s.title}</div>
                    <div className="text-[10px] text-slate-500 font-bold uppercase leading-tight">{s.desc}</div>
                  </div>
                ))}
              </div>

              <div className="space-y-4 bg-black/40 p-6 rounded-3xl border border-white/5 shadow-inner">
                <h4 className="text-xs font-black text-slate-500 uppercase tracking-[0.2em] mb-2">Game Rules</h4>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-slate-400 text-xs font-black uppercase tracking-tight">
                  <li className="flex items-center gap-3">
                    <div className="w-6 h-6 rounded-full bg-accent/20 flex-shrink-0 flex items-center justify-center text-accent font-bold text-[10px]">01</div>
                    {DIFFICULTY_CONFIG[gameState.difficulty].time}s Timer Per Question
                  </li>
                  <li className="flex items-center gap-3">
                    <div className="w-6 h-6 rounded-full bg-accent/20 flex-shrink-0 flex items-center justify-center text-accent">02</div>
                    Wrong answers subtract points
                  </li>
                  <li className="flex items-center gap-3">
                    <div className="w-6 h-6 rounded-full bg-accent/20 flex-shrink-0 flex items-center justify-center text-accent">03</div>
                    Multiplier active every 5 streak
                  </li>
                  <li className="flex items-center gap-3">
                    <div className="w-6 h-6 rounded-full bg-accent/20 flex-shrink-0 flex items-center justify-center text-accent">04</div>
                    Use Hints if you get stuck
                  </li>
                </ul>
              </div>

              <motion.button 
                whileHover={{ scale: 1.05, filter: "brightness(1.1)" }}
                whileTap={{ scale: 0.95 }}
                onClick={() => {
                  sounds.unlock();
                  sounds.playUpbeat();
                  sounds.playBGM(); // Re-confirm BGM state on transition
                  startQuiz();
                }}
                className="w-full bg-white text-secondary font-black py-4 sm:py-6 rounded-3xl shadow-2xl text-lg sm:text-2xl tracking-tighter uppercase italic transition-colors hover:bg-accent hover:text-secondary"
              >
                START NOW
              </motion.button>
            </motion.div>
          )}

          {screen === 'game' && currentQuestion && (
            <motion.div
              key="game"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="w-full flex-1 flex flex-col gap-4 sm:gap-6 pb-28 sm:pb-24"
            >
              {/* HUD */}
              <div className="grid grid-cols-2 xs:grid-cols-3 sm:flex sm:flex-row gap-2 sm:gap-4 flex-wrap items-stretch">
                <div className="hud-item flex items-center gap-3 px-3 sm:px-4 bg-accent/5 border-accent/20">
                  <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-slate-900 border border-accent/30 overflow-hidden shadow-[0_0_15px_rgba(46,196,182,0.2)]">
                    <img src={gameState.avatarUrl} alt="Agent" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                  </div>
                  <div className="hidden xs:flex flex-col">
                    <span className="text-[10px] font-black text-accent uppercase tracking-widest">Agent</span>
                    <span className="text-xs font-black text-white uppercase tracking-tighter truncate max-w-[60px]">{gameState.playerName}</span>
                  </div>
                </div>
                {[
                  { label: 'Score', val: gameState.score, color: 'text-gold' },
                  { label: 'Streak', val: `${gameState.streak}x`, color: gameState.streak >= 5 ? 'text-warning animate-bounce' : 'text-success', icon: Flame },
                  { label: 'Multiplier', val: `X${Math.floor(gameState.streak / 5) + 1}`, color: gameState.streak >= 5 ? 'text-accent font-black' : 'text-slate-400' },
                  { label: 'Accuracy', val: `${gameState.accuracy.toFixed(0)}%`, color: 'text-accent' },
                  { label: 'Time', val: `${timeLeft}s`, color: timeLeft < 5 ? 'text-danger animate-pulse' : 'text-slate-100', icon: Clock },
                ].map((hud, i) => (
                  <div key={hud.label} className={`hud-item flex-1 min-w-[80px] sm:min-w-[100px] flex flex-col justify-center`}>
                    <span className="text-[10px] sm:text-xs font-black text-slate-500 uppercase tracking-widest">{hud.label}</span>
                    <div className="flex items-center gap-1">
                      {hud.icon && <hud.icon className={`w-3 h-3 ${hud.color} opacity-60`} />}
                      <span className={`text-base sm:text-2xl font-mono font-black tracking-tighter ${hud.color}`}>{hud.val}</span>
                    </div>
                  </div>
                ))}
                <motion.button 
                  whileHover={{ scale: 1.1, backgroundColor: "rgba(234, 179, 8, 0.2)" }}
                  whileTap={{ scale: 0.9 }}
                  onClick={() => {
                    sounds.playClick();
                    togglePause();
                  }}
                  className="hud-item flex-1 min-w-[40px] bg-warning/10 border border-warning/20 transition-all cursor-pointer group flex items-center justify-center p-2"
                >
                  <Pause className="w-5 h-5 sm:w-6 sm:h-6 text-warning fill-current group-hover:scale-110 transition-transform" />
                </motion.button>
              </div>

              {/* Question Card */}
              <div className="flex-1 flex flex-col justify-center min-h-0 relative">
                <div className="absolute inset-0 pointer-events-none z-20 flex items-center justify-center">
                  {particles.map(id => <Particle key={id} color={feedback === 'correct' ? 'bg-success' : 'bg-danger'} />)}
                  <AnimatePresence>
                    {floatingScore && (
                      <motion.div
                        key={floatingScore.id}
                        initial={{ y: 0, opacity: 1, scale: 0.5 }}
                        animate={{ y: -100, opacity: 0, scale: 2 }}
                        exit={{ opacity: 0 }}
                        className="text-4xl font-black text-accent italic z-50 drop-shadow-[0_0_10px_rgba(46,196,182,0.8)]"
                      >
                        {floatingScore.val}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <motion.div 
                  className={`glass p-6 sm:p-12 rounded-2xl sm:rounded-[40px] neo-shadow flex flex-col items-center justify-center text-center gap-6 sm:gap-10 relative overflow-hidden transition-all duration-300 ${feedback === 'correct' ? 'border-success/50 ring-4 ring-success/20 bg-success/5 scale-[1.02]' : feedback ? 'border-danger/50 ring-4 ring-danger/20 bg-danger/5' : 'border-white/5 shadow-xl'}`}
                  animate={{ 
                    scale: feedback ? [1, 1.05, 1] : 1,
                    x: shake ? [-10, 10, -10, 10, 0] : 0,
                    filter: feedback === 'wrong' || feedback === 'timeout' ? ['grayscale(0)', 'grayscale(0.5)', 'grayscale(0)'] : 'grayscale(0)'
                  }}
                  transition={{ duration: shake ? 0.4 : 0.5 }}
                >
                  <AnimatePresence>
                    {feedback && (
                      <motion.div
                        initial={{ opacity: 0, y: 20, scale: 0.5 }}
                        animate={{ opacity: 1, y: -40, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.8 }}
                        className={`absolute top-10 font-black text-2xl sm:text-4xl uppercase tracking-[0.3em] italic z-50 ${feedback === 'correct' ? 'text-success shadow-success/40' : 'text-danger shadow-danger/40'} drop-shadow-[0_0_15px_currentColor]`}
                      >
                        {feedback === 'correct' ? 'CORRECT' : feedback === 'timeout' ? 'TIME OUT' : 'WRONG'}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Timer Bar */}
                  {!feedback && !gameState.isPaused && (
                    <div className="absolute top-0 left-0 w-full h-1 sm:h-1.5 bg-white/5">
                      <motion.div 
                        className={`h-full shadow-[0_0_10px_currentColor] ${timeLeft < 5 ? 'bg-danger text-danger' : 'bg-accent text-accent'}`}
                        initial={{ width: '100%' }}
                        animate={{ width: `${(timeLeft / DIFFICULTY_CONFIG[gameState.difficulty].time) * 100}%` }}
                        transition={{ duration: 0.2 }}
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">

                    <div className="bg-white/5 px-3 py-1.5 rounded-full text-[10px] font-black text-slate-400 border border-white/5 uppercase tracking-[0.2em] flex items-center gap-2 backdrop-blur-sm">
                      <Target className="w-3 h-3 text-info" /> 
                      Category: {currentQuestion.category}
                    </div>
                  </div>

                  <div className="space-y-4 w-full px-2">
                    <h2 className={`text-xl sm:text-3xl lg:text-4xl font-black text-white leading-relaxed sm:leading-tight max-w-3xl mx-auto break-words transition-all duration-500 ${hintActive ? 'text-info drop-shadow-[0_0_15px_rgba(14,165,233,0.5)] scale-105' : ''} ${feedback ? 'opacity-40 scale-95 blur-[1px]' : ''}`}>
                      {currentQuestion.text}
                    </h2>
                    <AnimatePresence>
                      {message && (
                        <motion.div 
                          initial={{ opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.95 }}
                          className={`font-black ${message.color} text-sm sm:text-xl uppercase tracking-wider italic`}
                        >
                          {message.text}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  <div className="w-full max-w-lg space-y-4 sm:space-y-6">
                    <div className="relative group">
                      <input 
                        type="text"
                        disabled={!!feedback}
                        autoFocus
                        autoCapitalize="none"
                        autoComplete="off"
                        autoCorrect="off"
                        className={`w-full bg-secondary/80 border-2 rounded-xl sm:rounded-2xl py-4 sm:py-6 px-4 text-center text-xl sm:text-4xl font-black text-white focus:outline-none transition-all placeholder:text-slate-800 uppercase tracking-tighter ${feedback === 'correct' ? 'border-success shadow-[0_0_30px_rgba(34,197,94,0.3)]' : (feedback === 'wrong' || feedback === 'timeout') ? 'border-danger shadow-[0_0_30px_rgba(239,68,68,0.3)]' : 'border-white/10 focus:border-accent'}`}
                        placeholder="ANSWER..."
                        value={answer}
                        onKeyDown={(e) => e.key === 'Enter' && checkAnswer()}
                        onChange={(e) => setAnswer(e.target.value)}
                      />
                      <div className="absolute inset-0 -z-10 bg-accent/5 blur-2xl rounded-full opacity-0 group-focus-within:opacity-100 transition-opacity" />
                    </div>
                    
                    <div className="flex gap-2 sm:gap-4 h-14 sm:h-20">
                      <motion.button 
                      whileHover={{ scale: 1.05, brightness: 1.1 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={checkAnswer}
                      disabled={!!feedback || !answer.trim()}
                      className="flex-[2] bg-success text-secondary font-black rounded-xl sm:rounded-2xl transition-all flex items-center justify-center gap-2 text-sm sm:text-xl uppercase shadow-lg shadow-success/10 disabled:opacity-20 disabled:grayscale"
                    >
                      SUBMIT <ChevronRight className="w-5 h-5" />
                    </motion.button>
                    <motion.button 
                      whileHover={{ scale: 1.05, brightness: 1.1 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={useHint}
                      disabled={!!feedback || gameState.hintsRemaining === 0 || gameState.score < (gameState.difficulty === 'HARD' ? 10 : 5)}
                      className="flex-1 bg-info text-secondary font-black rounded-xl sm:rounded-2xl transition-all flex items-center justify-center h-full group border border-white/5 disabled:opacity-20 disabled:grayscale"
                      title={`Hint (-${gameState.difficulty === 'HARD' ? 10 : 5} pts)`}
                    >
                      <LifeBuoy className="w-6 h-6 sm:w-8 sm:h-8 group-hover:rotate-45 transition-transform" />
                    </motion.button>
                    <motion.button 
                      whileHover={{ scale: 1.05, brightness: 1.1 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={activatePowerUp}
                      disabled={!!feedback || gameState.score < (gameState.difficulty === 'HARD' ? 40 : 20) || !!gameState.powerUpActive}
                      className="flex-1 bg-warning text-secondary font-black rounded-xl sm:rounded-2xl transition-all flex items-center justify-center h-full group border border-white/5 disabled:opacity-20 disabled:grayscale"
                      title={`Power Up (-${gameState.difficulty === 'HARD' ? 40 : 20} pts)`}
                    >
                      <Zap className={`w-6 h-6 sm:w-8 sm:h-8 group-hover:scale-125 transition-transform ${gameState.powerUpActive ? 'animate-pulse' : ''}`} />
                    </motion.button>
                    </div>
                  </div>
                </motion.div>
              </div>

              {/* Progress and Bottom controls */}
              <div className="space-y-4">
                <div className="glass p-3 sm:p-5 rounded-xl sm:rounded-3xl space-y-2 border border-white/5">
                  <div className="flex justify-between text-xs font-black uppercase tracking-[0.15em] text-slate-400">
                    <span>Total Progress</span>
                    <span>{gameState.totalAnswered} / {TOTAL_QUESTIONS}</span>
                  </div>
                  <div className="h-1.5 sm:h-3 bg-white/5 rounded-full overflow-hidden border border-white/5">
                    <motion.div 
                      className="h-full bg-gradient-to-r from-accent to-success shadow-[0_0_10px_rgba(46,196,182,0.3)]"
                      initial={{ width: 0 }}
                      animate={{ width: `${(gameState.totalAnswered / TOTAL_QUESTIONS) * 100}%` }}
                    />
                  </div>
                </div>

                <div className="fixed bottom-0 left-0 w-full z-[100] px-4 py-3 sm:px-8 sm:py-4 bg-[#0a0c10]/80 backdrop-blur-xl border-t border-white/5 flex justify-between items-center">
                  <button 
                    onClick={() => {
                      sounds.playClick();
                      setScreen('login');
                    }}
                    className="p-2 sm:p-0 text-slate-400 hover:text-white transition-colors flex items-center gap-2 font-black text-xs uppercase tracking-widest pointer-events-auto"
                  >
                    <Home className="w-4 h-4 sm:w-5 sm:h-5 text-accent" /> Disconnect
                  </button>
                  <button 
                    onClick={() => {
                      sounds.playClick();
                      setIsSettingsOpen(true);
                    }}
                    className="p-2 sm:p-0 text-slate-400 hover:text-white transition-colors flex items-center gap-2 font-black text-xs uppercase tracking-widest pointer-events-auto"
                  >
                    <Settings className="w-4 h-4 sm:w-5 sm:h-5 text-accent" /> Core Data
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {screen === 'complete' && (
            <motion.div
              key="complete"
              initial={{ opacity: 0, scale: 0.8, rotateX: 20 }}
              animate={{ opacity: 1, scale: 1, rotateX: 0 }}
              className="glass p-8 sm:p-12 rounded-[3rem] w-full max-w-2xl neo-shadow flex flex-col items-center text-center gap-8 sm:gap-10 border border-gold/20 shadow-[0_0_50px_rgba(255,191,0,0.1)]"
            >
              <div className="relative">
                <div className="relative z-10">
                  <div className="absolute -top-4 -right-4 p-2 bg-gold rounded-full shadow-[0_0_20px_rgba(255,191,0,0.5)] animate-bounce">
                    <Trophy className="w-6 h-6 text-secondary" />
                  </div>
                  <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-[2rem] bg-slate-900 border-4 border-gold/40 p-2 shadow-[0_0_40px_rgba(255,191,0,0.2)]">
                    <img src={gameState.avatarUrl} alt="Rank" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                  </div>
                </div>
                <motion.div 
                  className="absolute inset-0 bg-gold blur-[40px] opacity-20 -z-10"
                  animate={{ scale: [1, 1.5, 1], rotate: [0, 90, 0] }}
                  transition={{ duration: 4, repeat: Infinity }}
                />
              </div>
              
              <div className="space-y-3">
                <h2 className="text-4xl sm:text-6xl font-black text-white italic tracking-tighter uppercase leading-none">Challenge <span className="text-gold">Complete</span></h2>
                <p className="text-slate-400 font-black uppercase tracking-[0.2em] text-xs">Congratulations {gameState.playerName}, you finished the quiz!</p>
              </div>

                <motion.div 
                  initial="hidden"
                  animate="visible"
                  variants={{
                    visible: { transition: { staggerChildren: 0.1 } }
                  }}
                  className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6 w-full"
                >
                  {[
                    { label: 'Total Score', val: gameState.score, color: 'text-gold' },
                    { label: 'Accuracy', val: `${gameState.accuracy.toFixed(1)}%`, color: 'text-info' },
                    { label: 'Solved', val: gameState.totalCorrect, color: 'text-success' },
                    { label: 'Max Streak', val: `${gameState.streak}x`, color: 'text-warning' },
                  ].map((stat) => (
                    <motion.div 
                      key={stat.label}
                      variants={{
                        hidden: { opacity: 0, scale: 0.8 },
                        visible: { opacity: 1, scale: 1 }
                      }}
                      className="glass p-4 sm:p-8 rounded-2xl sm:rounded-[2rem] border border-white/5 bg-slate-900/50 hover:bg-white/5 transition-colors group"
                    >
                      <div className={`text-2xl sm:text-5xl font-black ${stat.color} font-mono tracking-tighter group-hover:scale-110 transition-transform duration-500`}>{stat.val}</div>
                      <div className="text-xs text-slate-500 font-black uppercase tracking-widest">{stat.label}</div>
                    </motion.div>
                  ))}
                </motion.div>

              <div className="w-full space-y-4">
                <motion.button 
                  whileHover={{ scale: 1.02, brightness: 1.1 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    sounds.unlock();
                    sounds.playUpbeat();
                    sounds.playBGM(); // Explicit trigger for new session
                    startNewGame(gameState.playerName);
                  }}
                  className="w-full bg-gold text-secondary font-black py-4 rounded-2xl transition-all text-xs uppercase tracking-[0.2em] shadow-xl shadow-gold/20"
                >
                  PLAY AGAIN
                </motion.button>
                       <button 
                  onClick={() => {
                    sounds.playClick();
                    setScreen('login');
                  }}
                  className="text-slate-400 hover:text-white transition-colors font-black text-xs uppercase tracking-[0.2em] flex items-center gap-2 mx-auto"
                >
                  <Home className="w-4 h-4" /> Disconnect User
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {isSettingsOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[200] bg-secondary/90 backdrop-blur-xl flex items-center justify-center p-4 sm:p-6"
              onClick={() => setIsSettingsOpen(false)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.9, y: 30 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: 30 }}
                className="glass w-full max-w-5xl max-h-[90vh] overflow-hidden rounded-[2.5rem] sm:rounded-[4rem] border border-white/10 flex flex-col shadow-[0_0_100px_rgba(46,196,182,0.1)]"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-white/5 p-6 sm:p-10 shrink-0">
                  <div className="space-y-1">
                    <h2 className="text-xl sm:text-4xl font-black text-white italic tracking-tighter uppercase flex items-center gap-3">
                      <Settings className="text-accent animate-spin-slow w-6 h-6 sm:w-10 sm:h-10" /> Settings
                    </h2>
                    <p className="text-slate-400 font-bold text-xs uppercase tracking-widest px-1">Game Customization</p>
                  </div>
                  <button 
                    onClick={() => {
                      sounds.playClick();
                      setIsSettingsOpen(false);
                    }}
                    className="p-3 bg-white/5 rounded-2xl text-slate-400 hover:text-white hover:bg-white/10 transition-all border border-white/5 group"
                  >
                    <XCircle className="w-6 h-6 group-hover:scale-110 transition-transform" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-6 sm:p-10 scrollbar-hide">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-8 sm:gap-12">
                    <div className="md:col-span-5 space-y-8">
                      <section className="space-y-6">
                        <h3 className="text-xs font-black text-slate-500 uppercase tracking-[0.2em] mb-4">Agent Profile</h3>
                        <div className="bg-white/5 rounded-3xl p-6 border border-white/5 flex flex-col items-center gap-4 group relative overflow-hidden">
                          <div 
                            onClick={() => {
                              sounds.playClick();
                              fileInputRef.current?.click();
                            }}
                            className="w-24 h-24 rounded-[2rem] bg-slate-900 p-2 border-2 border-accent/30 shadow-[0_0_30px_rgba(46,196,182,0.2)] relative cursor-pointer group/avatar overflow-hidden transition-all hover:border-accent"
                          >
                            <img src={gameState.avatarUrl} alt="Profile" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                            <div className="absolute inset-0 bg-accent/80 opacity-0 group-hover/avatar:opacity-100 transition-opacity flex flex-col items-center justify-center text-secondary p-2">
                              <ImagePlus className="w-8 h-8 mb-1" />
                              <span className="text-[10px] font-black uppercase tracking-widest text-center">Change Picture</span>
                            </div>
                          </div>
                          <div className="text-center space-y-2">
                            <div className="text-xl font-black text-white italic tracking-tight">{gameState.playerName || 'GUEST'}</div>
                            <div className="text-[10px] font-black text-accent uppercase tracking-[0.3em] bg-accent/10 py-1 rounded-full border border-accent/20 mb-2">
                              {gameState.score >= 1000 ? 'Pro' : gameState.score >= 500 ? 'Expert' : gameState.score >= 250 ? 'Advanced' : gameState.score >= 100 ? 'Intermediate' : 'Beginner'}
                            </div>
                            <button 
                              onClick={() => {
                                sounds.playClick();
                                fileInputRef.current?.click();
                              }}
                              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-accent text-secondary font-black text-xs uppercase tracking-widest hover:brightness-110 transition-all shadow-lg shadow-accent/20"
                            >
                              <ImagePlus className="w-4 h-4" /> Upload Picture
                            </button>
                          </div>
                        </div>

                        <h3 className="text-xs font-black text-slate-500 uppercase tracking-[0.2em] mb-4">Game Sector</h3>
                        <div className="grid grid-cols-1 gap-4">
                          {(['EASY', 'MEDIUM', 'HARD'] as Difficulty[]).map((diff) => (
                            <motion.button
                              whileHover={{ scale: 1.02 }}
                              whileTap={{ scale: 0.98 }}
                              key={diff}
                              onClick={() => {
                                sounds.playClick();
                                setGameState(prev => ({ ...prev, difficulty: diff, currentQuestionIndex: 0, gameComplete: false }));
                              }}
                              className={`p-5 sm:p-6 rounded-3xl text-left transition-all border-2 flex flex-col gap-1 group ${gameState.difficulty === diff ? 'bg-accent border-accent text-secondary shadow-[0_0_30px_rgba(46,196,182,0.3)]' : 'bg-white/5 border-white/5 text-slate-400 hover:bg-white/10'}`}
                            >
                              <div className="flex justify-between items-center">
                                <span className="font-black text-sm sm:text-base uppercase tracking-tighter">{diff}</span>
                                {gameState.difficulty === diff && <CheckCircle2 className="w-5 h-5 animate-in zoom-in duration-300" />}
                              </div>
                              <span className={`text-xs font-bold uppercase tracking-widest opacity-60 ${gameState.difficulty === diff ? 'text-secondary' : 'text-slate-500'}`}>
                                {diff === 'EASY' ? 'Fundamentals' : diff === 'MEDIUM' ? 'Domain Terms' : 'Advanced Logic'}
                              </span>
                            </motion.button>
                          ))}
                        </div>

                      </section>
                      
                      <div className="space-y-3">
                        <button 
                          onClick={() => {
                            sounds.playClick();
                            resetStats();
                          }}
                          className="w-full bg-warning/10 border border-warning/30 text-warning font-black py-4 rounded-2xl transition-all hover:bg-warning/20 text-xs uppercase tracking-widest flex items-center justify-center gap-3"
                        >
                          <RotateCcw className="w-4 h-4" /> Reset Statistics
                        </button>

                        <button 
                          onClick={() => {
                            if (confirm('RESET ALL GAME DATA? All progress and settings will be lost.')) {
                              localStorage.clear();
                              window.location.reload();
                            }
                          }}
                          className="w-full bg-danger/10 border border-danger/30 text-danger font-black py-4 rounded-2xl transition-all hover:bg-danger text-xs uppercase tracking-widest flex items-center justify-center gap-3"
                        >
                          <RotateCcw className="w-4 h-4" /> Reset All Progress
                        </button>
                      </div>
                    </div>

                    <div className="md:col-span-7 space-y-8">
                      <div className="grid grid-cols-2 gap-4">
                        {[
                          { label: 'Solved', val: gameState.totalCorrect, icon: CheckCircle2, color: 'text-success' },
                          { label: 'Best Score', val: gameState.score, icon: Award, color: 'text-gold' },
                          { label: 'Max Streak', val: `${gameState.streak}x`, icon: Zap, color: 'text-warning' },
                          { label: 'Accuracy', val: `${gameState.accuracy.toFixed(1)}%`, icon: Clock, color: 'text-info' },
                        ].map((stat) => (
                          <motion.div 
                            whileHover={{ y: -5, backgroundColor: "rgba(255, 255, 255, 0.08)", borderColor: "rgba(255, 255, 255, 0.2)" }}
                            key={stat.label} 
                            className="glass p-5 rounded-3xl flex flex-col gap-3 border border-white/5 group transition-all"
                          >
                            <div className={`p-3 bg-white/5 rounded-2xl w-fit ${stat.color} group-hover:rotate-12 transition-transform`}>
                              <stat.icon className="w-5 h-5 sm:w-8 sm:h-8" />
                            </div>
                            <div className="space-y-1">
                              <div className="text-xs font-black text-slate-500 uppercase tracking-widest">{stat.label}</div>
                              <div className="text-lg sm:text-3xl font-black text-white italic tracking-tighter">{stat.val}</div>
                            </div>
                          </motion.div>
                        ))}
                      </div>

                      <div className="glass p-8 rounded-[2rem] space-y-8 border border-white/5 shadow-inner">
                        <h4 className="text-xs font-black text-slate-400 uppercase tracking-[0.2em] flex items-center gap-2 italic">
                          Progress Report
                        </h4>
                        <div className="space-y-8">
                          {(['EASY', 'MEDIUM', 'HARD'] as Difficulty[]).map((diff) => {
                            const count = gameState.answeredIndices[diff].length;
                            const total = (QUESTIONS[diff] || []).length;
                            const pct = total > 0 ? (count / total) * 100 : 0;
                            const colors = { EASY: 'bg-success', MEDIUM: 'bg-warning', HARD: 'bg-danger' };
                            
                            return (
                              <div key={diff} className="space-y-3">
                                <div className="flex justify-between items-end">
                                  <div className="space-y-1">
                                    <span className="text-xs font-black text-slate-300 uppercase tracking-widest block">{diff} Sector</span>
                                    <div className="h-1 w-8 bg-white/10 rounded-full" />
                                  </div>
                                  <span className="text-sm font-mono font-black text-slate-300">{count} / {total}</span>
                                </div>
                                <div className="h-3 bg-black/40 rounded-full overflow-hidden border border-white/5 p-0.5">
                                  <motion.div 
                                    className={`h-full ${colors[diff]} rounded-full`}
                                    initial={{ width: 0 }}
                                    animate={{ width: `${pct}%` }}
                                    transition={{ duration: 1, ease: "easeOut" }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <DecorBoard />
                    </div>
                  </div>
                </div>

                <div className="p-8 bg-slate-900/50 border-t border-white/5 shrink-0 flex flex-col items-center gap-6">
                  <button 
                    onClick={() => {
                      sounds.playClick();
                      setIsSettingsOpen(false);
                    }}
                    className="bg-accent text-secondary font-black px-12 py-4 rounded-2xl text-base uppercase tracking-[0.2em] hover:brightness-110 active:scale-95 transition-all shadow-xl shadow-accent/20 min-w-[280px]"
                  >
                    SAVE CHANGES
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {gameState.isPaused && screen === 'game' && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[100] bg-secondary/95 backdrop-blur-2xl flex flex-col items-center justify-center p-6"
            >
              <motion.div 
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.9, y: 20 }}
                className="glass p-8 sm:p-12 rounded-[40px] w-full max-w-md neo-shadow flex flex-col items-center text-center gap-8 border border-warning/20"
              >
                <div className="bg-warning/20 p-6 rounded-full border border-warning/30 animate-pulse">
                  <Pause className="w-12 h-12 text-warning fill-current" />
                </div>
                <div className="space-y-2">
                  <h2 className="text-4xl font-black text-white italic tracking-tighter uppercase underline decoration-warning/30 underline-offset-8">Game Paused</h2>
                  <p className="text-slate-400 font-bold uppercase tracking-[0.2em] text-xs">Ready whenever you are</p>
                </div>
                <div className="w-full space-y-3 pt-4">
                  <button 
                    onClick={() => {
                      sounds.playClick();
                      togglePause();
                    }}
                    className="w-full bg-accent text-secondary font-black py-4 rounded-2xl transition-all hover:brightness-110 active:scale-95 text-xs uppercase tracking-[0.2em] flex items-center justify-center gap-3 shadow-lg shadow-accent/20"
                  >
                    <Play className="w-4 h-4 fill-current" /> RESUME GAME
                  </button>
                  
                  <div className="grid grid-cols-2 gap-3">
                    <button 
                      onClick={() => {
                        sounds.playClick();
                        setIsSettingsOpen(true);
                      }}
                      className="bg-white/5 hover:bg-white/10 text-slate-300 font-black py-3 rounded-lg transition-all text-xs uppercase tracking-wider border border-white/5 flex items-center justify-center gap-2"
                    >
                      <Settings className="w-3.5 h-3.5" /> Core Data
                    </button>
                    <button 
                      onClick={() => {
                        sounds.playClick();
                        setScreen('login');
                      }}
                      className="bg-white/5 hover:bg-white/10 text-slate-300 font-black py-3 rounded-lg transition-all text-xs uppercase tracking-wider border border-white/5 flex items-center justify-center gap-2"
                    >
                      <Home className="w-3.5 h-3.5" /> Sector 0
                    </button>
                  </div>

                  <p className="text-slate-500 font-bold text-xs uppercase tracking-[0.2em] pt-2">Expedition Timeline Preserved</p>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer className="w-full text-center py-6 opacity-30 mt-auto z-10 pointer-events-none">
        <p className="text-xs text-slate-500 font-black uppercase tracking-[0.2em]">
          Mind the Blank • Phase 01 • Unified Simulation Engine
        </p>
      </footer>
    </div>



    {/* Global Audio & Settings Controls - Moved outside of relative container to fix viewport position */}
    <div className="fixed top-6 right-6 z-[150] flex items-center gap-3 pointer-events-auto">
      <motion.button 
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.9 }}
        onClick={() => {
          sounds.playClick();
          const newMute = !gameState.isMuted;
          setGameState(prev => ({ ...prev, isMuted: newMute }));
          sounds.setMuted(newMute);
          if (!newMute) sounds.playBGM();
        }}
        className={`w-12 h-12 rounded-2xl border backdrop-blur-xl transition-all shadow-2xl flex items-center justify-center ${gameState.isMuted ? 'bg-danger/20 border-danger/40 text-danger shadow-danger/20' : 'bg-slate-900/80 border-white/10 text-white shadow-black/40 hover:bg-slate-800'}`}
        style={{ width: '48px', height: '48px' }}
        title={gameState.isMuted ? "Unmute Music" : "Mute Music"}
      >
        {gameState.isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
      </motion.button>
      <motion.button 
        whileHover={{ scale: 1.1, rotate: 90 }}
        whileTap={{ scale: 0.9 }}
        onClick={() => {
          sounds.playClick();
          setIsSettingsOpen(true);
        }}
        className="w-12 h-12 rounded-2xl bg-slate-900/80 border border-white/10 text-white backdrop-blur-xl transition-all hover:bg-slate-800 shadow-2xl shadow-black/40 flex items-center justify-center"
        style={{ width: '48px', height: '48px' }}
        title="Game Settings"
      >
        <Settings className="w-5 h-5" />
      </motion.button>
    </div>
  </>
);
}
