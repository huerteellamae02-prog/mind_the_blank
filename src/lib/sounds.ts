export type BGMStyle = 'PUZZLE_BGM' | 'MIND_THE_BLANK' | 'SPACE_CHAMBER' | 'CYBER_PULSE' | 'LOGIC_GRID' | 'ZEN_FLOW';

class SoundEngine {
  // SFX Elements
  private sfxCorrect: HTMLAudioElement | null = null;
  private sfxIncorrect: HTMLAudioElement | null = null;
  private sfxStart: HTMLAudioElement | null = null;
  private sfxWin: HTMLAudioElement | null = null;
  private sfxClick: HTMLAudioElement | null = null;
  private sfxWrong: HTMLAudioElement | null = null;

  // Single persistent HTML5 Audio element for background music
  private bgmAudio: HTMLAudioElement | null = null;

  // Set of identical MP3 files hosted at different candidate URLs to exhaustively bypass any sandboxing / CORS blocks
  private bgmPaths: string[] = [
    "/assets/audio/background-music.mp3",
    "/assets/audio/ivanttraveso-music-for-puzzle-game-146738.mp3",
    "/ivanttraveso-music-for-puzzle-game-146738.mp3"
  ];
  private bgmPathIndex: number = 0;
  private bgmCrossOrigin: boolean = true;
  private activePlayPromise: Promise<void> | null = null;

  // State
  private volume: number = 0.5;
  private isMuted: boolean = false;
  private isUnlocked: boolean = false;
  private isPlayingBgm: boolean = false;

  // Synthesized soundtrack scheduling state
  private activeStyle: BGMStyle = 'MIND_THE_BLANK';
  private isSequencerRunning: boolean = false;
  private synthGain: GainNode | null = null;
  private currentSchedulerId: any = null;
  private nextNoteTime: number = 0.0;
  private currentBeat: number = 0;
  private beatsPerLoop: number = 32;
  private noiseBuffer: AudioBuffer | null = null;
  private startTime: number = 0.0;
  private scheduledSteps: number = 0;

  // Web Audio Context (For backing synthesized sounds and dynamic music BGM)
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ultraLoudMode: boolean = false;
  private activeOscillatorCount: number = 0;

  constructor() {
    if (typeof window !== "undefined") {
      try {
        console.log("[SoundEngine] Starting pure HTML5 SoundEngine singleton setup...");

        // Initialize background music element with a self-healing setup
        this.initBgmAudio();

        // Run fetch diagnostics on all paths to instantly detect and report index.html redirects, CORS blocks, or 404s
        this.bgmPaths.forEach(path => {
          fetch(path)
            .then(res => {
              console.log(`[SoundEngine Diagnostics] path="${path}" HTTP response:`, {
                status: res.status,
                contentType: res.headers.get("content-type"),
                contentLength: res.headers.get("content-length")
              });
              if (res.status === 200) {
                return res.text().then(text => {
                  if (text.trim().startsWith("<!DOCTYPE")) {
                    console.warn(`[SoundEngine Diagnostics] CRITICAL ALERT: path="${path}" is returning HTML ("<!DOCTYPE html>") instead of binary MP3 audio! Usually this is Vite's SPA index.html fallback for missing files.`);
                  } else {
                    console.log(`[SoundEngine Diagnostics] path="${path}" is verified as a valid binary file.`);
                  }
                });
              }
            })
            .catch(err => {
              console.error(`[SoundEngine Diagnostics] path="${path}" fetch failed:`, err);
            });
        });

        // Initialize standard HTML5 SFX objects
        this.sfxCorrect = new Audio("/assets/audio/correct.mp3");
        this.sfxIncorrect = new Audio("/assets/audio/incorrect.mp3");
        this.sfxStart = new Audio("/assets/audio/start.mp3");
        this.sfxWin = new Audio("/assets/audio/win.mp3");
        this.sfxClick = new Audio("/assets/audio/click.mp3");
        this.sfxWrong = new Audio("/assets/audio/wrong-answer.mp3");

        [this.sfxCorrect, this.sfxIncorrect, this.sfxStart, this.sfxWin, this.sfxClick, this.sfxWrong].forEach(a => {
          if (a) {
            a.preload = "auto";
          }
        });

        // 3-second diagnostic logger for the single HTML5 Audio element
        setInterval(() => {
          this.logStatus();
        }, 3000);

        // Register window interaction listener to handle unlock and first-tap BGM start
        const handleStartInteraction = () => {
          console.log("[SoundEngine] First user gesture hook triggered. Unlocking audio system and starting BGM...");
          this.unlock();
          if (!this.isMuted) {
            this.playBGM();
          }
          ["pointerdown", "click", "touchstart", "keydown"].forEach(e => {
            window.removeEventListener(e, handleStartInteraction);
          });
        };

        ["pointerdown", "click", "touchstart", "keydown"].forEach(e => {
          window.addEventListener(e, handleStartInteraction, { passive: true });
        });

      } catch (err) {
        console.warn("[SoundEngine] Constructor setup exception:", err);
      }
    }
  }

  /**
   * Initializes the BGM element. Supports optionally stripping crossorigin if blocks occur.
   */
  private initBgmAudio() {
    if (this.bgmAudio) {
      try {
        this.bgmAudio.pause();
      } catch {}
    }

    if (this.bgmPathIndex >= this.bgmPaths.length) {
      console.error("[SoundEngine] All BGM candidate paths exhausted. Loop fallback of path index back to 0.");
      this.bgmPathIndex = 0;
    }

    const path = this.bgmPaths[this.bgmPathIndex];
    const absoluteUrl = new URL(path, window.location.href).href;
    const useCrossOrigin = this.bgmCrossOrigin;

    console.log(`[SoundEngine] Initializing BGM: path="${path}" (resolved: "${absoluteUrl}"), index=${this.bgmPathIndex}, crossOrigin=${useCrossOrigin ? '"anonymous"' : "none"}`);

    this.bgmAudio = new Audio(absoluteUrl);
    this.bgmAudio.loop = true;
    this.bgmAudio.preload = "auto";
    this.bgmAudio.autoplay = false;
    if (useCrossOrigin) {
      this.bgmAudio.crossOrigin = "anonymous";
    }
    try {
      if (typeof (this.bgmAudio as any).playsInline !== "undefined") {
        (this.bgmAudio as any).playsInline = true;
      }
    } catch (err) {
      console.warn("[SoundEngine] Failed to set playsInline on bgmAudio:", err);
    }
    this.bgmAudio.volume = this.volume;
    this.bgmAudio.muted = this.isMuted;

    // Direct listener to handle failure and cycle
    this.bgmAudio.addEventListener("error", (e) => {
      const mediaError = this.bgmAudio?.error;
      console.warn(`[SoundEngine BGM ERROR EVENT] Path "${path}" failed with crossOrigin=${useCrossOrigin}:`, mediaError ? {
        code: mediaError.code,
        message: mediaError.message
      } : e);

      this.handleBgmFailure();
    });
  }

  /**
   * Dynamic fallback router swaps the active source across CORS-allowed/disallowed boundaries and candidate paths
   */
  private handleBgmFailure() {
    if (this.bgmCrossOrigin) {
      // First try same path but without CORS
      console.log(`[SoundEngine RECOVERY] Retrying same path "${this.bgmPaths[this.bgmPathIndex]}" WITHOUT crossOrigin...`);
      this.bgmCrossOrigin = false;
    } else {
      // Both CORS and non-CORS failed for this path. Advance to the next candidate URL.
      this.bgmPathIndex++;
      this.bgmCrossOrigin = true;
      if (this.bgmPathIndex < this.bgmPaths.length) {
        console.log(`[SoundEngine RECOVERY] Advancing to next candidate BGM path "${this.bgmPaths[this.bgmPathIndex]}"...`);
      } else {
        console.log(`[SoundEngine RECOVERY] All candidates failed. Resetting index to 0 for fallback loop.`);
        this.bgmPathIndex = 0;
      }
    }

    this.initBgmAudio();

    if (this.isPlayingBgm && this.bgmAudio) {
      console.log("[SoundEngine RECOVERY] Attempting play on new BGM candidate...");
      const p = this.bgmAudio.play();
      if (p !== undefined) {
        this.activePlayPromise = p;
        p.then(() => {
          console.log("[SoundEngine RECOVERY SUCCESS] Restored BGM playback successfully.");
        }).catch(err => {
          const isAbortOrInterrupted = err && (
            err.name === "AbortError" || 
            (err.message && err.message.includes("interrupted by"))
          );
          if (isAbortOrInterrupted) {
            console.log("[SoundEngine RECOVERY] BGM restore play promise was interrupted by a new pause/stop call. Bypassing.");
          } else {
            console.warn("[SoundEngine RECOVERY PLAY DELAYED] Failed to play new candidate instantly:", err.name, err.message);
          }
        }).finally(() => {
          if (this.activePlayPromise === p) {
            this.activePlayPromise = null;
          }
        });
      }
    }
  }

