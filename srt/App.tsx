import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Heart,
  Home,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { GuauGameEngine } from './game/engine';
import {
  getLastPlayerName,
  loadHighScores,
  qualifiesForBoard,
  saveHighScore,
} from './game/highscores';
import type { HighScoreEntry, HudSnapshot } from './game/types';

function BoneIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 20" className={className} aria-hidden="true">
      <g stroke="#3a1e0e" strokeWidth="2.4" strokeLinejoin="round">
        <path
          d="M7 6.5a3.8 3.8 0 1 1 2.2-5A4 4 0 0 1 10 6h12a4 4 0 0 1 .8-4.5 3.8 3.8 0 1 1 2.2 5 3.8 3.8 0 1 1-2.2 7 4 4 0 0 1-.8 4.5 3.8 3.8 0 1 1-2.2-5H10a4 4 0 0 1-.8 4.5 3.8 3.8 0 1 1-2.2-5 3.8 3.8 0 0 1 0-6Z"
          fill="#ffdf66"
        />
      </g>
    </svg>
  );
}

function MiniDogIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 drop-shadow-[0_1px_0_rgba(35,16,8,0.85)]" aria-hidden="true">
      <ellipse cx="6" cy="13" rx="3.2" ry="5.5" fill="#a85a24" stroke="#2f190d" strokeWidth="1.8" />
      <circle cx="12" cy="12" r="7.2" fill="#eea341" stroke="#2f190d" strokeWidth="2" />
      <ellipse cx="15" cy="14" rx="4.2" ry="3.2" fill="#fff4dd" />
      <circle cx="18" cy="12.5" r="2" fill="#2b150b" />
      <circle cx="13.5" cy="10.2" r="1.5" fill="#1e110a" />
    </svg>
  );
}

function MiniCatIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 drop-shadow-[0_1px_0_rgba(20,16,32,0.85)]" aria-hidden="true">
      <polygon points="5,11 6,3 11,8" fill="#2d3147" stroke="#141322" strokeWidth="1.6" strokeLinejoin="round" />
      <polygon points="19,11 18,3 13,8" fill="#2d3147" stroke="#141322" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="12" cy="13" r="6.8" fill="#2d3147" stroke="#141322" strokeWidth="1.8" />
      <circle cx="9.6" cy="12.5" r="1.8" fill="#b9ff5c" />
      <circle cx="14.4" cy="12.5" r="1.8" fill="#b9ff5c" />
      <circle cx="12" cy="15.2" r="1.1" fill="#ff8db0" />
    </svg>
  );
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  score: 0,
  highScore: 0,
  bones: 0,
  lives: 3,
  stage: 1,
  stageName: 'Parque Soleado',
  timeLeft: 180,
  isSuper: false,
  starRatio: 0,
  dashReady: true,
  progressPlayer: 0,
  progressCat: 0.08,
  catDistanceMeters: 6,
  catNear: false,
  comboCount: 0,
  muted: false,
  showHint: false,
  stageClear: null,
  isNewRecord: false,
  catsCaught: 0,
  themeId: 'park',
};

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GuauGameEngine | null>(null);
  const dpadRef = useRef<HTMLDivElement | null>(null);
  const dpadPointerId = useRef<number | null>(null);
  const prevPhaseRef = useRef<HudSnapshot['phase']>('title');

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [scores, setScores] = useState<HighScoreEntry[]>(() => loadHighScores());
  const [showBoard, setShowBoard] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [playerName, setPlayerName] = useState(() => getLastPlayerName());
  const [scoreSavedId, setScoreSavedId] = useState<string | null>(null);
  const [canSaveScore, setCanSaveScore] = useState(false);
  const [activeTouch, setActiveTouch] = useState({
    left: false,
    right: false,
    jump: false,
    dash: false,
  });

  // Detect touch device ergonomically (coarse pointer OR first touch event)
  useEffect(() => {
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    if (coarse || 'ontouchstart' in window && navigator.maxTouchPoints > 0) {
      setIsTouchDevice(true);
    }
    const onFirstTouch = () => setIsTouchDevice(true);
    window.addEventListener('touchstart', onFirstTouch, { passive: true, once: true });
    return () => window.removeEventListener('touchstart', onFirstTouch);
  }, []);

  // Mount decoupled 60fps Canvas Game Engine
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new GuauGameEngine(canvas, (snap) => {
      if (snap.phase === 'gameover' && prevPhaseRef.current !== 'gameover') {
        setScores(loadHighScores());
        setScoreSavedId(null);
        setCanSaveScore(qualifiesForBoard(snap.score));
      }
      prevPhaseRef.current = snap.phase;
      setHud(snap);
    });
    engineRef.current = engine;
    engine.start();

    const onResize = () => engine.resize();
    const onKeyDown = (e: KeyboardEvent) => engine.handleKeyDown(e);
    const onKeyUp = (e: KeyboardEvent) => engine.handleKeyUp(e);
    const onBlur = () => {
      engine.handleBlur();
      setActiveTouch({ left: false, right: false, jump: false, dash: false });
    };
    const onVis = () => {
      if (document.hidden && engine.getPhase() === 'playing') {
        engine.togglePause();
      }
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVis);

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVis);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handlePlay = useCallback(() => {
    setShowBoard(false);
    setScoreSavedId(null);
    setCanSaveScore(false);
    engineRef.current?.startNewGame();
  }, []);

  const handleSaveScore = (e: React.FormEvent) => {
    e.preventDefault();
    const engine = engineRef.current;
    if (!engine || scoreSavedId) return;
    const stats = engine.getFinalStats();
    const res = saveHighScore(playerName, stats.score, stats.stage, stats.catsCaught);
    setScores(res.list);
    setScoreSavedId(res.savedId);
    setCanSaveScore(false);
    engine.audio.uiClick();
    engine.refreshHighScore();
  };

  // Slideable dual left/right directional pad (never lose input when changing direction!)
  const updateDpadFromClientX = (clientX: number) => {
    const el = dpadRef.current;
    const engine = engineRef.current;
    if (!el || !engine) return;
    const rect = el.getBoundingClientRect();
    const rel = (clientX - rect.left) / rect.width;
    const left = rel < 0.48;
    const right = rel >= 0.48;
    engine.setTouchControl('left', left);
    engine.setTouchControl('right', right);
    setActiveTouch((prev) => (prev.left === left && prev.right === right ? prev : { ...prev, left, right }));
  };

  const releaseDpad = () => {
    dpadPointerId.current = null;
    engineRef.current?.setTouchControl('left', false);
    engineRef.current?.setTouchControl('right', false);
    setActiveTouch((prev) => ({ ...prev, left: false, right: false }));
  };

  const bindActionPad = (ctrl: 'jump' | 'dash') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      engineRef.current?.setTouchControl(ctrl, true);
      setActiveTouch((prev) => ({ ...prev, [ctrl]: true }));
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      engineRef.current?.setTouchControl(ctrl, false);
      setActiveTouch((prev) => ({ ...prev, [ctrl]: false }));
    },
    onPointerCancel: () => {
      engineRef.current?.setTouchControl(ctrl, false);
      setActiveTouch((prev) => ({ ...prev, [ctrl]: false }));
    },
  });

  const formattedScore = String(hud.score).padStart(6, '0');
  const clear = hud.stageClear;

  return (
    <div className="relative w-full h-full overflow-hidden select-none bg-[#2f9cf0]">
      {/* Full-viewport 60fps illustrated storybook game world */}
      <canvas
        ref={canvasRef}
        className="block w-full h-full touch-none"
        aria-label="Guau Bros — Juego de plataformas del perrito persiguiendo al gato"
      />

      {/* =======================================================
          PLAYING HUD (minimal, cohesive, super readable strip)
         ======================================================= */}
      {(hud.phase === 'playing' || hud.phase === 'paused') && (
        <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 px-3 pt-2.5 sm:px-5 sm:pt-3.5">
          {/* Left cluster: Lives + Bones + Power state */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <div className="flex items-center gap-1 rounded-full border-[2.5px] border-[#381f10] bg-[#fff9e8]/92 px-2.5 py-1 shadow-[0_3px_0_rgba(56,31,16,0.45)]">
              {Array.from({ length: Math.min(hud.lives, 5) }).map((_, i) => (
                <Heart
                  key={i}
                  className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-[#e83b4a] fill-[#f24957] stroke-[#3a1a15] stroke-[2.2]"
                />
              ))}
              {hud.lives > 5 && (
                <span className="text-xs font-black text-[#381f10] ml-0.5">+{hud.lives - 5}</span>
              )}
            </div>

            <div className="flex items-center gap-1.5 rounded-full border-[2.5px] border-[#381f10] bg-[#fff9e8]/92 px-2.5 py-1 shadow-[0_3px_0_rgba(56,31,16,0.45)]">
              <BoneIcon className="w-5 h-3.5 sm:w-6 sm:h-4" />
              <span className="font-display text-sm sm:text-base font-bold text-[#381f10] tabular-nums leading-none">
                {hud.bones}
              </span>
            </div>

            {hud.isSuper && (
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full border-[2.5px] border-[#381f10] bg-[#ff4b55] px-2.5 py-1 text-[11px] font-black tracking-wide text-white shadow-[0_3px_0_rgba(56,31,16,0.45)]">
                SÚPER
              </span>
            )}

            {hud.starRatio > 0 && (
              <div className="flex items-center gap-1.5 rounded-full border-[2.5px] border-[#381f10] bg-[#ffe44d] px-2.5 py-1 shadow-[0_3px_0_rgba(56,31,16,0.45)]">
                <Sparkles className="w-3.5 h-3.5 text-[#381f10]" />
                <div className="h-2 w-12 overflow-hidden rounded-full bg-[#381f10]/25">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#ff4f79] via-[#ffcf26] to-[#39d98a]"
                    style={{ width: `${Math.round(hud.starRatio * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Center live mini chase-distance progress gauge (desktop & tablet) */}
          <div className="hidden md:flex flex-col items-center gap-1">
            <div className="flex items-center gap-2 rounded-full border-[2.5px] border-[#381f10] bg-[#fff9e8]/92 px-3.5 py-1.5 shadow-[0_3px_0_rgba(56,31,16,0.45)]">
              <span className="font-display text-xs font-bold text-[#5d351c] whitespace-nowrap">
                N{hud.stage}
              </span>
              <div className="relative h-2.5 w-36 lg:w-44 rounded-full bg-[#e6d2ad] border border-[#8c653d]/40">
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#f7a831] to-[#ffcf48]"
                  style={{ width: `${Math.round(hud.progressPlayer * 100)}%` }}
                />
                {/* Little puppy head */}
                <div
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 transition-transform"
                  style={{ left: `${Math.min(96, Math.max(4, hud.progressPlayer * 100))}%` }}
                >
                  <MiniDogIcon />
                </div>
                {/* Little cat head */}
                <div
                  className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 ${hud.catNear ? 'scale-110' : ''}`}
                  style={{ left: `${Math.min(98, Math.max(6, hud.progressCat * 100))}%` }}
                >
                  <MiniCatIcon />
                </div>
              </div>
              <span
                className={`text-xs font-black tabular-nums whitespace-nowrap ${
                  hud.catNear ? 'text-[#d93644]' : 'text-[#5d351c]'
                }`}
              >
                {hud.catNear ? '¡CERCA!' : `${hud.catDistanceMeters}m`}
              </span>
            </div>
          </div>

          {/* Right cluster: Score + Time + Utility buttons */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="flex items-center gap-2.5 rounded-full border-[2.5px] border-[#381f10] bg-[#fff9e8]/92 px-3 py-1 shadow-[0_3px_0_rgba(56,31,16,0.45)]">
              <span className="font-display text-sm sm:text-lg font-bold tracking-wide text-[#381f10] tabular-nums leading-none">
                {formattedScore}
              </span>
              <span className="h-4 w-[1.5px] bg-[#381f10]/20" />
              <span
                className={`font-display text-xs sm:text-sm font-bold tabular-nums leading-none ${
                  hud.timeLeft <= 30 ? 'text-[#e03443] animate-pulse' : 'text-[#6c4427]'
                }`}
              >
                {hud.timeLeft}s
              </span>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                engineRef.current?.toggleMute();
              }}
              aria-label={hud.muted ? 'Activar sonido' : 'Silenciar sonido'}
              className="pointer-events-auto flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border-[2.5px] border-[#381f10] bg-[#fff9e8]/94 text-[#381f10] shadow-[0_3px_0_rgba(56,31,16,0.5)] hover:bg-white active:translate-y-0.5 cursor-pointer"
            >
              {hud.muted ? <VolumeX className="w-4 h-4 sm:w-5 sm:h-5" /> : <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />}
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                engineRef.current?.togglePause();
              }}
              aria-label={hud.phase === 'paused' ? 'Reanudar' : 'Pausar'}
              className="pointer-events-auto flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border-[2.5px] border-[#381f10] bg-[#ffe05d] text-[#381f10] shadow-[0_3px_0_rgba(56,31,16,0.5)] hover:bg-[#ffea7d] active:translate-y-0.5 cursor-pointer"
            >
              {hud.phase === 'paused' ? (
                <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
              ) : (
                <Pause className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
              )}
            </button>
          </div>
        </header>
      )}

      {/* Subtle auto-fading bottom controls whisper during opening seconds (desktop only) */}
      {hud.phase === 'playing' && hud.showHint && !isTouchDevice && (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center px-4 transition-opacity duration-500">
          <div className="flex items-center gap-3 rounded-full border-2 border-[#381f10]/80 bg-[#fff9e8]/90 px-4 py-1.5 text-xs font-extrabold text-[#3d2312] shadow-md backdrop-blur-[2px]">
            <span>
              <kbd className="rounded bg-[#ffe48c] px-1.5 py-0.5 border border-[#8f5e24]/40 mr-1">← →</kbd>
              Correr
            </span>
            <span className="opacity-30">•</span>
            <span>
              <kbd className="rounded bg-[#ffe48c] px-1.5 py-0.5 border border-[#8f5e24]/40 mr-1">Espacio</kbd>
              Saltar
            </span>
            <span className="opacity-30">•</span>
            <span>
              <kbd className="rounded bg-[#ffe48c] px-1.5 py-0.5 border border-[#8f5e24]/40 mr-1">Shift / X</kbd>
              ¡Guau-Dash!
            </span>
          </div>
        </div>
      )}

      {/* =======================================================
          RESPONSIVE MULTI-TOUCH CONTROLS (Mobile / Tablet)
         ======================================================= */}
      {hud.phase === 'playing' && isTouchDevice && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">
          {/* Slideable Left / Right Thumb Pad */}
          <div
            ref={dpadRef}
            onPointerDown={(e) => {
              e.preventDefault();
              dpadPointerId.current = e.pointerId;
              e.currentTarget.setPointerCapture(e.pointerId);
              updateDpadFromClientX(e.clientX);
            }}
            onPointerMove={(e) => {
              if (dpadPointerId.current !== e.pointerId) return;
              e.preventDefault();
              updateDpadFromClientX(e.clientX);
            }}
            onPointerUp={(e) => {
              if (dpadPointerId.current === e.pointerId) releaseDpad();
            }}
            onPointerCancel={releaseDpad}
            className="pointer-events-auto flex items-center gap-2 touch-none"
            aria-label="Controles de movimiento"
          >
            <div
              className={`flex h-16 w-16 items-center justify-center rounded-2xl border-[3px] border-[#381f10]/85 transition-transform ${
                activeTouch.left
                  ? 'scale-95 bg-[#ffe066]/95 shadow-[0_2px_0_#381f10]'
                  : 'bg-[#fff9ea]/75 shadow-[0_5px_0_rgba(56,31,16,0.55)]'
              }`}
            >
              <ArrowLeft className="w-8 h-8 text-[#381f10] stroke-[3]" />
            </div>
            <div
              className={`flex h-16 w-16 items-center justify-center rounded-2xl border-[3px] border-[#381f10]/85 transition-transform ${
                activeTouch.right
                  ? 'scale-95 bg-[#ffe066]/95 shadow-[0_2px_0_#381f10]'
                  : 'bg-[#fff9ea]/75 shadow-[0_5px_0_rgba(56,31,16,0.55)]'
              }`}
            >
              <ArrowRight className="w-8 h-8 text-[#381f10] stroke-[3]" />
            </div>
          </div>

          {/* Right Action Pads: Guau-Dash + Jump */}
          <div className="pointer-events-auto flex items-end gap-2.5 touch-none">
            <button
              type="button"
              {...bindActionPad('dash')}
              aria-label="Correr y Guau Dash"
              className={`flex h-14 w-14 flex-col items-center justify-center rounded-full border-[3px] border-[#381f10]/85 transition-transform ${
                activeTouch.dash
                  ? 'scale-95 bg-[#ff9b26] shadow-[0_2px_0_#381f10]'
                  : hud.dashReady
                  ? 'bg-[#ffcf40]/90 shadow-[0_5px_0_rgba(56,31,16,0.55)]'
                  : 'bg-[#fff5d8]/60 shadow-[0_3px_0_rgba(56,31,16,0.35)]'
              }`}
            >
              <Zap className="w-6 h-6 text-[#381f10] fill-[#fff7d1] stroke-[2.5]" />
            </button>

            <button
              type="button"
              {...bindActionPad('jump')}
              aria-label="Saltar"
              className={`flex h-[74px] w-[74px] items-center justify-center rounded-full border-[3px] border-[#381f10]/90 transition-transform ${
                activeTouch.jump
                  ? 'scale-95 bg-[#29b852] shadow-[0_2px_0_#1e592d]'
                  : 'bg-[#3fd15f]/90 shadow-[0_6px_0_rgba(25,92,42,0.75)]'
              }`}
            >
              <ArrowUp className="w-9 h-9 text-white stroke-[3.4] drop-shadow-[0_2px_0_rgba(24,70,32,0.7)]" />
            </button>
          </div>
        </div>
      )}

      {/* =======================================================
          FRAMELESS LIVE-CANVAS START SCREEN (Title floats in sky!)
         ======================================================= */}
      {hud.phase === 'title' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-between px-4 py-5 sm:py-8">
          {/* Tiny mute toggle in top right */}
          <div className="flex w-full justify-end">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                engineRef.current?.toggleMute();
              }}
              aria-label={hud.muted ? 'Activar sonido' : 'Silenciar'}
              className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full border-[2.5px] border-[#381f10] bg-[#fff9eb]/92 text-[#381f10] shadow-[0_3px_0_rgba(56,31,16,0.45)] hover:bg-white active:translate-y-0.5 cursor-pointer"
            >
              {hud.muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>
          </div>

          {/* Floating Hero Logo + Single Clear Tactile Play Button cleanly framed in luminous sky */}
          <div className="flex flex-col items-center text-center -mt-12 sm:-mt-16">
            <div className="animate-title-bob select-none">
              <h1 className="font-display text-[3.5rem] sm:text-[5.25rem] md:text-[6.2rem] font-bold leading-[0.94] tracking-tight">
                <span className="title-stroke text-[#ffe259]">GUAU</span>{' '}
                <span className="title-stroke text-[#ff5c54]">BROS</span>
              </h1>
            </div>

            <div className="mt-2.5 inline-flex items-center gap-2 rounded-full border-[2.5px] border-[#3a1f10] bg-[#fff8e3]/95 px-4 py-1 shadow-[0_3px_0_rgba(58,31,16,0.35)]">
              <MiniDogIcon />
              <span className="font-display text-sm sm:text-base font-semibold text-[#472512]">
                ¡Atrapa a Michi!
              </span>
              <MiniCatIcon />
            </div>

            <div className="pointer-events-auto mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={handlePlay}
                style={{ '--btn-shadow': '#1b7a34' } as React.CSSProperties}
                className="btn-arcade flex items-center gap-2.5 rounded-full border-[3.5px] border-[#2d180c] bg-gradient-to-b from-[#5ae063] to-[#2eb84a] px-9 py-3.5 sm:px-11 sm:py-4 font-display text-2xl sm:text-3xl font-bold tracking-wide text-white cursor-pointer"
              >
                <Play className="w-7 h-7 fill-white stroke-[#1b642c] stroke-[1.5]" />
                <span className="hud-text-shadow">¡JUGAR!</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  engineRef.current?.audio.uiClick();
                  setScores(loadHighScores());
                  setShowBoard(true);
                }}
                style={{ '--btn-shadow': '#a86510' } as React.CSSProperties}
                aria-label="Tabla de récords"
                title="Récords"
                className="btn-arcade flex h-[58px] w-[58px] sm:h-[64px] sm:w-[64px] items-center justify-center rounded-full border-[3.5px] border-[#2d180c] bg-gradient-to-b from-[#ffe46b] to-[#f2a922] text-[#3a1f10] cursor-pointer"
              >
                <Trophy className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2.5]" />
              </button>
            </div>
          </div>

          {/* Spacious lower frame left completely clear so live Toby-chasing-Michi scene shines! */}
          <div className="h-14 sm:h-20" />
        </div>
      )}

      {/* =======================================================
          LOCAL HIGH-SCORE MODAL (opened from Title screen)
         ======================================================= */}
      {showBoard && hud.phase === 'title' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#1b120b]/45 p-4 backdrop-blur-[2px]"
          onClick={() => setShowBoard(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-card-pop w-full max-w-sm rounded-3xl border-[4px] border-[#381f10] bg-[#fff8e6] p-5 shadow-[0_12px_0_#381f10,0_20px_40px_rgba(20,10,4,0.45)]"
          >
            <div className="flex items-center justify-between mb-3.5">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#381f10] bg-[#ffd94a]">
                  <Trophy className="w-5 h-5 text-[#381f10]" />
                </span>
                <h2 className="font-display text-2xl font-bold text-[#381f10]">Récords</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowBoard(false)}
                aria-label="Cerrar récords"
                className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#381f10] bg-[#ffebc2] text-[#381f10] hover:bg-[#ffdf9c] cursor-pointer"
              >
                <X className="w-4 h-4 stroke-[3]" />
              </button>
            </div>

            <HighScoreList entries={scores} highlightId={null} />

            <button
              type="button"
              onClick={handlePlay}
              style={{ '--btn-shadow': '#1b7a34' } as React.CSSProperties}
              className="btn-arcade mt-4 flex w-full items-center justify-center gap-2 rounded-full border-[3px] border-[#381f10] bg-gradient-to-b from-[#5ae063] to-[#2eb84a] py-2.5 font-display text-xl font-bold text-white cursor-pointer"
            >
              <Play className="w-5 h-5 fill-white" />
              <span className="hud-text-shadow">¡Jugar!</span>
            </button>
          </div>
        </div>
      )}

      {/* =======================================================
          PAUSE OVERLAY
         ======================================================= */}
      {hud.phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#1d140d]/45 p-4 backdrop-blur-[3px]">
          <div className="animate-card-pop w-full max-w-xs rounded-3xl border-[4px] border-[#381f10] bg-[#fff8e6] p-6 text-center shadow-[0_10px_0_#381f10,0_22px_40px_rgba(0,0,0,0.4)]">
            <h2 className="font-display text-3xl font-bold text-[#381f10]">PAUSA</h2>
            <p className="mt-0.5 text-sm font-extrabold text-[#8a5b36]">
              Nivel {hud.stage} · {hud.stageName}
            </p>

            <div className="mt-5 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                style={{ '--btn-shadow': '#1b7a34' } as React.CSSProperties}
                className="btn-arcade flex items-center justify-center gap-2 rounded-full border-[3px] border-[#381f10] bg-gradient-to-b from-[#5ae063] to-[#2eb84a] py-3 font-display text-xl font-bold text-white cursor-pointer"
              >
                <Play className="w-5 h-5 fill-white" />
                <span className="hud-text-shadow">Continuar</span>
              </button>

              <button
                type="button"
                onClick={handlePlay}
                style={{ '--btn-shadow': '#b06c14' } as React.CSSProperties}
                className="btn-arcade flex items-center justify-center gap-2 rounded-full border-[3px] border-[#381f10] bg-gradient-to-b from-[#ffe46b] to-[#f4ac28] py-2.5 font-display text-lg font-bold text-[#381f10] cursor-pointer"
              >
                <RotateCcw className="w-5 h-5 stroke-[2.6]" />
                Reiniciar
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                style={{ '--btn-shadow': '#a83333' } as React.CSSProperties}
                className="btn-arcade flex items-center justify-center gap-2 rounded-full border-[3px] border-[#381f10] bg-gradient-to-b from-[#ff776e] to-[#e04843] py-2.5 font-display text-lg font-bold text-white cursor-pointer"
              >
                <Home className="w-5 h-5 stroke-[2.5]" />
                <span className="hud-text-shadow">Inicio</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =======================================================
          STAGE CLEAR CELEBRATION CARD
         ======================================================= */}
      {hud.phase === 'stage_clear' && clear && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#1e150c]/32 p-4">
          <div className="animate-card-pop w-full max-w-sm rounded-3xl border-[4px] border-[#381f10] bg-[#fff9e8] p-6 text-center shadow-[0_11px_0_#381f10,0_24px_45px_rgba(20,10,4,0.4)]">
            {clear.earlyCatch && (
              <div className="mb-2 inline-flex items-center gap-1 rounded-full border-2 border-[#381f10] bg-[#ffe052] px-3 py-0.5 text-xs font-black text-[#381f10]">
                <Zap className="w-3.5 h-3.5 fill-[#ff6242]" />
                ¡ATRAPADA RELÁMPAGO!
              </div>
            )}
            <h2 className="font-display text-3xl sm:text-[2.1rem] font-bold leading-tight text-[#2b9e44]">
              ¡Atrapaste a Michi!
            </h2>
            <p className="text-sm font-extrabold text-[#7d5232] mt-0.5">
              Nivel {clear.stageNumber} · {clear.stageName}
            </p>

            <div className="mt-4 space-y-2 rounded-2xl border-2 border-[#e3c898] bg-[#fff2d2] px-4 py-3 text-sm font-extrabold text-[#472814]">
              <div className="flex justify-between">
                <span>{clear.earlyCatch ? 'Captura rápida' : 'Captura'}</span>
                <span className="tabular-nums text-[#218a39]">+{clear.catchBonus}</span>
              </div>
              <div className="flex justify-between">
                <span>Tiempo ({clear.timeLeft}s)</span>
                <span className="tabular-nums text-[#218a39]">+{clear.timeBonus}</span>
              </div>
              {clear.superBonus > 0 && (
                <div className="flex justify-between">
                  <span>Bonus Súper Toby</span>
                  <span className="tabular-nums text-[#d16c08]">+{clear.superBonus}</span>
                </div>
              )}
              <div className="flex justify-between border-t-2 border-[#e0be84] pt-2 text-base font-black text-[#381f10]">
                <span>Puntuación</span>
                <span className="tabular-nums">{hud.score.toLocaleString('es-ES')}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => engineRef.current?.nextStage()}
              style={{ '--btn-shadow': '#1b7a34' } as React.CSSProperties}
              className="btn-arcade mt-5 flex w-full items-center justify-center gap-2 rounded-full border-[3px] border-[#381f10] bg-gradient-to-b from-[#5ae063] to-[#2eb84a] py-3 font-display text-xl font-bold text-white cursor-pointer"
            >
              <span className="hud-text-shadow">Nivel {clear.stageNumber + 1}</span>
              <ArrowRight className="w-6 h-6 stroke-[3]" />
            </button>
          </div>
        </div>
      )}

      {/* =======================================================
          GAME OVER + HIGH SCORE ENTRY & LOCAL TABLE
         ======================================================= */}
      {hud.phase === 'gameover' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#1e120c]/55 p-4 backdrop-blur-[3px]">
          <div className="animate-card-pop flex max-h-[92vh] w-full max-w-sm flex-col rounded-3xl border-[4px] border-[#381f10] bg-[#fff9e8] p-5 text-center shadow-[0_11px_0_#381f10,0_24px_48px_rgba(0,0,0,0.5)]">
            {hud.isNewRecord && hud.score > 0 && (
              <div className="mx-auto mb-1.5 inline-flex items-center gap-1 rounded-full border-2 border-[#381f10] bg-[#ffe04d] px-3 py-0.5 text-xs font-black text-[#381f10]">
                <Trophy className="w-3.5 h-3.5" />
                ¡NUEVO RÉCORD!
              </div>
            )}

            <h2 className="font-display text-3xl font-bold text-[#de3c44]">Fin del Juego</h2>

            <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-2xl border-2 border-[#e3c898] bg-[#fff1d0] px-3 py-2.5">
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-[#8a5d36]">Puntos</div>
                <div className="font-display text-xl font-bold text-[#381f10] tabular-nums">
                  {hud.score.toLocaleString('es-ES')}
                </div>
              </div>
              <div className="border-x border-[#dfc08d]">
                <div className="text-[10px] font-black uppercase tracking-wider text-[#8a5d36]">Nivel</div>
                <div className="font-display text-xl font-bold text-[#381f10] tabular-nums">{hud.stage}</div>
              </div>
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-[#8a5d36]">Capturas</div>
                <div className="font-display text-xl font-bold text-[#24943e] tabular-nums">{hud.catsCaught}</div>
              </div>
            </div>

            {/* Save local high score when qualified */}
            {canSaveScore && !scoreSavedId && (
              <form onSubmit={handleSaveScore} className="mt-3 flex items-center gap-2">
                <input
                  type="text"
                  maxLength={10}
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="Tu nombre"
                  aria-label="Nombre para el récord"
                  className="min-w-0 flex-1 rounded-full border-[2.5px] border-[#381f10] bg-white px-3.5 py-2 text-center font-display text-base font-bold uppercase text-[#381f10] outline-none focus:ring-2 focus:ring-[#f4b022]"
                />
                <button
                  type="submit"
                  style={{ '--btn-shadow': '#a86510' } as React.CSSProperties}
                  className="btn-arcade rounded-full border-[2.5px] border-[#381f10] bg-gradient-to-b from-[#ffe46b] to-[#f4ac24] px-4 py-2 font-display text-base font-bold text-[#381f10] cursor-pointer"
                >
                  Guardar
                </button>
              </form>
            )}

            {/* Compact Local Top Scores */}
            <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
              <div className="mb-1.5 flex items-center justify-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#7c502b]">
                <Trophy className="w-3.5 h-3.5 text-[#d98a12]" />
                Mejores Puntuaciones
              </div>
              <HighScoreList entries={scores.slice(0, 5)} highlightId={scoreSavedId} compact />
            </div>

            {/* Instant zero-friction restart + return home */}
            <div className="mt-4 flex items-center gap-2.5">
              <button
                type="button"
                onClick={handlePlay}
                style={{ '--btn-shadow': '#1b7a34' } as React.CSSProperties}
                className="btn-arcade flex flex-1 items-center justify-center gap-2 rounded-full border-[3px] border-[#381f10] bg-gradient-to-b from-[#5ae063] to-[#2eb84a] py-3 font-display text-xl font-bold text-white cursor-pointer"
              >
                <RotateCcw className="w-5 h-5 stroke-[2.8]" />
                <span className="hud-text-shadow">Reintentar</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                aria-label="Volver al inicio"
                style={{ '--btn-shadow': '#b0864a' } as React.CSSProperties}
                className="btn-arcade flex h-[52px] w-[52px] items-center justify-center rounded-full border-[3px] border-[#381f10] bg-[#ffefc9] text-[#381f10] cursor-pointer"
              >
                <Home className="w-5 h-5 stroke-[2.6]" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function HighScoreList({
  entries,
  highlightId,
  compact = false,
}: {
  entries: HighScoreEntry[];
  highlightId: string | null;
  compact?: boolean;
}) {
  const medalColors = ['bg-[#ffd847] text-[#381f10]', 'bg-[#dce4ec] text-[#2c3340]', 'bg-[#eab07c] text-[#3a1f0e]'];

  return (
    <ul className="space-y-1.5 text-left">
      {entries.map((entry, idx) => {
        const isNew = highlightId !== null && entry.id === highlightId;
        const badge = idx < 3 ? medalColors[idx] : 'bg-[#f0dcba] text-[#6d4524]';
        return (
          <li
            key={entry.id}
            className={`flex items-center justify-between rounded-xl border-2 px-3 ${
              compact ? 'py-1.5 text-xs' : 'py-2 text-sm'
            } ${
              isNew
                ? 'border-[#d98412] bg-[#fff0a8] font-black'
                : 'border-[#ead3aa] bg-[#fff4dc] font-extrabold'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#381f10]/40 text-[11px] font-black ${badge}`}
              >
                {idx + 1}
              </span>
              <span className="truncate font-display text-[#381f10]">{entry.name}</span>
              <span className="shrink-0 text-[10px] font-bold text-[#946840]">N{entry.stage}</span>
            </div>
            <span className="font-display font-bold tabular-nums text-[#381f10]">
              {entry.score.toLocaleString('es-ES')}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export default App;