  /**
   * Diagnostic Tracker logs background music state every 3 seconds
   */
  private logStatus() {
    if (this.bgmAudio) {
      console.log(`--- [SoundEngine BGM Diagnostic Tracker] ---`);
      console.log(`  - Active Candidate Path: "${this.bgmPaths[this.bgmPathIndex]}"`);
      console.log(`  - Full Resolved Src: "${this.bgmAudio.src}"`);
      console.log(`  - Paused State: ${this.bgmAudio.paused}`);
      console.log(`  - CurrentTime: ${this.bgmAudio.currentTime.toFixed(4)}s`);
      console.log(`  - Volume: ${this.bgmAudio.volume}`);
      console.log(`  - Muted: ${this.bgmAudio.muted}`);
      console.log(`  - ReadyState: ${this.bgmAudio.readyState}`);
      console.log(`  - NetworkState: ${this.bgmAudio.networkState}`);
      console.log(`  - Tracker Flag: ${this.isPlayingBgm}`);
      console.log(`  - Interactive Unlock: ${this.isUnlocked}`);
      console.log(`--------------------------------------------`);
    } else {
      console.log("[SoundEngine BGM Diagnostic Tracker] bgmAudio is null or not instantiated.");
    }
  }

  private initCtx() {
    if (!this.ctx && typeof window !== "undefined") {
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
          
          this.masterGain = this.ctx.createGain();
          this.masterGain.connect(this.ctx.destination);
          
          this.updateMasterVolume();
          
          console.log("[SoundEngine SIGNAL CHAIN] Direct routing initialized cleanly: source -> gain -> destination.");
        }
      } catch (err) {
        console.warn("[SoundEngine] Backup AudioContext init failed:", err);
      }
    }
  }

  private updateMasterVolume() {
    if (this.masterGain && this.ctx) {
      // Clean amplification master gain: Normal mode: 2.0x, UltraLoud Mode: 3.5x boost
      const multiplier = this.ultraLoudMode ? 3.5 : 2.0;
      const targetVol = this.isMuted ? 0 : this.volume * multiplier;
      this.masterGain.gain.setValueAtTime(targetVol, this.ctx.currentTime);
      console.log(`[SoundEngine SIGNAL CHAIN] Master gain updated to: ${targetVol.toFixed(3)} (UltraLoud: ${this.ultraLoudMode})`);
    }
  }

  public isUltraLoud(): boolean {
    return this.ultraLoudMode;
  }

  public setUltraLoud(enabled: boolean) {
    this.ultraLoudMode = enabled;
    this.updateMasterVolume();
  }

  public getDiagnostics() {
    this.initCtx();
    const ctxState = this.ctx ? this.ctx.state : "none";
    const rawVolume = this.volume;
    const finalMasterGainVal = this.masterGain ? (this.isMuted ? 0 : rawVolume * (this.ultraLoudMode ? 3.5 : 2.0)) : 0;
    
    return {
      audioContextState: ctxState,
      masterVolumeSlider: rawVolume,
      finalMasterGainValue: finalMasterGainVal.toFixed(3),
      activeOscillatorCount: this.activeOscillatorCount,
      userInteractionUnlockStatus: this.isUnlocked,
      muteState: this.isMuted,
      ultraLoudModeState: this.ultraLoudMode ? 'ENABLED (350% Boost)' : 'DISABLED (Standard Direct)',
      destinationConnected: this.masterGain ? "YES -> Speakers" : "NO (Waiting gesture/init)",
    };
  }

  public emergencyTestTone(): string {
    console.log("[SoundEngine TEST] Triggering Maximum Volume Test Tone (440Hz sine beep)...");
    this.isUnlocked = true;
    this.isMuted = false;
    this.ultraLoudMode = true; // Turn on maximum safe boost
    
    this.initCtx();
    if (!this.ctx || !this.masterGain) {
      return "Error: AudioContext failed to initialize";
    }

    try {
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(e => console.error("Resume failed:", e));
      }

      this.updateMasterVolume();

      // Play a very loud, clean sine wave beep directly routed to masterGain
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const testGain = this.ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(440, now);

      testGain.gain.setValueAtTime(0.001, now);
      testGain.gain.linearRampToValueAtTime(0.85, now + 0.05); // Rapid clean attack
      testGain.gain.setValueAtTime(0.85, now + 0.35);
      testGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45); // Clean decay

      osc.connect(testGain);
      testGain.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + 0.45);

      this.activeOscillatorCount++;
      setTimeout(() => {
        if (this.activeOscillatorCount > 0) this.activeOscillatorCount--;
      }, 500);

      // Play soundtrack at raw maximum safe output instantly
      this.playBGM();

      return "MAX VOLUME TEST ENGAGED! Soundtrack boost active.";
    } catch (e: any) {
      return `Error: ${e.message || e}`;
    }
  }

  /**
   * Main soundtrack player using direct HTML5 speaker play
   */
  public async playBGM() {
    console.log(`[SoundEngine] playBGM() invoked. Style: ${this.activeStyle}, Volume: ${this.volume}, Muted: ${this.isMuted}, Unlock state: ${this.isUnlocked}`);

    if (this.isMuted) {
      console.log("[SoundEngine] playBGM bypassed. Component is currently muted.");
      this.pauseBGM();
      return;
    }

    if (!this.isUnlocked) {
      console.log("[SoundEngine] playBGM postponed. Waiting for first interactive click/touch to boot.");
      return;
    }

    if (this.bgmAudio && !this.bgmAudio.paused && !this.bgmAudio.ended) {
      console.log("[SoundEngine] BGM already playing. Skipping redundant play request.");
      this.isPlayingBgm = true;
      return;
    }

    this.isPlayingBgm = true;

    if (this.activeStyle === "PUZZLE_BGM") {
      // Pause any active synthesizer
      this.stopSequencer();

      if (!this.bgmAudio) {
        console.warn("[SoundEngine] bgmAudio HTML5 element is null. Restoring now...");
        this.initBgmAudio();
      }

      const audio = this.bgmAudio!;
      audio.muted = false;
      audio.volume = this.volume;

      // Avoid overlapping play calls if one is already in progress
      if (this.activePlayPromise) {
        console.log("[SoundEngine] BGM MP3 is already triggering or active. Skipping redundant play call.");
        return;
      }

      try {
        console.log(`[SoundEngine] Triggering raw HTML5 bgmAudio.play() call with source "${audio.src}"...`);
        const playPromise = audio.play();
        if (playPromise !== undefined) {
          this.activePlayPromise = playPromise;
          await playPromise;
          console.log("[SoundEngine SUCCESS] HTML5 bgmAudio.play() resolved successfully. Audio is now active and audible.");
        }
      } catch (err: any) {
        const isAbortOrInterrupted = err && (
          err.name === "AbortError" || 
          (err.message && err.message.includes("interrupted by"))
        );

        if (isAbortOrInterrupted) {
          console.log("[SoundEngine] BGM play() request was safely interrupted/cancelled by a parallel pause operation or state transition.");
        } else {
          console.error("[SoundEngine ERROR] HTML5 bgmAudio.play() failed:", err);
          this.handleBgmFailure();
        }
      } finally {
        this.activePlayPromise = null;
      }
    } else {
      // Pause HTML5 MP3 soundtrack if any is running
      if (this.bgmAudio) {
        try {
          this.bgmAudio.pause();
        } catch {}
      }
      this.startSequencer();
    }
  }

  public pauseBGM() {
    console.log("[SoundEngine] pauseBGM() executed.");
    this.isPlayingBgm = false;
    if (this.bgmAudio) {
      try {
        this.bgmAudio.pause();
      } catch (err) {
        console.warn("[SoundEngine] Error during bgmAudio.pause():", err);
      }
    }
    this.stopSequencer();
  }

  public restartBGM() {
    console.log("[SoundEngine] Resetting background music to 0.0s...");
    if (this.bgmAudio) {
      try {
        this.bgmAudio.currentTime = 0;
      } catch (err) {
        console.warn("[SoundEngine] Error during resetting currentTime:", err);
      }
    }
    this.playBGM();
  }

  public updateBGMVolume(val: number) {
    console.log(`[SoundEngine] Volume slider update to: ${val}`);
    this.volume = val;
    if (this.bgmAudio) {
      try {
        // Boost HTML5 player volume by up to 200% safely, keeping it capped at standard hardware ceiling (1.0)
        this.bgmAudio.volume = Math.min(1.0, val * 2.0);
      } catch (err) {
        console.warn("[SoundEngine] Error setting bgmAudio volume:", err);
      }
    }
    this.updateSynthVolume();
  }

  public setVolume(val: number) {
    this.updateBGMVolume(val);
  }

  public setMuted(isMuted: boolean) {
    console.log(`[SoundEngine] setMuted invoked: ${isMuted}`);
    this.isMuted = isMuted;

    if (this.bgmAudio) {
      try {
        this.bgmAudio.muted = isMuted;
      } catch (err) {
        console.warn("[SoundEngine] Error setting bgmAudio muted state:", err);
      }
    }
    
    this.updateSynthVolume();

    if (isMuted) {
      if (this.bgmAudio) {
        try {
          this.bgmAudio.pause();
        } catch {}
      }
      this.stopSequencer();
    } else {
      this.playBGM();
    }
  }

  /**
   * Explicit client-side unlock command called on click/touch/keypress events
   */
  public unlock() {
    console.log("[SoundEngine] unlock() invoked. Explicitly verifying AudioContext initialization and triggering speaker unlock...");
    this.isUnlocked = true;
    this.initCtx();
    
    if (this.ctx) {
      if (this.ctx.state === "suspended") {
        console.log(`[SoundEngine] AudioContext state is suspended. Requesting explicit context resume()...`);
        this.ctx.resume()
          .then(() => {
            console.log(`[SoundEngine SUCCESS] AudioContext resume resolved successfully. Node state: ${this.ctx?.state}`);
          })
          .catch((err) => {
            console.warn("[SoundEngine ERROR] AudioContext resume rejected:", err);
          });
      } else {
        console.log(`[SoundEngine] AudioContext is already active. state: "${this.ctx.state}"`);
      }
    }

    // Unlock the audio system on first user interaction; do not autoplay on page load.
    // BGM playback will be explicitly started by app controls after interaction.

    // Unlock standard HTML5 SFX elements with boosted scale
    [this.sfxCorrect, this.sfxIncorrect, this.sfxStart, this.sfxWin, this.sfxClick, this.sfxWrong].forEach(a => {
      if (a) {
        try {
          a.muted = false;
          a.volume = Math.min(1.0, this.volume * 2.2);
          const p = a.play();
          if (p !== undefined) {
            p.then(() => {
              a.pause();
              a.currentTime = 0;
            }).catch((err) => {
              console.log(`[SoundEngine] HTML5 elements unlock aborted for SFX:`, err.name);
            });
          }
        } catch (e) {
          console.warn("[SoundEngine] SFX dynamic unlock check caught exception:", e);
        }
      }
    });
  }

  public setBGMStyle(style: BGMStyle) {
    console.log(`[SoundEngine] setBGMStyle requested: "${style}"`);
    if (this.activeStyle === style) return;

    const wasPlaying = this.isPlayingBgm;
    this.pauseBGM();

    this.activeStyle = style;

    if (wasPlaying) {
      this.playBGM();
    }
  }

  public getBGMStyle(): BGMStyle {
    return this.activeStyle;
  }

  private updateSynthVolume() {
    this.initCtx();
    if (this.synthGain) {
      // Maintain a clean balanced base line for individual notes.
      // MasterGain cleanly scales/amplifies the final speaker sum.
      const baseVol = this.isMuted ? 0 : 1.0;
      this.synthGain.gain.setValueAtTime(baseVol, this.ctx ? this.ctx.currentTime : 0);
    }
    this.updateMasterVolume();
  }

  private getNoiseBuffer(): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    this.initCtx();
    if (!this.ctx) throw new Error("AudioContext not available");
    const bufferSize = this.ctx.sampleRate * 2; // 2 seconds
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return this.noiseBuffer;
  }

  private mtof(midi: number): number {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  private getBassPitch(note: number): number {
    let p = note;
    while (p > 52) p -= 12;
    while (p < 36) p += 12;
    return p;
  }

  private getTempoForStyle(style: BGMStyle): number {
    switch (style) {
      case 'MIND_THE_BLANK': return 115; // Upbeat disco-pop groove (115 BPM)
      case 'SPACE_CHAMBER': return 112;  // Cosmic star-chime disco (112 BPM)
      case 'CYBER_PULSE': return 114;   // Retro clavinet pop funk (114 BPM)
      case 'LOGIC_GRID': return 110;    // Neon brass tech-funk (110 BPM)
      case 'ZEN_FLOW': return 98;       // Relaxed retro-soul lounge disco (98 BPM)
      default: return 112;
    }
  }

  private startSequencer() {
    this.initCtx();
    if (!this.ctx) return;

    if (this.isSequencerRunning) return;
    this.isSequencerRunning = true;
    console.log(`[SoundEngine Synth] Starting procedural Web Audio sequencer for: "${this.activeStyle}"`);

    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }

    if (!this.synthGain) {
      this.synthGain = this.ctx.createGain();
      // Direct clean signal chain: source -> synthGain -> masterGain -> destination
      this.synthGain.connect(this.masterGain || this.ctx.destination);
    }
    this.updateSynthVolume();

    // Mathematically lock starting state
    const now = this.ctx.currentTime;
    this.startTime = now + 0.05; // start slightly in the future to allow initialization lookahead
    this.scheduledSteps = 0;

    this.currentSchedulerId = setInterval(() => {
      this.scheduleLoop();
    }, 25);
  }

  private stopSequencer() {
    this.isSequencerRunning = false;
    if (this.currentSchedulerId) {
      clearInterval(this.currentSchedulerId);
      this.currentSchedulerId = null;
    }
    console.log("[SoundEngine Synth] Sequencer deactivated.");
  }

  private scheduleLoop() {
    if (!this.ctx) return;
    const tempo = this.getTempoForStyle(this.activeStyle);
    const stepDuration = 15.0 / tempo;
    const lookahead = 0.100; // 100ms lookahead

    const now = this.ctx.currentTime;

    // Help catch up if we fell behind (e.g. background tab suspension/sleep)
    const currentAbsoluteStep = Math.floor((now - this.startTime) / stepDuration);
    if (this.scheduledSteps < currentAbsoluteStep) {
      this.scheduledSteps = currentAbsoluteStep;
    }

    // Schedule any steps that fall within our lookahead window
    while (true) {
      const stepTime = this.startTime + this.scheduledSteps * stepDuration;
      if (stepTime < now + lookahead) {
        const stepInLoop = this.scheduledSteps % 128; // The whole 32-beat song loop (8 bars of 4/4)
        this.scheduleNote(stepInLoop, stepTime);
        this.scheduledSteps++;
      } else {
        break;
      }
    }
  }

  private advanceBeat() {
    // Deprecated legacy helper, kept as no-op to avoid breaking any other methods
  }

  private scheduleNote(step: number, time: number) {
    const beat = step * 0.25;
    const stepInLoop = step % 128; // The whole 32-beat song loop (8 bars of 4/4)
    const relativeStep = step % 32; // Over an 8-beat block (2 bars, chord duration)
    const chordIndex = Math.floor(stepInLoop / 32); // 0, 1, 2, 3 for 4 chord blocks
    
    const pulseVol = this.volume;

    if (this.activeStyle === 'MIND_THE_BLANK') {
      // 1. SIGNATURE DISCO-POP: FUNKY GUITARS & WALKING OCTAVES (Tempo 115)
      // Chord progression: Am9 -> Dm9 -> G13 -> Cmaj9
      let chord: number[] = [57, 60, 64, 67, 71]; // Am9
      if (chordIndex === 1) {
        chord = [62, 65, 69, 72, 76]; // Dm9
      } else if (chordIndex === 2) {
        chord = [67, 71, 74, 78, 81]; // G13
      } else if (chordIndex === 3) {
        chord = [60, 64, 67, 71, 74]; // Cmaj9
      }

      // -----------------------------------------------------------------------
      // A. SOFT DISCO DRUMS (Strict metronome-accurate four-on-the-floor)
      // -----------------------------------------------------------------------
      if (relativeStep % 4 === 0) {
        this.playKick(time, pulseVol * 0.95);
      }

      // Snappy claps strictly on backbeats 2 & 4
      if (relativeStep === 4 || relativeStep === 12 || relativeStep === 20 || relativeStep === 28) {
        this.playClap(time, pulseVol * 0.85);
      }

      // Consistent off-beat open hi-hat + rapid shaker sixteenth-note roll on bars turn
      const isLoopTurn = (stepInLoop >= 120); // Last 8 steps of the 8-bar main loop
      if (relativeStep % 4 === 2) {
        this.playNoiseSFX(time, 0.08, pulseVol * 0.16); // Louder open hat on turnaround
      } else if (step % 2 === 1) {
        const tickVol = isLoopTurn ? 0.09 : 0.07;
        this.playNoiseSFX(time, isLoopTurn ? 0.012 : 0.02, pulseVol * tickVol);
      }

      // -----------------------------------------------------------------------
      // B. VOX HYPE CHIPS (Excitement accents on phrase turns - strictly on bar bounds)
      // -----------------------------------------------------------------------
      if (stepInLoop === 16) {
        this.playVocalChop('woo', time, pulseVol * 0.55);
      } else if (stepInLoop === 48) {
        this.playVocalChop('hey', time, pulseVol * 0.60);
      } else if (stepInLoop === 80) {
        this.playVocalChop('woo', time, pulseVol * 0.55);
      } else if (stepInLoop === 112) {
        this.playVocalChop('hey', time, pulseVol * 0.65);
      }

      // -----------------------------------------------------------------------
      // C. CHORD PADS WITH FLOWING AUTOMATED PUMP
      // -----------------------------------------------------------------------
      if (relativeStep === 0) {
        this.playPadChord(chord, time, 7.8, pulseVol * 0.18);
      }

      // -----------------------------------------------------------------------
      // D. SYNCOPATED FUNK-GUITAR "STAB" STRUMS (Quantized to 8th note grid)
      // -----------------------------------------------------------------------
      // Stabs are strictly restricted to 8th-note steps to eliminate loose dragging drift
      const guitarSteps = [0, 2, 6, 8, 10, 14, 16, 18, 22, 24, 26, 30];
      if (guitarSteps.includes(relativeStep)) {
        const guitarChord = chord.slice(1, 4).map(note => note + 12);
        const guitarPan = relativeStep % 3 === 0 ? -0.35 : 0.35;
        // Play stabs as tight, synchronized digital block chords
        guitarChord.forEach((note) => {
          this.playPluckNote(note, time, pulseVol * 0.14, 'triangle', 2200, guitarPan);
        });
      }

      // -----------------------------------------------------------------------
      // E. BOUNCY WALKING DISCO OCTAVE BASSLINE (Tightly locked to kick drum)
      // -----------------------------------------------------------------------
      if (relativeStep % 2 === 0) {
        const root = chord[0];
        const bassRoot = this.getBassPitch(root);
        const isOctaveUp = (relativeStep % 4 === 2);
        const bassPitch = isOctaveUp ? bassRoot + 12 : bassRoot;
        const bassVol = (relativeStep === 0 || relativeStep === 16) ? 0.65 : 0.55;
        this.playSubBass(bassPitch, time, 0.12, pulseVol * bassVol);
      }

      // -----------------------------------------------------------------------
      // F. BRIGHT SATISFYING MELODY THEME (Starts and ends exactly on musical bars)
      // -----------------------------------------------------------------------
      const leadSteps = [0, 4, 6, 10, 12, 16, 20, 22, 26, 28];
      if (leadSteps.includes(relativeStep)) {
        const pentatonic = [72, 74, 76, 79, 81, 84]; // C major pentatonic
        const octOffset = (chordIndex === 2 || chordIndex === 3) ? 12 : 0;
        const noteIndex = (relativeStep + chordIndex * 2) % pentatonic.length;
        const midiNote = pentatonic[noteIndex] + octOffset;
        const panVal = relativeStep % 4 === 0 ? -0.25 : 0.25;
        this.playPluckNote(midiNote, time, pulseVol * 0.18, 'sine', 2200, panVal);
      }
    } 
    else if (this.activeStyle === 'SPACE_CHAMBER') {
      // 2. COSMIC SPACE DISCO: SUN-CHIMES & MUSIC BOX CASCADES (Tempo 112)
      // Progression: Fmaj7 -> G6 -> Am7 -> Cmaj7
      let chord = [65, 69, 72, 76]; // Fmaj7
      if (chordIndex === 1) {
        chord = [67, 71, 74, 78]; // G6
      } else if (chordIndex === 2) {
        chord = [69, 72, 76, 79]; // Am7
      } else if (chordIndex === 3) {
        chord = [60, 64, 67, 71]; // Cmaj7
      }

      // -----------------------------------------------------------------------
      // A. DISCO DRUMS & AMBIENT SPACE HAT (Quantized, zero delay)
      // -----------------------------------------------------------------------
      if (relativeStep % 4 === 0) {
        this.playKick(time, pulseVol * 0.90);
      }
      
      // Snappy backbeats 2 & 4
      if (relativeStep === 4 || relativeStep === 12 || relativeStep === 20 || relativeStep === 28) {
        this.playClap(time, pulseVol * 0.75); 
      }

      if (step % 2 === 1) {
        this.playNoiseSFX(time, 0.02, pulseVol * 0.15); // Gentle airy cosmic shaker
      }

      // -----------------------------------------------------------------------
      // B. COSMIC PAD SWEEPS
      // -----------------------------------------------------------------------
      if (relativeStep === 0) {
        this.playPadChord(chord, time, 7.8, pulseVol * 0.18);
      }

      // -----------------------------------------------------------------------
      // C. WATERFALL OF SPARKLING STAR CHIMES (Arpeggios cascading down)
      // -----------------------------------------------------------------------
      if (step % 2 === 0) {
        const cascadePattern = [0, 2, 1, 3, 2, 0, 1, 3, 2, 1, 3, 0, 1, 2, 0, 3];
        const stepIndex = relativeStep % cascadePattern.length;
        const noteVal = chord[cascadePattern[stepIndex]] + 24; // High pitch chime bells
        const panValue = step % 4 === 0 ? -0.4 : 0.4;
        this.playPluckNote(noteVal, time, pulseVol * 0.22, 'sine', 2500, panValue);
      }

      // -----------------------------------------------------------------------
      // D. COSMIC SPACE BASS (Tight, synchronized eighth note space bass)
      // -----------------------------------------------------------------------
      if (relativeStep % 2 === 0) {
        const root = chord[0];
        const bassRoot = this.getBassPitch(root);
        const isOctaveUp = (relativeStep % 4 === 2);
        const bassPitch = isOctaveUp ? bassRoot + 12 : bassRoot;
        this.playSubBass(bassPitch, time, 0.14, pulseVol * 0.55);
      }

      // -----------------------------------------------------------------------
      // E. TRANSITIONS (Magical rise effect right before bar bounds)
      // -----------------------------------------------------------------------
      if (stepInLoop === 60 || stepInLoop === 124) {
        this.playRiserEffect(time, 1.8, 380, 1100, pulseVol * 0.06);
      }
    } 
    else if (this.activeStyle === 'CYBER_PULSE') {
      // 3. PLAYFUL RETRO CLAV: KEYBOARD FUNK (Tempo 114)
      // Progression: Cmaj7 -> Gsus4 -> Am7 -> Fadd9
      let chord = [60, 64, 67, 71]; // Cmaj7
      if (chordIndex === 1) {
        chord = [59, 62, 67, 72]; // Gsus4
      } else if (chordIndex === 2) {
        chord = [57, 60, 64, 67]; // Am7
      } else if (chordIndex === 3) {
        chord = [53, 57, 60, 64, 69]; // Fadd9
      }

      // -----------------------------------------------------------------------
      // A. RETRO POP BEAT & SHUFFLE
      // -----------------------------------------------------------------------
      if (relativeStep % 4 === 0) {
        this.playKick(time, pulseVol * 0.95);
      }
      if (relativeStep === 4 || relativeStep === 12 || relativeStep === 20 || relativeStep === 28) {
        this.playPluckNote(84, time, pulseVol * 0.12, 'sine', 1600); // Sharp retro rimclick
        this.playClap(time, pulseVol * 0.55); // Snappy aligned backbeat clap
      }
      if (step % 2 === 1) {
        this.playNoiseSFX(time, 0.018, pulseVol * 0.15); // Steady shakers
      }

      // -----------------------------------------------------------------------
      // B. BACKDROP
      // -----------------------------------------------------------------------
      if (relativeStep === 0) {
        this.playPadChord(chord, time, 7.8, pulseVol * 0.16);
      }

      // -----------------------------------------------------------------------
      // C. THE RETRO CLAVINET (Groovy, 8th-note quantized chord rolls)
      // -----------------------------------------------------------------------
      const clavPattern = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30];
      if (clavPattern.includes(relativeStep)) {
        const index = relativeStep % chord.length;
        const noteToPlay = chord[index] + 12;
        const panValue = relativeStep % 3 === 0 ? -0.25 : 0.25;
        this.playPluckNote(noteToPlay, time, pulseVol * 0.20, 'triangle', 1800, panValue); // Clavinet filter tone
      }

      // -----------------------------------------------------------------------
      // D. ELECTRIFIED BOUNCY BASS (Quantized bouncy bass)
      // -----------------------------------------------------------------------
      if (relativeStep % 2 === 0) {
        const root = chord[0];
        const bassRoot = this.getBassPitch(root);
        const isOctaveUp = (relativeStep % 4 === 2);
        const bassPitch = isOctaveUp ? bassRoot + 12 : bassRoot;
        this.playSubBass(bassPitch, time, 0.15, pulseVol * 0.6);
      }

      // -----------------------------------------------------------------------
      // E. BRIGHT RETRO MELODY ACCENTS
      // -----------------------------------------------------------------------
      const leadMel = [1, 5, 9, 13, 17, 21, 25, 29];
      if (leadMel.includes(relativeStep)) {
        const leadNote = chord[(relativeStep * 2) % chord.length] + 24;
        this.playPluckNote(leadNote, time, pulseVol * 0.16, 'sine', 2000, 0.2);
      }
    } 
    else if (this.activeStyle === 'LOGIC_GRID') {
      // 4. NEON SYNTH-FUNK: TICKING BRASSWORKS (Tempo 110)
      // Progression: Dm7 -> Em7 -> Fmaj7 -> G7
      let chord = [62, 65, 69, 72]; // Dm7
      if (chordIndex === 1) {
        chord = [64, 67, 71, 74]; // Em7
      } else if (chordIndex === 2) {
        chord = [65, 69, 72, 76]; // Fmaj7
      } else if (chordIndex === 3) {
        chord = [67, 71, 74, 77]; // G7
      }

      // -----------------------------------------------------------------------
      // A. TICK-TOCK RHYTHM & STEADY BACKBEAT (Quantized ticks and clap)
      // -----------------------------------------------------------------------
      if (step % 4 === 0) {
        this.playPluckNote(85, time, pulseVol * 0.12, 'sine', 2000, -0.2); // left click-tick
      }
      if (step % 4 === 2) {
        this.playPluckNote(89, time, pulseVol * 0.10, 'sine', 2000, 0.2); // right click-tick
      }

      if (relativeStep % 4 === 0) {
        this.playKick(time, pulseVol * 0.90);
      }
      if (relativeStep === 4 || relativeStep === 12 || relativeStep === 20 || relativeStep === 28) {
        this.playClap(time, pulseVol * 0.7);
      }

      // -----------------------------------------------------------------------
      // B. NEON SYNTH-BRASS STABS
      // -----------------------------------------------------------------------
      const brassSteps = [0, 6, 12, 18, 24, 30];
      if (brassSteps.includes(relativeStep)) {
        chord.slice(1, 4).forEach((note) => {
          this.playPluckNote(note + 12, time, pulseVol * 0.12, 'triangle', 1500, 0.0);
        });
      }

      // -----------------------------------------------------------------------
      // C. BRAIN CHIP CHINESE/PENTATONIC PLUCKS (Perfect 8th note flow)
      // -----------------------------------------------------------------------
      const pluckPattern = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30];
      if (pluckPattern.includes(relativeStep)) {
        const chordInd = (relativeStep * 2) % chord.length;
        const midiNote = chord[chordInd] + 24;
        this.playPluckNote(midiNote, time, pulseVol * 0.18, 'sine', 2400, 0.35);
      }

      if (relativeStep === 0) {
        this.playPadChord(chord, time, 7.8, pulseVol * 0.15);
      }

      // -----------------------------------------------------------------------
      // D. DRIVING SYNTH BASS (Solid synchronized walking bass)
      // -----------------------------------------------------------------------
      if (relativeStep % 2 === 0) {
        const root = chord[0];
        const bassRoot = this.getBassPitch(root);
        const isOctaveUp = (relativeStep % 4 === 2);
        const bassPitch = isOctaveUp ? bassRoot + 12 : bassRoot;
        this.playSubBass(bassPitch, time, 0.13, pulseVol * 0.6);
      }
    } 
    else if (this.activeStyle === 'ZEN_FLOW') {
      // 5. Retro Soul Lounge: Lazy Rhodes Chills (Tempo 98)
      // Progression: Am7 -> G6 -> Fmaj7 -> E7(#9)
      let chord = [57, 60, 64, 67]; // Am7
      if (chordIndex === 1) {
         chord = [55, 59, 62, 66]; // G6
      } else if (chordIndex === 2) {
         chord = [53, 57, 60, 64]; // Fmaj7
      } else if (chordIndex === 3) {
         chord = [52, 56, 59, 62, 68]; // E7(#9)
      }

      // -----------------------------------------------------------------------
      // A. CHILLOUT GROOVE (Cozy soft clap on 2 & 4)
      // -----------------------------------------------------------------------
      if (relativeStep % 4 === 0) {
        this.playKick(time, pulseVol * 0.85); // Very soft cozy kick
      }
      if (relativeStep === 4 || relativeStep === 12 || relativeStep === 20 || relativeStep === 28) {
        this.playPluckNote(80, time, pulseVol * 0.12, 'sine', 1100); // Warm cozy rim tap
        this.playNoiseSFX(time, 0.04, pulseVol * 0.03); // Soft brush-stroke shaker
        this.playClap(time, pulseVol * 0.35); // Smooth, soft cozy clap
      }

      // -----------------------------------------------------------------------
      // B. WARM RHODES CHORD PAD
      // -----------------------------------------------------------------------
      if (relativeStep === 0) {
        this.playPadChord(chord, time, 7.8, pulseVol * 0.20); // Elegant, wide stereo Rhodes
      }

      // -----------------------------------------------------------------------
      // C. LAZY BASSOUTLINE
      // -----------------------------------------------------------------------
      if (relativeStep % 4 === 0) {
        const bassRoot = this.getBassPitch(chord[0]);
        this.playSubBass(bassRoot, time, 0.18, pulseVol * 0.55);
      }

      // -----------------------------------------------------------------------
      // D. WIND CHIME RAIN DROPS (Synchronized arpeggios, zero delay/drift)
      // -----------------------------------------------------------------------
      const chimeSteps = [2, 6, 8, 14, 18, 20, 26, 30];
      if (chimeSteps.includes(relativeStep)) {
        const index = relativeStep % chord.length;
        const first = chord[index] + 24;
        const second = chord[(index + 1) % chord.length] + 36;
        const panValue = relativeStep % 4 === 0 ? -0.4 : 0.4;

        this.playPluckNote(first, time, pulseVol * 0.14, 'sine', 2100, panValue);

        // Aligned with the BPM grid of 98 BPM (strictly scheduled 1 16th step later)
        const tempo = this.getTempoForStyle(this.activeStyle);
        const stepDuration = 15.0 / tempo;
        this.playPluckNote(second, time + stepDuration, pulseVol * 0.10, 'sine', 2200, -panValue);
      }

      // -----------------------------------------------------------------------
      // E. SOOTHING TRANSITIONS
      // -----------------------------------------------------------------------
      if (stepInLoop === 64) {
        this.playVocalChop('ah', time, pulseVol * 0.55); // Soothing sigh transition
      }
    }
  }

  private playPadChord(notes: number[], time: number, duration: number, volume: number) {
    if (!this.ctx) return;
    try {
      const tempo = this.getTempoForStyle(this.activeStyle);
      const beatDuration = 60 / tempo; // Compute real beat pacing

      notes.forEach(note => {
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();
        const filter = this.ctx!.createBiquadFilter();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(this.mtof(note), time);

        // Keep cutoff around 1.2 kHz to make sure sound is soft, warm, and sweet
        const trackingCutoff = this.mtof(note) * 1.5;
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(trackingCutoff, time);
        filter.frequency.exponentialRampToValueAtTime(trackingCutoff * 1.2, time + duration * 0.5);
        filter.frequency.exponentialRampToValueAtTime(trackingCutoff * 0.8, time + duration);

        gain.gain.setValueAtTime(0.001, time);
        gain.gain.linearRampToValueAtTime(volume / notes.length, time + 0.8); // Quicker attack for rhythmic feel
        gain.gain.setValueAtTime(volume / notes.length, time + duration - 1.0);
        gain.gain.exponentialRampToValueAtTime(0.001, time + duration); // Smooth release

        // Genuinely automate sidechain ducking "pump" synchronized with the BPM!
        if (this.activeStyle === 'MIND_THE_BLANK' || this.activeStyle === 'CYBER_PULSE') {
          for (let offset = 0; offset < duration; offset += beatDuration) {
            const beatTime = time + offset;
            if (beatTime > time + 0.05 && beatTime < time + duration - 0.2) {
              // Create the classic electronic sidechain pumping curve
              gain.gain.setValueAtTime(volume / notes.length, beatTime - 0.04);
              gain.gain.exponentialRampToValueAtTime((volume / notes.length) * 0.12, beatTime + 0.05); // Rapid compression dip
              gain.gain.exponentialRampToValueAtTime(volume / notes.length, beatTime + 0.22); // Release curve
            }
          }
        }

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.synthGain || this.masterGain || this.ctx!.destination);

        osc.start(time);
        osc.stop(time + duration + 0.2);

        this.activeOscillatorCount++;
        setTimeout(() => {
          if (this.activeOscillatorCount > 0) this.activeOscillatorCount--;
        }, Math.floor((duration + 0.3) * 1000));
      });
    } catch {}
  }

  private playPluckNote(note: number, time: number, volume: number, type: 'sine' | 'triangle' | 'square' = 'sine', filterCutoff: number = 2000, pan: number = 0) {
    if (!this.ctx) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = type;
      osc.frequency.setValueAtTime(this.mtof(note), time);

      // Filtered to give a sweet, wooden, organic response without shrill high peaks
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(3000, Math.max(filterCutoff, this.mtof(note) * 2.0)), time);
      filter.Q.setValueAtTime(0.8, time);

      gain.gain.setValueAtTime(volume, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.35); // Rapid clean pluck decay

      osc.connect(filter);

      // Stereo field panning for amazing spatial width when supported!
      if (pan !== 0 && (this.ctx as any).createStereoPanner) {
        const panner = (this.ctx as any).createStereoPanner();
        panner.pan.setValueAtTime(pan, time);
        filter.connect(panner);
        panner.connect(gain);
      } else {
        filter.connect(gain);
      }

      gain.connect(this.synthGain || this.masterGain || this.ctx.destination);

      osc.start(time);
      osc.stop(time + 0.4);

      this.activeOscillatorCount++;
      setTimeout(() => {
        if (this.activeOscillatorCount > 0) this.activeOscillatorCount--;
      }, 500);
    } catch {}
  }

  private playClap(time: number, volume: number) {
    if (!this.ctx) return;
    try {
      const noiseBuffer = this.getNoiseBuffer();
      
      // Synthesize pop clap: Triple rapid micro-bursts followed by a bandpass-filtered tail
      const microBursts = [0.0, 0.010, 0.020];
      microBursts.forEach(offset => {
        const noise = this.ctx!.createBufferSource();
        noise.buffer = noiseBuffer;

        const filter = this.ctx!.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1300, time + offset);
        filter.Q.setValueAtTime(3.0, time + offset); // broader spectrum

        const gain = this.ctx!.createGain();
        gain.gain.setValueAtTime(volume * 0.75, time + offset); // Increased snap
        gain.gain.exponentialRampToValueAtTime(0.001, time + offset + 0.015);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.synthGain || this.masterGain || this.ctx!.destination);

        noise.start(time + offset);
        noise.stop(time + offset + 0.022);
      });

      // Main tail burst
      const tailOffset = 0.030;
      const noise = this.ctx.createBufferSource();
      noise.buffer = noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1200, time + tailOffset);
      filter.Q.setValueAtTime(1.8, time + tailOffset); // Wide, lush snarey texture

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume * 1.35, time + tailOffset); // Thicker tail!
      gain.gain.exponentialRampToValueAtTime(0.001, time + tailOffset + 0.20); // Longer tail

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.synthGain || this.masterGain || this.ctx.destination);

      noise.start(time + tailOffset);
      noise.stop(time + tailOffset + 0.22);

      this.activeOscillatorCount += 4;
      setTimeout(() => {
        if (this.activeOscillatorCount >= 4) this.activeOscillatorCount -= 4;
      }, 250);
    } catch {}
  }

  private playVocalChop(type: 'hey' | 'woo' | 'ah', time: number, volume: number) {
    if (!this.ctx) return;
    try {
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter1 = this.ctx.createBiquadFilter();
      const filter2 = this.ctx.createBiquadFilter();

      // Setup formant filters to simulate human vowel resonances
      filter1.type = 'bandpass';
      filter2.type = 'bandpass';

      if (type === 'hey') {
         // Sawtooth is perfect for vocal "eh" / "ay" buzzy vocal fry
         osc.type = 'sawtooth';
         osc.frequency.setValueAtTime(160, time);
         osc.frequency.linearRampToValueAtTime(140, time + 0.12);

         osc2.type = 'triangle'; // Sub-vocal warmth
         osc2.frequency.setValueAtTime(320, time);
         osc2.frequency.linearRampToValueAtTime(280, time + 0.12);

         // Formant 1: around 800Hz, sweeps to 1250Hz -> "eh"
         filter1.frequency.setValueAtTime(800, time);
         filter1.frequency.exponentialRampToValueAtTime(1250, time + 0.08);
         filter1.Q.setValueAtTime(4, time);

         // Formant 2: around 2200Hz, sweeps down to 1800Hz
         filter2.frequency.setValueAtTime(2200, time);
         filter2.frequency.exponentialRampToValueAtTime(1800, time + 0.08);
         filter2.Q.setValueAtTime(5, time);

         gain.gain.setValueAtTime(volume * 0.95, time);
         gain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);

         osc.connect(filter1);
         osc2.connect(filter2);
      } 
      else if (type === 'woo') {
         // Woo is high pitched, rapid falling curve, pure sine wave tube vibe
         osc.type = 'sine';
         osc.frequency.setValueAtTime(650, time);
         osc.frequency.exponentialRampToValueAtTime(330, time + 0.15);

         osc2.type = 'triangle';
         osc2.frequency.setValueAtTime(655, time);
         osc2.frequency.exponentialRampToValueAtTime(332, time + 0.15);

         // Center bandpasses on "oo" formant (~600Hz)
         filter1.frequency.setValueAtTime(650, time);
         filter1.frequency.exponentialRampToValueAtTime(450, time + 0.1);
         filter1.Q.setValueAtTime(6, time);

         filter2.frequency.setValueAtTime(1100, time);
         filter2.frequency.exponentialRampToValueAtTime(800, time + 0.1);
         filter2.Q.setValueAtTime(4, time);

         gain.gain.setValueAtTime(volume * 0.8, time);
         gain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);

         osc.connect(filter1);
         osc2.connect(filter2);
      } 
      else if (type === 'ah') {
         // Bright open triangle / saw "ah" sound
         osc.type = 'sawtooth';
         osc.frequency.setValueAtTime(220, time);
         osc.frequency.linearRampToValueAtTime(200, time + 0.2);

         osc2.type = 'triangle';
         osc2.frequency.setValueAtTime(440, time);
         osc2.frequency.linearRampToValueAtTime(400, time + 0.2);

         // "ah" formant: around 950Hz
         filter1.frequency.setValueAtTime(950, time);
         filter1.Q.setValueAtTime(4, time);

         filter2.frequency.setValueAtTime(1400, time);
         filter2.Q.setValueAtTime(3, time);

         gain.gain.setValueAtTime(volume * 0.85, time);
         gain.gain.exponentialRampToValueAtTime(0.001, time + 0.22);

         osc.connect(filter1);
         osc2.connect(filter2);
      }

      filter1.connect(gain);
      filter2.connect(gain);
      gain.connect(this.synthGain || this.masterGain || this.ctx.destination);

      osc.start(time);
      osc2.start(time);
      osc.stop(time + 0.24);
      osc2.stop(time + 0.24);

      this.activeOscillatorCount += 2;
      setTimeout(() => {
        if (this.activeOscillatorCount >= 2) this.activeOscillatorCount -= 2;
      }, 300);
    } catch {}
  }

  private playRiserEffect(time: number, duration: number, startFreq: number, endFreq: number, volume: number) {
    if (!this.ctx) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(startFreq, time);
      osc.frequency.exponentialRampToValueAtTime(endFreq, time + duration);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(startFreq * 2.2, time);
      filter.frequency.exponentialRampToValueAtTime(endFreq * 2.2, time + duration);
      filter.Q.setValueAtTime(2.8, time);

      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(volume, time + 0.1);
      gain.gain.linearRampToValueAtTime(volume, time + duration - 0.2);
      gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.synthGain || this.masterGain || this.ctx.destination);

      osc.start(time);
      osc.stop(time + duration + 0.05);

      this.activeOscillatorCount++;
      setTimeout(() => {
        if (this.activeOscillatorCount > 0) this.activeOscillatorCount--;
      }, Math.floor((duration + 0.15) * 1000));
    } catch {}
  }

  private playSubBass(note: number, time: number, duration: number, volume: number) {
    if (!this.ctx) return;
    try {
      // Clamp bass note pitch to avoid subsonic range and keep the core warm
      const bassNote = Math.max(36, note);
      const freq = this.mtof(bassNote);

      // 1. Solid Sub-Sine Oscillator (Deep clean body groove)
      const subOsc = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(freq, time);

      subGain.gain.setValueAtTime(0.001, time);
      subGain.gain.linearRampToValueAtTime(volume * 1.35, time + 0.003); // Instant transient attack
      subGain.gain.exponentialRampToValueAtTime(0.001, time + duration);

      subOsc.connect(subGain);
      subGain.connect(this.synthGain || this.masterGain || this.ctx.destination);

      // 2. Plucked String Detail: Lowpass Filtered Triangle Oscillator
      // This adds the tactile pluck string details and bouncy synth-bass bite
      const pluckOsc = this.ctx.createOscillator();
      const pluckGain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      pluckOsc.type = 'triangle';
      pluckOsc.frequency.setValueAtTime(freq, time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(220, time); // Funk warmth filter cutoff
      filter.Q.setValueAtTime(2.0, time);

      pluckGain.gain.setValueAtTime(0.001, time);
      pluckGain.gain.linearRampToValueAtTime(volume * 0.9, time + 0.003); // Instant transient attack
      pluckGain.gain.exponentialRampToValueAtTime(0.001, time + duration * 0.7); // Snappy pluck decay

      pluckOsc.connect(filter);
      filter.connect(pluckGain);
      pluckGain.connect(this.synthGain || this.masterGain || this.ctx.destination);

      subOsc.start(time);
      pluckOsc.start(time);
      subOsc.stop(time + duration + 0.1);
      pluckOsc.stop(time + duration + 0.1);

      this.activeOscillatorCount += 2;
      setTimeout(() => {
        if (this.activeOscillatorCount >= 2) this.activeOscillatorCount -= 2;
      }, Math.floor((duration + 0.2) * 1000));
    } catch {}
  }

  private playKick(time: number, volume: number) {
    if (!this.ctx) return;
    try {
      // Snappy electronic pop kick sub sweep: starts at 180Hz and sweeps to 48Hz
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(180, time);
      osc.frequency.exponentialRampToValueAtTime(48, time + 0.08);

      // Keep deep punch in lowpass under 300Hz, removing chirps and subsonic rumble
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(300, time);

      // Snap-click generator to pierce mobile speakers, providing a wooden stompy kick click
      const clickOsc = this.ctx.createOscillator();
      const clickGain = this.ctx.createGain();
      
      clickOsc.type = 'triangle';
      clickOsc.frequency.setValueAtTime(1200, time);
      clickOsc.frequency.exponentialRampToValueAtTime(80, time + 0.025);
      
      clickGain.gain.setValueAtTime(volume * 0.45, time); // Louder snap click
      clickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.025);

      gain.gain.setValueAtTime(volume * 1.4, time); // Thick, heavy body punch!
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.125); // Slightly longer decay body

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.synthGain || this.masterGain || this.ctx.destination);

      clickOsc.connect(clickGain);
      clickGain.connect(this.synthGain || this.masterGain || this.ctx.destination);

      osc.start(time);
      osc.stop(time + 0.14);
      
      clickOsc.start(time);
      clickOsc.stop(time + 0.03);

      this.activeOscillatorCount += 2;
      setTimeout(() => {
        if (this.activeOscillatorCount >= 2) this.activeOscillatorCount -= 2;
      }, 150);
    } catch {}
  }

  private playNoiseSFX(time: number, duration: number, volume: number) {
    if (!this.ctx) return;
    try {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer();

      const filter = this.ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.setValueAtTime(5500, time); // Shifted higher for an ultra-fine, airy tick

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.synthGain || this.masterGain || this.ctx.destination);

      noise.start(time);
      noise.stop(time + duration + 0.02);

      this.activeOscillatorCount++;
      setTimeout(() => {
        if (this.activeOscillatorCount > 0) this.activeOscillatorCount--;
      }, Math.floor((duration + 0.05) * 1000));
    } catch {}
  }

  private playSound(audio: HTMLAudioElement | null, synthType: 'click' | 'correct' | 'incorrect' | 'win' | 'start' | 'wrong') {
    if (this.isMuted) return;

    if (audio) {
      try {
        audio.currentTime = 0;
        // Boost HTML5 SFX safely by up to 220% (capped at 1.0)
        audio.volume = Math.min(1.0, this.volume * 2.2);
        audio.muted = this.isMuted;
        
        const playPromise = audio.play();
        if (playPromise !== undefined) {
          playPromise.catch(e => {
            if (e.name !== 'AbortError') {
              console.log(`[SoundEngine] SFX play failed (${synthType}). Falling back to synthesizer:`, e.name, e.message || e);
              this.playSynthSFX(synthType);
            }
          });
        }
      } catch (e) {
        this.playSynthSFX(synthType);
      }
    } else {
      this.playSynthSFX(synthType);
    }
  }

  /**
   * Backup pure Web Audio synthesizer for short UI SFX
   */
  private playSynthSFX(type: 'click' | 'correct' | 'incorrect' | 'win' | 'start' | 'wrong') {
    try {
      this.initCtx();
      if (!this.ctx) return;

      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }

      const now = this.ctx.currentTime;
      const sfxVol = this.volume * 0.75;

      this.activeOscillatorCount++;
      setTimeout(() => {
        if (this.activeOscillatorCount > 0) this.activeOscillatorCount--;
      }, 700);

      if (type === 'click') {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(900, now);
        osc.frequency.exponentialRampToValueAtTime(320, now + 0.035);

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1200, now);
        filter.Q.setValueAtTime(3.0, now);

        gain.gain.setValueAtTime(sfxVol * 0.45, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain || this.ctx.destination);

        osc.start(now);
        osc.stop(now + 0.05);
      } 
      else if (type === 'correct') {
        // Joyful, sparkling puzzle success stinger
        // C major ascending sweep chord for a sweet chime feedback look
        const freqs = [523.25, 659.25, 783.99, 1046.50];
        freqs.forEach((freq, idx) => {
          const oscNode = this.ctx!.createOscillator();
          const gainNode = this.ctx!.createGain();

          oscNode.type = 'sine'; // Pure toy-bell bell chimes
          oscNode.frequency.setValueAtTime(freq, now + idx * 0.04);

          gainNode.gain.setValueAtTime(0.001, now + idx * 0.04);
          gainNode.gain.linearRampToValueAtTime(sfxVol * 0.3, now + idx * 0.04 + 0.01);
          gainNode.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.04 + 0.22);

          oscNode.connect(gainNode);
          gainNode.connect(this.masterGain || this.ctx!.destination);

          oscNode.start(now + idx * 0.04);
          oscNode.stop(now + idx * 0.04 + 0.25);
        });

        // Fast high sparkle element
        const sparkleOsc = this.ctx.createOscillator();
        const sparkleGain = this.ctx.createGain();

        sparkleOsc.type = 'sine';
        sparkleOsc.frequency.setValueAtTime(2093.00, now); // Sweet High C7
        sparkleOsc.frequency.exponentialRampToValueAtTime(3135.96, now + 0.14); // sweep to G7 stars

        sparkleGain.gain.setValueAtTime(sfxVol * 0.18, now);
        sparkleGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

        sparkleOsc.connect(sparkleGain);
        sparkleGain.connect(this.masterGain || this.ctx.destination);

        sparkleOsc.start(now);
        sparkleOsc.stop(now + 0.18);
      } 
      else if (type === 'incorrect' || type === 'wrong') {
        // Playful, cute "oops" wooden block tumble instead of loud disappointing buzzes
        const freqs = [220.00, 185.00]; // Low A3 to F#3 downward tumble
        freqs.forEach((freq, idx) => {
          const oscNode = this.ctx!.createOscillator();
          const gainNode = this.ctx!.createGain();
          const filter = this.ctx!.createBiquadFilter();

          oscNode.type = 'triangle'; // organic wooden density
          oscNode.frequency.setValueAtTime(freq, now + idx * 0.08);
          oscNode.frequency.exponentialRampToValueAtTime(freq * 0.85, now + idx * 0.08 + 0.1);

          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(450, now);

          gainNode.gain.setValueAtTime(0.001, now + idx * 0.08);
          gainNode.gain.linearRampToValueAtTime(sfxVol * 0.45, now + idx * 0.08 + 0.01);
          gainNode.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.11);

          oscNode.connect(filter);
          filter.connect(gainNode);
          gainNode.connect(this.masterGain || this.ctx!.destination);

          oscNode.start(now + idx * 0.08);
          oscNode.stop(now + idx * 0.08 + 0.13);
        });
      } 
      else if (type === 'start') {
        // Ascent flow
        const freqs = [329.63, 392.00, 523.25, 659.25, 783.99, 1046.50]; // E4-G4-C5-E5-G5-C6 Chime chord
        freqs.forEach((freq, idx) => {
          const oscNode = this.ctx!.createOscillator();
          const gainNode = this.ctx!.createGain();

          oscNode.type = 'sine';
          oscNode.frequency.setValueAtTime(freq, now + idx * 0.05);

          gainNode.gain.setValueAtTime(0.001, now + idx * 0.05);
          gainNode.gain.linearRampToValueAtTime(sfxVol * 0.25, now + idx * 0.05 + 0.02);
          gainNode.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.05 + 0.3);

          oscNode.connect(gainNode);
          gainNode.connect(this.masterGain || this.ctx!.destination);

          oscNode.start(now + idx * 0.05);
          oscNode.stop(now + idx * 0.05 + 0.35);
        });
      } 
      else if (type === 'win') {
        const chordNotes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98]; // Cmaj9 swell
        chordNotes.forEach((freq, idx) => {
          const oscNode = this.ctx!.createOscillator();
          const gainNode = this.ctx!.createGain();

          oscNode.type = idx % 2 === 0 ? 'sine' : 'triangle';
          oscNode.frequency.setValueAtTime(freq, now + idx * 0.035);

          gainNode.gain.setValueAtTime(0.001, now + idx * 0.035);
          gainNode.gain.linearRampToValueAtTime(sfxVol * 0.28, now + idx * 0.035 + 0.02);
          gainNode.gain.setValueAtTime(sfxVol * 0.22, now + idx * 0.035 + 0.1);
          gainNode.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.035 + 0.45);

          oscNode.connect(gainNode);
          gainNode.connect(this.masterGain || this.ctx!.destination);

          oscNode.start(now + idx * 0.035);
          oscNode.stop(now + idx * 0.035 + 0.5);
        });

        // Delicate shimmer sand chime
        try {
          const shimmer = this.ctx.createBufferSource();
          shimmer.buffer = this.getNoiseBuffer();
          const filter = this.ctx.createBiquadFilter();
          filter.type = 'highpass';
          filter.frequency.setValueAtTime(7500, now);

          const shimGain = this.ctx.createGain();
          shimGain.gain.setValueAtTime(sfxVol * 0.057, now);
          shimGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

          shimmer.connect(filter);
          filter.connect(shimGain);
          shimGain.connect(this.masterGain || this.ctx.destination);

          shimmer.start(now);
          shimmer.stop(now + 0.46);
        } catch {}
      }
    } catch (e) {
      console.warn("[SoundEngine] Synth SFX failed directly:", e);
    }
  }

  // SFX triggers
  public playClick() { this.playSound(this.sfxClick, 'click'); }
  public playCorrect() { this.playSound(this.sfxCorrect, 'correct'); }
  public playIncorrect() { this.playSound(this.sfxIncorrect, 'incorrect'); }
  public playWrongAnswer() { this.playSound(this.sfxWrong, 'wrong'); }
  public playWin() { this.playSound(this.sfxWin, 'win'); }
  public playStart() { this.playSound(this.sfxStart, 'start'); }
  public playPowerUp() { this.playSound(this.sfxCorrect, 'correct'); }
  public playTimeout() { this.playSound(this.sfxIncorrect, 'incorrect'); }
  public playUpbeat() { this.playSound(this.sfxCorrect, 'correct'); }
  public playWarning() { this.playSound(this.sfxIncorrect, 'incorrect'); }
}

export const sounds = new SoundEngine();
