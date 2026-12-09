import { SoundEngine } from './audio';
import { getTopScore } from './highscores';
import { buildLevel } from './levels';
import {
  drawAmbientMotes,
  drawBackground,
  drawBone,
  drawCat,
  drawCatPointer,
  drawDecorPosts,
  drawEnemy,
  drawGoalPlaza,
  drawParticles,
  drawPitShimmer,
  drawPopups,
  drawPowerUp,
  drawPuppy,
  drawWorldTiles,
} from './sprites';
import {
  GROUND_ROW,
  PHYSICS,
  TILE,
  TileType,
  WORLD_HEIGHT,
  WORLD_ROWS,
  type AmbientMote,
  type Cat,
  type Enemy,
  type FloatingPopup,
  type GamePhase,
  type HudSnapshot,
  type InputState,
  type LevelData,
  type Particle,
  type Player,
  type PowerUpItem,
  type StageClearSummary,
  type TileBounce,
} from './types';

const FIXED_DT = 1 / 60;
const STOMP_SCORES = [100, 200, 400, 800, 1000, 1500];
const CONFETTI_COLORS = ['#ff5964', '#ffcf38', '#4cd97b', '#4cc3ff', '#ff85c0', '#fff2b2'];

function isSolidTile(t: TileType): boolean {
  return (
    t === TileType.GROUND ||
    t === TileType.BRICK ||
    t === TileType.Q_BONE ||
    t === TileType.Q_SUPER ||
    t === TileType.Q_STAR ||
    t === TileType.Q_MULTI ||
    t === TileType.USED ||
    t === TileType.STONE ||
    t === TileType.PIPE_TL ||
    t === TileType.PIPE_TR ||
    t === TileType.PIPE_BL ||
    t === TileType.PIPE_BR
  );
}

function isOneWayTile(t: TileType): boolean {
  return t === TileType.ONEWAY || t === TileType.BOUNCE;
}

function aabbOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

export class GuauGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onHud: (snap: HudSnapshot) => void;
  public audio: SoundEngine;

  private rafId: number | null = null;
  private lastFrameTs = 0;
  private accumulator = 0;
  private worldTime = 0;
  private hudEmitTimer = 0;

  // Viewport sizing (CSS px and scaled logical game space)
  private cssW = 960;
  private cssH = 600;
  private dpr = 1;
  private viewW = 1080;
  private viewH = WORLD_HEIGHT;
  private renderScale = 1;

  // Core run state
  private phase: GamePhase = 'title';
  private stageNumber = 1;
  private score = 0;
  private highScore = getTopScore();
  private totalBones = 0;
  private stageBonesCollected = 0;
  private lives = 3;
  private timeLeft = 180;
  private catsCaught = 0;
  private isNewRecord = false;
  private checkpointX = 3 * TILE;
  private showHint = true;
  private hintTimer = 6.5;
  private playerMovedOnce = false;
  private stageBannerTimer = 0;
  private stageClearDelay = 0;
  private pendingClearSummary: StageClearSummary | null = null;
  private stageClearSummary: StageClearSummary | null = null;

  // World & entities
  private level!: LevelData;
  private player!: Player;
  private cat!: Cat;
  private powerUps: PowerUpItem[] = [];
  private nextPowerId = 1;
  private nextDynamicEnemyId = 5000;
  private tileBounces: TileBounce[] = [];
  private tileBounceMap = new Map<string, number>();
  private particles: Particle[] = [];
  private popups: FloatingPopup[] = [];
  private ambient: AmbientMote[] = [];

  // Camera & juice
  private camX = 0;
  private shakeAmp = 0;
  private shakeX = 0;
  private shakeY = 0;
  private hitstopTimer = 0;
  private flashAlpha = 0;
  private dustStepTimer = 0;
  private starTrailTimer = 0;
  private bellTrailTimer = 0;

  // Input (shared between keyboard and touch!)
  private input: InputState = {
    left: false,
    right: false,
    jumpHeld: false,
    jumpPressed: false,
    dashHeld: false,
    dashPressed: false,
  };
  private keyMap = new Set<string>();
  private touchState = { left: false, right: false, jump: false, dash: false };

  constructor(canvas: HTMLCanvasElement, onHud: (snap: HudSnapshot) => void) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Could not initialize 2D context');
    this.ctx = context;
    this.onHud = onHud;
    this.audio = new SoundEngine();

    this.resize();
    this.loadStage(1, false);
    this.setupAttractMode();
    this.emitHud(true);
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastFrameTs = performance.now();
    const loop = (now: number) => {
      const rawDt = (now - this.lastFrameTs) / 1000;
      this.lastFrameTs = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      this.tick(dt);
      this.render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.audio.stopMusic();
  }

  public resize(): void {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    this.cssW = Math.max(320, rect ? rect.width : window.innerWidth);
    this.cssH = Math.max(320, rect ? rect.height : window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.round(this.cssW * this.dpr);
    this.canvas.height = Math.round(this.cssH * this.dpr);

    // Keep full lush world framed comfortably on both wide desktop and tall phones!
    const isPortrait = this.cssW < this.cssH * 0.85;
    if (isPortrait) {
      // Ensure at least ~560px horizontal framing (~11.6 tiles) on phones
      this.renderScale = Math.min(this.cssW / 560, this.cssH / WORLD_HEIGHT);
      this.renderScale = Math.max(0.54, Math.min(1.05, this.renderScale));
    } else {
      this.renderScale = this.cssH / WORLD_HEIGHT;
      // On very narrow landscape keep nice min horizontal breadth
      if (this.cssW / this.renderScale < 680) {
        this.renderScale = this.cssW / 680;
      }
    }

    this.viewW = this.cssW / this.renderScale;
    this.viewH = this.cssH / this.renderScale;
    this.initAmbient();
  }

  // ---- PUBLIC CONTROL ACTIONS ----

  public startNewGame(): void {
    this.audio.unlock();
    this.audio.uiClick();
    this.score = 0;
    this.totalBones = 0;
    this.lives = 3;
    this.catsCaught = 0;
    this.isNewRecord = false;
    this.highScore = getTopScore();
    this.stageNumber = 1;
    this.showHint = true;
    this.hintTimer = 7.0;
    this.playerMovedOnce = false;
    this.clearInputs();
    this.loadStage(1, false);
    this.phase = 'playing';
    this.audio.startMusic(this.level.theme.id);
    this.audio.setMusicMood({ star: false, hurry: false, theme: this.level.theme.id });
    this.audio.meow(true);
    this.emitHud(true);
  }

  public nextStage(): void {
    if (this.phase !== 'stage_clear') return;
    this.audio.uiClick();
    const keepSuper = this.player.isSuper;
    this.stageNumber += 1;
    this.stageClearSummary = null;
    this.pendingClearSummary = null;
    this.stageClearDelay = 0;
    this.showHint = false;
    this.clearInputs();
    this.loadStage(this.stageNumber, keepSuper);
    this.phase = 'playing';
    this.audio.startMusic(this.level.theme.id);
    this.audio.setMusicMood({ star: false, hurry: false, theme: this.level.theme.id });
    this.audio.meow(true);
    this.emitHud(true);
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.audio.stopMusic();
      this.audio.uiClick();
      this.emitHud(true);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.audio.uiClick();
      this.audio.startMusic(this.level.theme.id);
      this.emitHud(true);
    }
  }

  public returnToTitle(): void {
    this.audio.stopMusic();
    this.audio.uiClick();
    this.stageClearSummary = null;
    this.pendingClearSummary = null;
    this.clearInputs();
    this.highScore = getTopScore();
    this.loadStage(1, false);
    this.setupAttractMode();
    this.phase = 'title';
    this.emitHud(true);
  }

  public toggleMute(): void {
    this.audio.toggleMute();
    this.emitHud(true);
  }

  public refreshHighScore(): void {
    this.highScore = getTopScore();
    this.emitHud(true);
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  public getFinalStats(): { score: number; stage: number; catsCaught: number } {
    return { score: Math.floor(this.score), stage: this.stageNumber, catsCaught: this.catsCaught };
  }

  // ---- INPUT HANDLERS ----

  public handleKeyDown(e: KeyboardEvent): void {
    // Allow natural typing inside high score input
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

    const code = e.code;
    const gameKey =
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'Space' ||
      code === 'KeyA' ||
      code === 'KeyD' ||
      code === 'KeyW' ||
      code === 'KeyZ' ||
      code === 'KeyX' ||
      code === 'KeyK' ||
      code === 'ShiftLeft' ||
      code === 'ShiftRight';

    if (gameKey) e.preventDefault();

    if (e.repeat) return;

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing' || this.phase === 'paused') {
        this.togglePause();
      }
      return;
    }

    if (code === 'Enter' || code === 'Space') {
      if (this.phase === 'stage_clear') {
        this.nextStage();
        return;
      }
      if (this.phase === 'title') {
        this.startNewGame();
        return;
      }
    }

    if ((code === 'KeyR' || code === 'Enter') && this.phase === 'gameover') {
      this.startNewGame();
      return;
    }

    this.keyMap.add(code);
    this.syncInputFlags(
      code === 'Space' || code === 'ArrowUp' || code === 'KeyW' || code === 'KeyZ',
      code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyX' || code === 'KeyK'
    );
  }

  public handleKeyUp(e: KeyboardEvent): void {
    this.keyMap.delete(e.code);
    this.syncInputFlags(false, false);
  }

  public handleBlur(): void {
    this.keyMap.clear();
    this.touchState = { left: false, right: false, jump: false, dash: false };
    this.syncInputFlags(false, false);
  }

  public setTouchControl(ctrl: 'left' | 'right' | 'jump' | 'dash', active: boolean): void {
    const prev = this.touchState[ctrl];
    this.touchState[ctrl] = active;
    if (active) this.audio.unlock();
    this.syncInputFlags(ctrl === 'jump' && active && !prev, ctrl === 'dash' && active && !prev);
  }

  private clearInputs(): void {
    this.keyMap.clear();
    this.touchState = { left: false, right: false, jump: false, dash: false };
    this.input = { left: false, right: false, jumpHeld: false, jumpPressed: false, dashHeld: false, dashPressed: false };
  }

  private syncInputFlags(jumpJustPressed: boolean, dashJustPressed: boolean): void {
    const k = this.keyMap;
    this.input.left = k.has('ArrowLeft') || k.has('KeyA') || this.touchState.left;
    this.input.right = k.has('ArrowRight') || k.has('KeyD') || this.touchState.right;
    this.input.jumpHeld = k.has('Space') || k.has('ArrowUp') || k.has('KeyW') || k.has('KeyZ') || this.touchState.jump;
    this.input.dashHeld = k.has('ShiftLeft') || k.has('ShiftRight') || k.has('KeyX') || k.has('KeyK') || this.touchState.dash;
    if (jumpJustPressed) this.input.jumpPressed = true;
    if (dashJustPressed) this.input.dashPressed = true;
  }

  // ---- STAGE LOADING & ATTRACT MODE ----

  private loadStage(num: number, keepSuper: boolean): void {
    this.level = buildLevel(num);
    this.timeLeft = this.level.timeLimit;
    this.stageBonesCollected = 0;
    this.checkpointX = this.level.playerStart.x;
    this.powerUps = [];
    this.tileBounces = [];
    this.tileBounceMap.clear();
    this.particles = [];
    this.popups = [];
    this.shakeAmp = 0;
    this.hitstopTimer = 0;
    this.flashAlpha = 0;
    this.stageClearDelay = 0;
    this.stageBannerTimer = 2.1;
    this.pendingClearSummary = null;
    this.stageClearSummary = null;

    this.spawnPlayer(this.level.playerStart.x, keepSuper);
    this.spawnCat(this.level.catStart.x, this.level.catStart.y);
    this.camX = 0;
    this.initAmbient();
  }

  private spawnPlayer(startX: number, isSuper: boolean): void {
    const w = isSuper ? 34 : 30;
    const h = isSuper ? 42 : 34;
    const groundY = this.findSafeSurfaceY(startX + w * 0.5);
    this.player = {
      x: startX,
      y: groundY - h,
      vx: 0,
      vy: 0,
      w,
      h,
      facing: 1,
      onGround: true,
      wasOnGround: true,
      coyoteTimer: 0,
      jumpBuffer: 0,
      isSuper,
      starTimer: 0,
      invulnTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      canAirDash: true,
      skidding: false,
      runCycle: 0,
      squashX: 1,
      squashY: 1,
      earBounce: 0,
      earVel: 0,
      tailWag: 0,
      stompCombo: 0,
      barkRingTimer: 0,
      dead: false,
      deathTimer: 0,
      winAnimTimer: 0,
      growFlash: 0,
      lastBonkTime: 0,
    };
  }

  private spawnCat(x: number, y: number): void {
    this.cat = {
      x,
      y,
      vx: 0,
      vy: 0,
      w: 32,
      h: 32,
      facing: -1,
      onGround: true,
      runCycle: 0,
      tailPhase: 0,
      state: 'tease_start',
      stateTimer: 0.65,
      yarnCooldown: 4.5,
      stunTimer: 0,
      squashX: 1,
      squashY: 1,
      bubbleText: '¡Miau!',
      bubbleTimer: 1.5,
      lastPerchIdx: -1,
      jumpCooldown: 0,
      corneredX: this.level.goalX - 18,
      corneredY: this.level.goalSurfaceY - 32,
      bellPhase: 0,
    };
  }

  private setupAttractMode(): void {
    this.player.x = 2 * TILE;
    this.player.y = GROUND_ROW * TILE - this.player.h;
    this.player.isSuper = false;
    this.cat.x = 7.4 * TILE;
    this.cat.y = GROUND_ROW * TILE - this.cat.h;
    this.cat.state = 'run';
    this.cat.facing = 1;
    this.cat.bubbleText = '¡Miau!';
    this.cat.bubbleTimer = 2.0;
    this.camX = 0;
  }

  private initAmbient(): void {
    const count = this.level?.theme.ambientKind === 'fireflies' ? 28 : 20;
    const colors =
      this.level?.theme.ambientKind === 'petals'
        ? ['#ffdf9a', '#ffb2a0', '#ffecc4']
        : this.level?.theme.ambientKind === 'fireflies'
        ? ['#fff6a6', '#d9ffaa']
        : ['#ffffff', '#fff7cc', '#e5ffea'];

    this.ambient = [];
    for (let i = 0; i < count; i++) {
      this.ambient.push({
        x: Math.random() * this.viewW,
        y: Math.random() * (WORLD_HEIGHT - 120),
        r: 1.8 + Math.random() * 2.4,
        vx: -10 - Math.random() * 18,
        vy: this.level?.theme.ambientKind === 'petals' ? 10 + Math.random() * 14 : (Math.random() - 0.5) * 14,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.45 + Math.random() * 0.45,
        color: colors[i % colors.length],
      });
    }
  }

  // ---- MAIN TIMESTEP LOOP ----

  private tick(dt: number): void {
    if (this.phase === 'paused') return;

    this.accumulator += dt;
    while (this.accumulator >= FIXED_DT) {
      this.accumulator -= FIXED_DT;
      this.worldTime += FIXED_DT;
      this.updateAmbient(FIXED_DT);

      if (this.phase === 'title') {
        this.stepAttract(FIXED_DT);
      } else if (this.phase === 'playing') {
        if (this.hitstopTimer > 0) {
          this.hitstopTimer = Math.max(0, this.hitstopTimer - FIXED_DT);
          this.updateShake(FIXED_DT);
        } else {
          this.stepPlaying(FIXED_DT);
        }
      } else if (this.phase === 'stage_clear') {
        this.stepCelebration(FIXED_DT);
      } else if (this.phase === 'gameover') {
        this.updateParticles(FIXED_DT);
        this.updatePopups(FIXED_DT);
        this.updateShake(FIXED_DT);
      }
    }

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud(false);
    }
  }

  private stepAttract(dt: number): void {
    // Living delightful animated Mario-park chase looping smoothly behind the title logo!
    const p = this.player;
    const c = this.cat;

    // Auto-run Toby right behind Michi, jumping cleanly over obstacles & pits!
    const targetSpeed = 195;
    p.vx = targetSpeed;
    p.facing = 1;
    p.runCycle += dt * 13;
    p.tailWag += dt * 14;
    if (p.onGround && this.shouldAttractJump(p.x + p.w, p.y + p.h)) {
      p.vy = -656;
      p.onGround = false;
      p.squashX = 0.84;
      p.squashY = 1.2;
      this.spawnDust(p.x + p.w * 0.5, p.y + p.h, 4);
    }
    this.applySimpleGravityAndMove(p, dt);
    this.recoverSquashAndEars(p, dt);

    // Occasional cheerful dust trail
    this.dustStepTimer += dt;
    if (p.onGround && this.dustStepTimer > 0.16) {
      this.dustStepTimer = 0;
      this.spawnDust(p.x + 6, p.y + p.h - 2, 1);
    }

    // Keep Michi joyfully racing right ahead in frame!
    const idealLead = Math.min(250, this.viewW * 0.3);
    const diff = c.x - p.x;
    c.vx = diff < idealLead ? 222 : diff > idealLead + 60 ? 168 : 196;
    c.facing = 1;
    c.runCycle += dt * 15;
    c.tailPhase += dt * 8;
    c.bellPhase += dt * 14;
    if (c.onGround && this.shouldAttractJump(c.x + c.w, c.y + c.h)) {
      c.vy = -658;
      c.onGround = false;
    }
    this.applySimpleGravityAndMove(c, dt);
    if (c.y > WORLD_HEIGHT) {
      c.y = GROUND_ROW * TILE - c.h - 48;
      c.vy = 0;
    }
    if (p.y > WORLD_HEIGHT) {
      p.y = GROUND_ROW * TILE - p.h - 48;
      p.vy = 0;
    }
    c.bubbleTimer -= dt;
    if (c.bubbleTimer < -2.4) {
      c.bubbleText = Math.random() < 0.5 ? '¡Miau!' : '¡Atrápame!';
      c.bubbleTimer = 1.8;
    }

    // Seamless loop back around stage start before reaching pit maze end
    if (p.x > 40 * TILE) {
      p.x = 2 * TILE;
      p.y = GROUND_ROW * TILE - p.h;
      p.vy = 0;
      c.x = p.x + Math.min(230, this.viewW * 0.28);
      c.y = GROUND_ROW * TILE - c.h;
      c.vy = 0;
      this.camX = 0;
    } else {
      const wantCam = Math.max(0, p.x - this.viewW * 0.28);
      this.camX += (wantCam - this.camX) * 0.14;
    }

    this.updateParticles(dt);
  }

  private shouldAttractJump(frontX: number, footY: number): boolean {
    for (let look = 18; look <= 72; look += 22) {
      const checkCol = Math.floor((frontX + look) / TILE);
      const bodyRow = Math.floor((footY - 12) / TILE);
      const belowRow = Math.floor((footY + 12) / TILE);
      if (isSolidTile(this.getTile(checkCol, bodyRow))) return true;
      if (belowRow === GROUND_ROW && this.getTile(checkCol, GROUND_ROW) === TileType.EMPTY) return true;
    }
    return false;
  }

  private stepCelebration(dt: number): void {
    this.player.tailWag += dt * 22;
    this.cat.tailPhase += dt * 7;
    this.cat.bellPhase += dt * 8;
    this.updateParticles(dt);
    this.updatePopups(dt);
    this.updateShake(dt);
    if (Math.random() < 0.22) {
      this.particles.push({
        x: (this.player.x + this.cat.x) * 0.5 + (Math.random() - 0.5) * 80,
        y: this.cat.y - 12,
        vx: (Math.random() - 0.5) * 45,
        vy: -55 - Math.random() * 55,
        size: 8 + Math.random() * 6,
        life: 1.1,
        maxLife: 1.1,
        color: Math.random() < 0.5 ? '#ff6996' : '#ffcf38',
        kind: Math.random() < 0.65 ? 'heart' : 'star',
        rot: 0,
        vrot: (Math.random() - 0.5) * 2,
        gravity: -10,
      });
    }
  }

  private stepPlaying(dt: number): void {
    // Handle catch celebration windup right before unveiling crisp Stage Clear card
    if (this.pendingClearSummary) {
      this.stageClearDelay -= dt;
      this.stepCelebration(dt);
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.2);
      if (this.stageClearDelay <= 0) {
        this.stageClearSummary = this.pendingClearSummary;
        this.pendingClearSummary = null;
        this.phase = 'stage_clear';
        this.emitHud(true);
      }
      return;
    }

    // Auto-fade brief beginning control hints once player moves
    if (this.stageBannerTimer > 0) {
      this.stageBannerTimer = Math.max(0, this.stageBannerTimer - dt);
    }

    if (this.showHint) {
      if (this.input.left || this.input.right || this.input.jumpHeld || this.input.dashHeld) {
        if (!this.playerMovedOnce) {
          this.playerMovedOnce = true;
          this.hintTimer = Math.min(this.hintTimer, 2.2);
        }
      }
      this.hintTimer -= dt;
      if (this.hintTimer <= 0) this.showHint = false;
    }

    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.8);

    // Stage timer (only ticks while player is alive)
    if (!this.player.dead) {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.timeLeft <= 0) {
        this.killPlayer('¡Se acabó el tiempo!');
      }
    }

    // Update checkpoint seamlessly at halfway mark!
    const midX = this.level.goalX * 0.5;
    if (!this.player.dead && this.player.x > midX && this.checkpointX < midX) {
      this.checkpointX = this.findNearestSafeGroundX(midX);
      this.spawnPopup(this.player.x + 16, this.player.y - 24, '¡PUNTO MEDIO!', '#7ef5a2', 1.08);
      this.audio.powerupAppear();
    }

    this.updateTileBounces(dt);
    this.updatePlayer(dt);
    this.updateCat(dt);
    this.updatePowerUps(dt);
    this.updateEnemies(dt);
    this.checkBones();
    this.checkPlayerCatCatch();
    this.updateCamera(dt);
    this.updateParticles(dt);
    this.updatePopups(dt);
    this.updateShake(dt);

    // Sync upbeat music tempo dynamically!
    const dist = Math.abs(this.cat.x - this.player.x);
    this.audio.setMusicMood({
      star: this.player.starTimer > 0,
      hurry: (dist < 220 && this.cat.state !== 'tease_start') || this.timeLeft < 35,
      theme: this.level.theme.id,
    });

    // Clear one-frame edge triggers
    this.input.jumpPressed = false;
    this.input.dashPressed = false;
  }

  // ---- PLAYER PHYSICS & CONTROLS ----

  private updatePlayer(dt: number): void {
    const p = this.player;

    if (p.dead) {
      p.deathTimer -= dt;
      p.vy = Math.min(PHYSICS.MAX_FALL, p.vy + PHYSICS.GRAVITY_DOWN * 0.8 * dt);
      p.y += p.vy * dt;
      if (p.deathTimer <= 0) {
        this.lives -= 1;
        if (this.lives <= 0) {
          this.phase = 'gameover';
          this.audio.stopMusic();
          if (this.score > getTopScore() && this.score > 0) {
            this.isNewRecord = true;
          }
          this.emitHud(true);
        } else {
          // Instant snappy respawn keeping bones & momentum fair!
          this.spawnPlayer(this.checkpointX, false);
          this.player.invulnTimer = 1.6;
          // Bring cat back nicely ahead of respawn so the fun chase immediately resumes!
          const safeCatX = Math.min(this.level.goalX - 48, Math.max(this.checkpointX + 260, this.cat.x));
          const cappedCatX = Math.min(this.checkpointX + 360, safeCatX);
          const cy = this.findSafeSurfaceY(cappedCatX) - this.cat.h;
          this.cat.x = cappedCatX;
          this.cat.y = cy;
          this.cat.vy = 0;
          this.cat.state = 'run';
          this.cat.bubbleText = '¡Miau!';
          this.cat.bubbleTimer = 1.3;
          // Clear stray yarn balls near player
          this.level.enemies = this.level.enemies.filter((e) => e.kind !== 'yarn');
          this.camX = Math.max(0, this.player.x - this.viewW * 0.3);
          this.audio.startMusic(this.level.theme.id);
          this.emitHud(true);
        }
      }
      return;
    }

    // Cooldowns & timers
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.growFlash > 0) p.growFlash = Math.max(0, p.growFlash - dt);
    if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    if (p.starTimer > 0) {
      p.starTimer = Math.max(0, p.starTimer - dt);
      this.starTrailTimer += dt;
      if (this.starTrailTimer >= 0.055) {
        this.starTrailTimer = 0;
        this.particles.push({
          x: p.x + Math.random() * p.w,
          y: p.y + Math.random() * p.h,
          vx: (Math.random() - 0.5) * 45,
          vy: -25 - Math.random() * 45,
          size: 6 + Math.random() * 4,
          life: 0.42,
          maxLife: 0.42,
          color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
          kind: 'star',
          rot: Math.random() * Math.PI,
          vrot: 5,
          gravity: 30,
        });
      }
    }

    // Coyote & jump buffer
    if (p.onGround) {
      p.coyoteTimer = PHYSICS.COYOTE_TIME;
      p.canAirDash = true;
      p.stompCombo = 0;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    if (this.input.jumpPressed) {
      p.jumpBuffer = PHYSICS.JUMP_BUFFER;
    } else {
      p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);
    }

    // Guau-Dash burst! (Press Shift / X / K / Dash touch button)
    if (this.input.dashPressed && p.dashCooldown <= 0 && (p.onGround || p.canAirDash)) {
      if (this.input.left && !this.input.right) p.facing = -1;
      else if (this.input.right && !this.input.left) p.facing = 1;
      p.dashTimer = PHYSICS.DASH_DURATION;
      p.dashCooldown = PHYSICS.DASH_COOLDOWN;
      if (!p.onGround) p.canAirDash = false;
      p.vx = p.facing * PHYSICS.DASH_SPEED;
      p.vy = Math.min(p.vy, 0) * 0.25;
      p.squashX = 1.28;
      p.squashY = 0.78;
      this.audio.bark();
      this.addShake(3.2);
      // Expanding tactile sonic bark ring!
      this.particles.push({
        x: p.x + p.w * 0.5 + p.facing * 20,
        y: p.y + p.h * 0.45,
        vx: p.facing * 120,
        vy: 0,
        size: 16,
        life: 0.28,
        maxLife: 0.28,
        color: '#fff8d6',
        kind: 'ring',
        rot: 0,
        vrot: 0,
        gravity: 0,
      });
      this.spawnPopup(p.x + p.w * 0.5 + p.facing * 18, p.y - 10, '¡GUAU!', '#fff7c2', 0.88);
      this.spawnDust(p.x + p.w * 0.5 - p.facing * 10, p.y + p.h, 6);
      this.performBarkShockwave();
    }

    // Horizontal motion
    const moveDir = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
    p.skidding = false;

    if (p.dashTimer > 0) {
      p.dashTimer = Math.max(0, p.dashTimer - dt);
      p.vx = p.facing * PHYSICS.DASH_SPEED;
      // Trail bursts during dash
      if (Math.random() < 0.65) {
        this.particles.push({
          x: p.x + p.w * 0.5 - p.facing * 12,
          y: p.y + p.h * 0.6 + (Math.random() - 0.5) * 14,
          vx: -p.facing * 40,
          vy: (Math.random() - 0.5) * 20,
          size: 5 + Math.random() * 4,
          life: 0.25,
          maxLife: 0.25,
          color: '#fff6e0',
          kind: 'dust',
          rot: 0,
          vrot: 0,
          gravity: 0,
        });
      }
      // Smash bricks head-on while dashing!
      this.tryDashBreakBrick();
    } else {
      const superAdd = p.isSuper ? PHYSICS.SUPER_BONUS_SPEED : 0;
      const maxSpeed =
        p.starTimer > 0
          ? PHYSICS.STAR_SPEED
          : (this.input.dashHeld ? PHYSICS.SPRINT_SPEED : PHYSICS.WALK_SPEED) + superAdd;

      if (moveDir !== 0) {
        const reversing = p.vx !== 0 && Math.sign(p.vx) !== moveDir;
        if (p.onGround && reversing && Math.abs(p.vx) > 120) {
          p.skidding = true;
          p.vx += moveDir * PHYSICS.GROUND_SKID * dt;
          if (Math.random() < 0.42) {
            this.spawnDust(p.x + p.w * 0.5, p.y + p.h, 1);
          }
        } else {
          const acc = p.onGround ? PHYSICS.GROUND_ACCEL : PHYSICS.AIR_ACCEL;
          p.vx += moveDir * acc * dt;
          if (Math.abs(p.vx) > maxSpeed) {
            // Soft blend down instead of harsh sudden brake after dash
            p.vx += (moveDir * maxSpeed - p.vx) * Math.min(1, dt * 10);
          }
        }
        p.facing = moveDir as 1 | -1;
      } else {
        const decel = p.onGround ? PHYSICS.GROUND_FRICTION : PHYSICS.AIR_DRAG;
        if (Math.abs(p.vx) <= decel * dt) {
          p.vx = 0;
        } else {
          p.vx -= Math.sign(p.vx) * decel * dt;
        }
      }
    }

    // Crisp Mario Jump (coyote + buffered + sprint-jump bonus!)
    if (p.jumpBuffer > 0 && p.coyoteTimer > 0) {
      const speedBonus = Math.abs(p.vx) > 300 ? PHYSICS.SPRINT_JUMP_BONUS : 0;
      p.vy = PHYSICS.JUMP_VEL + speedBonus;
      p.onGround = false;
      p.coyoteTimer = 0;
      p.jumpBuffer = 0;
      p.dashTimer = 0;
      p.squashX = 0.78;
      p.squashY = 1.26;
      p.earVel = 6.5;
      this.spawnDust(p.x + p.w * 0.5, p.y + p.h, 6);
      this.audio.jump(p.isSuper);
    }

    // Variable jump height cut when player releases Jump early while rising!
    if (!this.input.jumpHeld && p.vy < -200 && p.dashTimer <= 0) {
      p.vy *= Math.pow(PHYSICS.JUMP_CUT, dt * 18);
    }

    // Snappy playful fast-pounce drop when pressing Down/S airborne
    const fastDrop = !p.onGround && (this.keyMap.has('ArrowDown') || this.keyMap.has('KeyS'));

    // Tuned Mario gravity (hang at apex, snappy return drop!)
    if (p.dashTimer > 0) {
      p.vy = Math.min(p.vy + 220 * dt, 40);
    } else if (fastDrop) {
      p.vy = Math.min(PHYSICS.MAX_FALL * 1.06, Math.max(p.vy, 240) + PHYSICS.GRAVITY_DOWN * 1.45 * dt);
    } else if (p.vy < 0) {
      const grav = Math.abs(p.vy) < 95 && this.input.jumpHeld ? PHYSICS.GRAVITY_APEX : PHYSICS.GRAVITY_UP;
      p.vy += grav * dt;
    } else {
      const grav = p.vy < 85 && this.input.jumpHeld ? PHYSICS.GRAVITY_APEX * 1.15 : PHYSICS.GRAVITY_DOWN;
      p.vy = Math.min(PHYSICS.MAX_FALL, p.vy + grav * dt);
    }

    // Move & collide axis-separated with ledge forgiveness
    p.wasOnGround = p.onGround;
    const prevBottom = p.y + p.h;
    const prevVy = p.vy;

    // X pass
    p.x += p.vx * dt;
    const maxWorldX = this.level.cols * TILE - p.w - 8;
    if (p.x < 8) {
      p.x = 8;
      p.vx = Math.max(0, p.vx);
    } else if (p.x > maxWorldX) {
      p.x = maxWorldX;
      p.vx = Math.min(0, p.vx);
    }
    this.resolveHorizontalTiles(p);

    // Y pass
    p.y += p.vy * dt;
    p.onGround = false;
    this.resolvePlayerVerticalTiles(p, prevBottom, prevVy);

    // Landing juicy squash + foot dust!
    if (p.onGround && !p.wasOnGround && prevVy > 140) {
      const impact = Math.min(1, prevVy / 680);
      p.squashX = 1 + impact * 0.26;
      p.squashY = 1 - impact * 0.22;
      p.earVel = -5.5 * impact;
      this.spawnDust(p.x + p.w * 0.5, p.y + p.h, 5 + Math.floor(impact * 4));
    }

    // Running foot puffs + cycle animation
    const spd = Math.abs(p.vx);
    if (p.onGround && spd > 35 && !p.skidding) {
      p.runCycle += dt * (spd * 0.056);
      this.dustStepTimer += dt * (spd / 260);
      if (this.dustStepTimer >= 0.17) {
        this.dustStepTimer = 0;
        this.spawnDust(p.x + p.w * 0.5 - p.facing * 10, p.y + p.h - 1, 1);
      }
    }

    // Exciting fast tail wagging as Toby closes right in on Michi!
    const catDist = Math.abs(this.cat.x - p.x);
    const wagRate = catDist < 260 ? 22 : spd > 80 ? 14 : 7.5;
    p.tailWag += dt * wagRate;

    this.recoverSquashAndEars(p, dt);

    // Water/pit fall
    if (p.y > WORLD_HEIGHT + 24) {
      this.killPlayer('¡Splash!');
    }
  }

  private recoverSquashAndEars(p: Player, dt: number): void {
    p.squashX += (1 - p.squashX) * Math.min(1, dt * 15);
    p.squashY += (1 - p.squashY) * Math.min(1, dt * 15);
    // Cute spring-damped floppy ear bounce physics!
    const targetEar = !p.onGround ? Math.max(-0.35, Math.min(0.65, -p.vy * 0.001)) : 0;
    const force = (targetEar - p.earBounce) * 58;
    p.earVel = (p.earVel + force * dt) * Math.pow(0.08, dt);
    p.earBounce += p.earVel * dt;
  }

  private resolveHorizontalTiles(e: { x: number; y: number; w: number; h: number; vx: number }): boolean {
    const topRow = Math.max(0, Math.floor((e.y + 3) / TILE));
    const botRow = Math.min(WORLD_ROWS - 1, Math.floor((e.y + e.h - 3) / TILE));
    let hit = false;

    if (e.vx > 0) {
      const col = Math.floor((e.x + e.w) / TILE);
      for (let r = topRow; r <= botRow; r++) {
        if (isSolidTile(this.getTile(col, r))) {
          e.x = col * TILE - e.w;
          e.vx = 0;
          hit = true;
          break;
        }
      }
    } else if (e.vx < 0) {
      const col = Math.floor(e.x / TILE);
      for (let r = topRow; r <= botRow; r++) {
        if (isSolidTile(this.getTile(col, r))) {
          e.x = (col + 1) * TILE;
          e.vx = 0;
          hit = true;
          break;
        }
      }
    }
    return hit;
  }

  private resolvePlayerVerticalTiles(p: Player, prevBottom: number, prevVy: number): void {
    const leftCol = Math.max(0, Math.floor((p.x + 3) / TILE));
    const rightCol = Math.min(this.level.cols - 1, Math.floor((p.x + p.w - 3) / TILE));

    if (p.vy >= 0) {
      const botRow = Math.floor((p.y + p.h) / TILE);
      // 1. Check solid ground/block/pipe
      for (let c = leftCol; c <= rightCol; c++) {
        const t = this.getTile(c, botRow);
        if (isSolidTile(t)) {
          p.y = botRow * TILE - p.h;
          p.vy = 0;
          p.onGround = true;
          return;
        }
      }
      // 2. Check joyful one-way boardwalks & BOUNCY striped café awnings!
      if (botRow >= 0 && botRow < WORLD_ROWS) {
        const topY = botRow * TILE;
        if (prevBottom <= topY + 12 && p.y + p.h >= topY) {
          for (let c = leftCol; c <= rightCol; c++) {
            const t = this.getTile(c, botRow);
            if (t === TileType.BOUNCE) {
              p.y = topY - p.h;
              const diving = this.keyMap.has('ArrowDown') || this.keyMap.has('KeyS');
              const boost = diving
                ? PHYSICS.AWNING_BOUNCE - 60
                : this.input.jumpHeld
                ? PHYSICS.AWNING_BOUNCE - 42
                : PHYSICS.AWNING_BOUNCE;
              p.vy = boost;
              p.onGround = false;
              p.canAirDash = true;
              p.stompCombo = 0;
              p.squashX = 0.72;
              p.squashY = 1.34;
              p.earVel = 8;
              // Squash adjacent tiles of the same striped awning visually!
              this.triggerTileBounce(c, botRow, true);
              if (this.getTile(c - 1, botRow) === TileType.BOUNCE) this.triggerTileBounce(c - 1, botRow, true);
              if (this.getTile(c + 1, botRow) === TileType.BOUNCE) this.triggerTileBounce(c + 1, botRow, true);
              this.audio.bounce();
              this.addShake(3.2);
              this.spawnConfetti(p.x + p.w * 0.5, topY + 4, 8);
              this.addScore(50);
              if (prevVy > 80) {
                this.spawnPopup(p.x + p.w * 0.5, topY - 14, '¡BOING!', '#ffeb73', 0.96);
              }
              return;
            }
          }
          for (let c = leftCol; c <= rightCol; c++) {
            if (this.getTile(c, botRow) === TileType.ONEWAY) {
              p.y = topY - p.h;
              p.vy = 0;
              p.onGround = true;
              return;
            }
          }
        }
      }
    } else if (p.vy < 0) {
      // Rising — check classic Mario head-bonk & smooth corner forgiveness!
      const topRow = Math.floor(p.y / TILE);
      if (topRow < 0) return;

      const hitCols: number[] = [];
      for (let c = leftCol; c <= rightCol; c++) {
        if (isSolidTile(this.getTile(c, topRow))) {
          hitCols.push(c);
        }
      }
      if (hitCols.length === 0) return;

      // Subtle corner nudge when merely brushing one solid corner by <= 10px
      if (hitCols.length === 1) {
        const hc = hitCols[0];
        const blockLeft = hc * TILE;
        const blockRight = blockLeft + TILE;
        const playerCenter = p.x + p.w * 0.5;
        if (p.x + p.w - blockLeft <= 10 && !isSolidTile(this.getTile(hc - 1, topRow)) && playerCenter < blockLeft) {
          p.x = blockLeft - p.w - 0.5;
          return;
        }
        if (blockRight - p.x <= 10 && !isSolidTile(this.getTile(hc + 1, topRow)) && playerCenter > blockRight) {
          p.x = blockRight + 0.5;
          return;
        }
      }

      // Snap below ceiling and activate the tile closest to Toby's center head!
      p.y = (topRow + 1) * TILE;
      p.vy = 45;
      p.squashX = 1.22;
      p.squashY = 0.82;
      const centerX = p.x + p.w * 0.5;
      let bestCol = hitCols[0];
      let bestDist = Infinity;
      for (const hc of hitCols) {
        const d = Math.abs(hc * TILE + TILE * 0.5 - centerX);
        if (d < bestDist) {
          bestDist = d;
          bestCol = hc;
        }
      }
      this.hitBlockFromBelow(bestCol, topRow);
    }
  }

  private hitBlockFromBelow(col: number, row: number): void {
    const t = this.getTile(col, row);
    const cx = col * TILE + TILE * 0.5;
    const topY = row * TILE;

    // Stomp-pop any grounded enemy perched atop the bumped block (true Mario detail!)
    for (const e of this.level.enemies) {
      if (e.state === 'dead' || e.state === 'squashed' || e.kind === 'plant') continue;
      if (
        e.x + e.w > col * TILE + 2 &&
        e.x < (col + 1) * TILE - 2 &&
        Math.abs(e.y + e.h - topY) < 12
      ) {
        this.knockEnemyOut(e, e.x + e.w * 0.5 >= cx ? 1 : -1, 200);
      }
    }

    if (t === TileType.Q_BONE) {
      this.setTile(col, row, TileType.USED);
      this.triggerTileBounce(col, row, false);
      this.grantBone(cx, topY - 12, false, true);
    } else if (t === TileType.Q_MULTI) {
      const key = `${col},${row}`;
      const left = (this.level.multiBlockHits.get(key) ?? 1) - 1;
      if (left <= 0) {
        this.setTile(col, row, TileType.USED);
        this.level.multiBlockHits.delete(key);
      } else {
        this.level.multiBlockHits.set(key, left);
      }
      this.triggerTileBounce(col, row, false);
      this.grantBone(cx, topY - 12, left === 0, true);
    } else if (t === TileType.Q_SUPER) {
      this.setTile(col, row, TileType.USED);
      this.triggerTileBounce(col, row, false);
      this.spawnPowerUp('super_bone', col * TILE + 8, topY - 6);
      this.audio.powerupAppear();
      this.addShake(2.8);
    } else if (t === TileType.Q_STAR) {
      this.setTile(col, row, TileType.USED);
      this.triggerTileBounce(col, row, false);
      this.spawnPowerUp('star_ball', col * TILE + 8, topY - 6);
      this.audio.powerupAppear();
      this.addShake(3.4);
    } else if (t === TileType.BRICK) {
      if (this.player.isSuper || this.player.starTimer > 0) {
        this.shatterBrick(col, row);
      } else {
        this.triggerTileBounce(col, row, false);
        this.audio.blockHit();
        this.addShake(2);
      }
    } else if (t === TileType.USED) {
      this.audio.blockHit();
    }
  }

  private shatterBrick(col: number, row: number): void {
    this.setTile(col, row, TileType.EMPTY);
    const cx = col * TILE + TILE * 0.5;
    const cy = row * TILE + TILE * 0.5;
    const theme = this.level.theme;
    const dirs = [
      [-120, -340],
      [120, -340],
      [-85, -210],
      [85, -210],
    ];
    for (const [vx, vy] of dirs) {
      this.particles.push({
        x: cx + (vx > 0 ? 8 : -8),
        y: cy + (vy < -280 ? -8 : 8),
        vx: vx + (Math.random() - 0.5) * 40,
        vy,
        size: 15,
        life: 0.9,
        maxLife: 0.9,
        color: theme.brickMain,
        kind: 'brick',
        rot: Math.random() * 2,
        vrot: (vx > 0 ? 1 : -1) * 9,
        gravity: 1180,
      });
    }
    this.addScore(50);
    this.spawnPopup(cx, cy - 10, '+50', '#ffe39c', 0.85);
    this.audio.brickBreak();
    this.addShake(4.8);
    this.hitstopTimer = 0.028;
  }

  private tryDashBreakBrick(): void {
    const p = this.player;
    const probeX = p.facing === 1 ? p.x + p.w + 5 : p.x - 5;
    const col = Math.floor(probeX / TILE);
    const rTop = Math.floor((p.y + 4) / TILE);
    const rBot = Math.floor((p.y + p.h - 4) / TILE);
    for (let r = rTop; r <= rBot; r++) {
      if (this.getTile(col, r) === TileType.BRICK) {
        this.shatterBrick(col, r);
      }
    }
  }

  private performBarkShockwave(): void {
    const p = this.player;
    const frontX = p.x + p.w * 0.5 + p.facing * 44;
    const cy = p.y + p.h * 0.5;

    // Knock back enemies & yarn balls cleanly with cute Guau bark!
    for (const e of this.level.enemies) {
      if (e.state === 'dead' || e.state === 'squashed' || e.kind === 'plant') continue;
      const ex = e.x + e.w * 0.5;
      const ey = e.y + e.h * 0.5;
      if (Math.hypot(ex - frontX, ey - cy) < 62) {
        if (e.kind === 'turtle' && e.state === 'shell') {
          e.state = 'shell_spin';
          e.vx = p.facing * 420;
          e.shellKickCooldown = 0.25;
          this.audio.shellKick();
        } else {
          this.knockEnemyOut(e, p.facing, e.kind === 'yarn' ? 200 : 150);
        }
      }
    }

    // Startle Michi for a crisp split second if barking right at his heels!
    const catCx = this.cat.x + this.cat.w * 0.5;
    const catCy = this.cat.y + this.cat.h * 0.5;
    if (
      this.cat.state !== 'caught' &&
      this.cat.state !== 'stunned' &&
      Math.hypot(catCx - frontX, catCy - cy) < 76
    ) {
      this.stunCat('¡Miau!');
    }
  }

  private stunCat(text: string): void {
    const c = this.cat;
    if (c.state === 'caught') return;
    c.state = 'stunned';
    c.stunTimer = 1.35;
    c.vy = -290;
    c.vx = 0;
    c.onGround = false;
    c.squashX = 1.24;
    c.squashY = 0.78;
    c.bubbleText = text;
    c.bubbleTimer = 1.3;
    this.audio.meow(false);
    this.spawnStars(c.x + c.w * 0.5, c.y, 7);
    this.spawnPopup(c.x + c.w * 0.5, c.y - 26, '¡SORPRESA!', '#8ef5e4', 0.95);
    this.addShake(4);
  }

  // ---- MICHI THE LIVE CHASE CAT AI ----

  private updateCat(dt: number): void {
    const c = this.cat;
    const p = this.player;
    c.tailPhase += dt * (c.state === 'run' ? 11 : 6.5);
    c.bellPhase += dt * (Math.abs(c.vx) > 20 ? 18 : 5);
    c.squashX += (1 - c.squashX) * Math.min(1, dt * 13);
    c.squashY += (1 - c.squashY) * Math.min(1, dt * 13);
    if (c.bubbleTimer > 0) c.bubbleTimer = Math.max(0, c.bubbleTimer - dt);
    if (c.jumpCooldown > 0) c.jumpCooldown = Math.max(0, c.jumpCooldown - dt);

    // Sparkling golden collar-bell breadcrumbs when running ahead!
    if (c.state === 'run') {
      this.bellTrailTimer += dt;
      if (this.bellTrailTimer >= 0.22) {
        this.bellTrailTimer = 0;
        this.particles.push({
          x: c.x + c.w * 0.5,
          y: c.y + c.h * 0.55,
          vx: -20 + (Math.random() - 0.5) * 18,
          vy: -18 - Math.random() * 14,
          size: 4.5,
          life: 0.45,
          maxLife: 0.45,
          color: '#a8fff0',
          kind: 'star',
          rot: 0,
          vrot: 4,
          gravity: 0,
        });
      }
    }

    if (c.state === 'caught') {
      return;
    }

    const dxToCat = c.x - p.x;
    const mul = this.level.speedMultiplier;

    if (c.state === 'tease_start') {
      c.facing = -1;
      c.vx = 0;
      c.stateTimer -= dt;
      // Start bolting right away if the player moves quickly or tease expires!
      if (c.stateTimer <= 0 || dxToCat < 170) {
        c.state = 'run';
        c.facing = 1;
        c.vy = -340;
        c.onGround = false;
        c.squashX = 0.8;
        c.squashY = 1.25;
        c.bubbleText = '¡Atrápame!';
        c.bubbleTimer = 1.3;
        this.spawnDust(c.x + c.w * 0.5, c.y + c.h, 6);
      }
    } else if (c.state === 'stunned') {
      c.vx = 0;
      c.stunTimer -= dt;
      if (c.stunTimer <= 0) {
        c.state = 'run';
        c.facing = 1;
      }
    } else if (c.state === 'cornered') {
      // Cornered playfully by the sunny flagpole & doghouse!
      c.x = c.corneredX;
      c.facing = p.x < c.x ? -1 : 1;
      c.vx = 0;
      if (c.onGround && Math.random() < dt * 2.2) {
        c.vy = -270;
        c.onGround = false;
        c.squashX = 0.85;
        c.squashY = 1.18;
      }
      if (c.bubbleTimer <= 0 && dxToCat < 540) {
        c.bubbleText = '¡Miau! ¡Ay!';
        c.bubbleTimer = 1.6;
      }
    } else if (c.state === 'taunt') {
      // Looking back teasingly waiting for Toby so Michi ALWAYS feels alive & catchable!
      c.vx = 0;
      c.facing = -1;
      if (c.onGround && Math.random() < dt * 1.4) {
        c.vy = -240;
        c.onGround = false;
      }
      if (dxToCat < 310 || this.player.starTimer > 0) {
        c.state = 'run';
        c.facing = 1;
        c.bubbleText = '¡Jiji!';
        c.bubbleTimer = 1.0;
        this.audio.meow(true);
        // Playfully nudge a tiny rolling yarn ball as a toy dodge!
        if (c.yarnCooldown <= 0 && dxToCat > 165) {
          this.tossYarnBall();
          c.yarnCooldown = 5.4;
        }
      }
    } else if (c.state === 'run') {
      // Has Michi reached the scenic goal flagpole plaza?
      if (c.x >= c.corneredX) {
        c.x = c.corneredX;
        c.vx = 0;
        c.state = 'cornered';
        c.facing = -1;
        c.bubbleText = '¡Ay!';
        c.bubbleTimer = 2.0;
      } else {
        c.facing = 1;
        // Tuned chase speed: agile and brisk, yet genuinely beat by crisp sprinting, dashes & high routes!
        let speed = 228 * mul;
        if (dxToCat < 175) {
          // Exciting hustle when Toby is breathing right down his tail — still < sprint (372) & dash (525)!
          speed = 296 * Math.min(mul, 1.18);
          if (c.bubbleTimer <= 0 && Math.random() < dt * 1.6) {
            c.bubbleText = '¡Ay, uy!';
            c.bubbleTimer = 1.0;
          }
        } else if (dxToCat > 470) {
          // Pause playfully on safe ground to taunt & wave Toby closer!
          const belowOk = this.isGroundSafeAt(c.x + c.w * 0.5);
          if (c.onGround && belowOk) {
            c.state = 'taunt';
            c.vx = 0;
            c.bubbleText = Math.random() < 0.5 ? '¡Miau!' : '¡Ven aquí!';
            c.bubbleTimer = 2.2;
          } else {
            speed = 135;
          }
        }

        if (c.state === 'run') {
          c.vx = speed;
          c.runCycle += dt * (speed * 0.068);

          // Agile jumps right over pipes, stairs & pits!
          if (c.onGround && c.jumpCooldown <= 0 && this.catNeedsJump(c)) {
            c.vy = -662;
            c.onGround = false;
            c.jumpCooldown = 0.24;
            c.squashX = 0.78;
            c.squashY = 1.24;
            this.spawnDust(c.x + c.w * 0.5, c.y + c.h, 4);
          }

          // Periodically kick a playful slow pink yarn ball backward when comfortably visible!
          c.yarnCooldown -= dt;
          if (c.yarnCooldown <= 0 && c.onGround && dxToCat > 195 && dxToCat < 430 && !p.dead) {
            this.tossYarnBall();
            c.yarnCooldown = Math.max(4.4, 6.6 - this.stageNumber * 0.35);
          }
        }
      }
    }

    // Apply feline physics & solid collision
    const wasGrounded = c.onGround;
    c.vy = Math.min(PHYSICS.MAX_FALL, c.vy + (c.vy < 0 ? 1240 : 1780) * dt);

    const prevX = c.x;
    c.x = Math.min(this.level.goalX + 16, c.x + c.vx * dt);
    const hitWall = this.resolveHorizontalTiles(c);
    // If Michi unexpectedly touched a pipe/step wall mid-run, agilely hop up over it!
    if (hitWall && c.state === 'run' && c.onGround) {
      c.vy = -665;
      c.onGround = false;
      c.x = prevX + 1;
    }

    c.y += c.vy * dt;
    c.onGround = false;
    const leftCol = Math.max(0, Math.floor((c.x + 3) / TILE));
    const rightCol = Math.min(this.level.cols - 1, Math.floor((c.x + c.w - 3) / TILE));
    if (c.vy >= 0) {
      const botRow = Math.floor((c.y + c.h) / TILE);
      for (let col = leftCol; col <= rightCol; col++) {
        const t = this.getTile(col, botRow);
        if (isSolidTile(t) || isOneWayTile(t)) {
          if (c.y + c.h - c.vy * dt <= botRow * TILE + 14) {
            c.y = botRow * TILE - c.h;
            c.vy = t === TileType.BOUNCE ? -660 : 0;
            c.onGround = t !== TileType.BOUNCE;
            if (!wasGrounded && c.onGround) {
              c.squashX = 1.18;
              c.squashY = 0.84;
            }
            break;
          }
        }
      }
    }

    // Foolproof safety vault so Michi never ever gets lost in a pit!
    if (c.y > GROUND_ROW * TILE + 12) {
      const safeX = this.findNearestSafeGroundX(c.x + TILE * 1.6);
      c.x = Math.min(safeX, c.corneredX);
      c.y = GROUND_ROW * TILE - c.h - 24;
      c.vy = -260;
      c.onGround = false;
    }
  }

  private catNeedsJump(c: Cat): boolean {
    const front = c.x + c.w;
    const footY = c.y + c.h;
    const bodyRow = Math.floor((footY - 14) / TILE);
    const highRow = Math.floor((footY - 46) / TILE);
    const groundCheckRow = Math.floor((footY + 10) / TILE);

    for (const look of [18, 44, 72]) {
      const col = Math.floor((front + look) / TILE);
      if (col >= this.level.cols - 2) return false;
      if (isSolidTile(this.getTile(col, bodyRow)) || isSolidTile(this.getTile(col, highRow))) {
        return true;
      }
      if (look <= 52 && groundCheckRow === GROUND_ROW && this.getTile(col, GROUND_ROW) === TileType.EMPTY) {
        return true;
      }
    }
    return false;
  }

  private tossYarnBall(): void {
    const c = this.cat;
    this.level.enemies.push({
      id: this.nextDynamicEnemyId++,
      kind: 'yarn',
      x: c.x - 18,
      y: c.y + 4,
      vx: -145,
      vy: -200,
      w: 28,
      h: 28,
      facing: -1,
      state: 'walk',
      timer: 0,
      animTime: 0,
      baseY: c.y,
      onGround: false,
      shellKickCooldown: 0,
    });
    this.spawnDust(c.x - 6, c.y + c.h * 0.5, 4);
  }

  private checkPlayerCatCatch(): void {
    const p = this.player;
    const c = this.cat;
    if (p.dead || c.state === 'caught' || this.pendingClearSummary) return;

    // Friendly generous hug box around Michi — OR grabbing the sunny goal flagpole when Michi is cornered!
    const touchesCat = aabbOverlap(p.x - 6, p.y - 6, p.w + 12, p.h + 12, c.x - 6, c.y - 6, c.w + 12, c.h + 12);
    const touchesGoalFlag =
      c.state === 'cornered' &&
      aabbOverlap(p.x, p.y, p.w, p.h, this.level.goalX - 18, this.level.goalSurfaceY - 235, 38, 235);
    if (touchesCat || touchesGoalFlag) {
      if (touchesGoalFlag && !touchesCat) {
        // Bring Toby smoothly down to land joyfully side-by-side hugging Michi!
        p.x = c.x - p.w - 2;
        p.y = this.level.goalSurfaceY - p.h;
        c.y = this.level.goalSurfaceY - c.h;
      }
      c.state = 'caught';
      c.vx = 0;
      c.vy = 0;
      c.facing = -1;
      c.bubbleText = '¡Purr! ♥';
      c.bubbleTimer = 4.0;
      p.vx = 0;
      p.vy = 0;
      p.facing = 1;
      p.starTimer = 0;
      this.catsCaught += 1;

      const earlyCatch = c.x < this.level.goalX - 5 * TILE;
      const catchBonus = earlyCatch ? 1500 : 1000;
      const timeBonus = Math.ceil(this.timeLeft) * 10;
      const superBonus = p.isSuper ? 500 : 0;
      const totalAdded = catchBonus + timeBonus + superBonus;
      this.addScore(totalAdded);

      const midX = (p.x + c.x) * 0.5 + 16;
      const midY = Math.min(p.y, c.y);

      // Pure unforgettable Mario-level celebration explosion!
      this.audio.stopMusic();
      this.audio.catchCatFanfare();
      this.hitstopTimer = 0.085;
      this.addShake(7.5);
      this.flashAlpha = 0.42;

      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const spd = 90 + Math.random() * 190;
        this.particles.push({
          x: midX,
          y: midY + 12,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 90,
          size: 10 + Math.random() * 7,
          life: 1.2 + Math.random() * 0.4,
          maxLife: 1.6,
          color: i % 2 === 0 ? '#ff618f' : '#ffdb42',
          kind: i % 3 === 0 ? 'heart' : 'star',
          rot: 0,
          vrot: (Math.random() - 0.5) * 6,
          gravity: 160,
        });
      }
      this.spawnConfetti(midX, midY, 24);
      this.spawnPopup(
        midX,
        midY - 36,
        earlyCatch ? '¡ATRAPADA RELÁMPAGO!' : '¡ATRAPADO!',
        '#fff066',
        1.28
      );
      this.spawnPopup(midX, midY - 6, `+${catchBonus}`, '#8affb6', 1.08);

      this.pendingClearSummary = {
        stageNumber: this.stageNumber,
        stageName: this.level.theme.name,
        earlyCatch,
        catchBonus,
        timeBonus,
        superBonus,
        totalAdded,
        timeLeft: Math.ceil(this.timeLeft),
        bonesCollected: this.stageBonesCollected,
        bonesTotal: this.level.bones.length,
      };
      this.stageClearDelay = 1.25;
      this.emitHud(true);
    }
  }

  // ---- POWER-UPS ----

  private spawnPowerUp(kind: PowerUpItem['kind'], x: number, y: number): void {
    this.powerUps.push({
      id: this.nextPowerId++,
      kind,
      x,
      y,
      vx: kind === 'star_ball' ? 145 : 108,
      vy: 0,
      w: 32,
      h: 32,
      emergeTimer: 0.32,
      startY: y,
      collected: false,
      spin: 0,
    });
  }

  private updatePowerUps(dt: number): void {
    const p = this.player;
    for (const item of this.powerUps) {
      if (item.collected) continue;
      item.spin += dt * 7;
      if (item.emergeTimer > 0) {
        item.emergeTimer = Math.max(0, item.emergeTimer - dt);
        const prog = 1 - item.emergeTimer / 0.32;
        item.y = item.startY - prog * 34;
        continue;
      }

      item.vy = Math.min(PHYSICS.MAX_FALL, item.vy + 1180 * dt);
      item.x += item.vx * dt;
      const oldVx = item.vx;
      if (this.resolveHorizontalTiles(item)) {
        item.vx = -oldVx;
      }
      item.y += item.vy * dt;

      if (item.vy >= 0) {
        const lc = Math.floor((item.x + 2) / TILE);
        const rc = Math.floor((item.x + item.w - 2) / TILE);
        const br = Math.floor((item.y + item.h) / TILE);
        for (let c = lc; c <= rc; c++) {
          const t = this.getTile(c, br);
          if (isSolidTile(t) || isOneWayTile(t)) {
            item.y = br * TILE - item.h;
            // Star Tennis Ball bounces cheerfully just like Mario's Super Star!
            item.vy = item.kind === 'star_ball' ? -410 : 0;
            break;
          }
        }
      }

      if (item.y > WORLD_HEIGHT + 80) {
        item.collected = true;
        continue;
      }

      // Collect!
      if (!p.dead && aabbOverlap(p.x - 4, p.y - 4, p.w + 8, p.h + 8, item.x, item.y, item.w, item.h)) {
        item.collected = true;
        this.audio.powerupGet();
        this.spawnStars(item.x + 16, item.y + 16, 12);
        this.addShake(3.2);
        if (item.kind === 'super_bone') {
          if (!p.isSuper) {
            const bottom = p.y + p.h;
            p.isSuper = true;
            p.w = 34;
            p.h = 42;
            p.y = bottom - p.h;
            p.growFlash = 0.55;
            p.squashX = 1.25;
            p.squashY = 1.25;
          }
          this.addScore(500);
          this.spawnPopup(p.x + p.w * 0.5, p.y - 16, '¡SÚPER TOBY!', '#ffe759', 1.15);
        } else if (item.kind === 'star_ball') {
          p.starTimer = PHYSICS.STAR_DURATION;
          p.growFlash = 0.4;
          this.addScore(1000);
          this.spawnPopup(p.x + p.w * 0.5, p.y - 18, '¡MODO ESTRELLA!', '#b8ff73', 1.2);
        }
        this.emitHud(true);
      }
    }
    this.powerUps = this.powerUps.filter((i) => !i.collected);
  }

  // ---- COLLECTIBLE BONES ----

  private checkBones(): void {
    const p = this.player;
    if (p.dead) return;
    const pcx = p.x + p.w * 0.5;
    const pcy = p.y + p.h * 0.5;
    const reach = p.isSuper ? 34 : 30;

    for (const b of this.level.bones) {
      if (b.collected) continue;
      if (Math.abs(b.x - pcx) < reach && Math.abs(b.y - pcy) < reach) {
        b.collected = true;
        this.stageBonesCollected += 1;
        this.grantBone(b.x, b.y, Boolean(b.isGolden), false);
      }
    }
  }

  private grantBone(x: number, y: number, isGolden: boolean, fromBlock: boolean): void {
    const pts = isGolden ? 300 : 100;
    this.addScore(pts);
    this.totalBones += isGolden ? 3 : 1;
    this.audio.bone(isGolden);

    if (fromBlock) {
      // Iconic Mario spinning golden bone arcing joyously straight above the bumped ? block!
      this.particles.push({
        x,
        y: y + 4,
        vx: 0,
        vy: -350,
        size: isGolden ? 15 : 12,
        life: 0.52,
        maxLife: 0.52,
        color: isGolden ? '#ffd836' : '#fff2ba',
        kind: 'note',
        rot: 0,
        vrot: 11,
        gravity: 960,
      });
    }
    this.spawnStars(x, y, isGolden ? 9 : 5);
    this.spawnPopup(x, y - 10, isGolden ? '+300 ★' : '+100', isGolden ? '#ffe44d' : '#fff7d1', isGolden ? 1.05 : 0.85);

    // Classic Mario 1-UP every 40 bones!
    const prevThreshold = Math.floor((this.totalBones - (isGolden ? 3 : 1)) / 40);
    const newThreshold = Math.floor(this.totalBones / 40);
    if (newThreshold > prevThreshold && this.lives < 9) {
      this.lives += 1;
      this.audio.oneUp();
      this.spawnPopup(this.player.x + 16, this.player.y - 34, '¡+1 VIDA!', '#6eff9a', 1.22);
      this.emitHud(true);
    }
  }

  // ---- PLAYFUL ENEMIES ----

  private updateEnemies(dt: number): void {
    const p = this.player;
    const viewMin = this.camX - 180;
    const viewMax = this.camX + this.viewW + 260;

    for (const e of this.level.enemies) {
      e.animTime += dt;
      if (e.shellKickCooldown > 0) e.shellKickCooldown = Math.max(0, e.shellKickCooldown - dt);

      if (e.state === 'squashed') {
        e.timer -= dt;
        if (e.timer <= 0) e.y = WORLD_HEIGHT + 400;
        continue;
      }

      if (e.state === 'dead') {
        e.x += e.vx * dt;
        e.vy += 1280 * dt;
        e.y += e.vy * dt;
        continue;
      }

      // Gently freeze off-screen enemies until approaching viewport (classic Mario timing!)
      if (e.state !== 'shell_spin' && (e.x > viewMax || e.x + e.w < viewMin - 300)) {
        continue;
      }

      if (e.kind === 'plant') {
        // Gentle friendly rhythmic peek from pipe, hides safely when Toby is right atop the pipe!
        const playerRightAbove = Math.abs(p.x + p.w * 0.5 - (e.x + e.w * 0.5)) < 46;
        const cycle = e.animTime % 4.4;
        let offset = 0;
        if (cycle < 0.7) offset = (cycle / 0.7) * 38;
        else if (cycle < 2.2) offset = 38;
        else if (cycle < 2.9) offset = (1 - (cycle - 2.2) / 0.7) * 38;
        else offset = 0;
        if (playerRightAbove && offset < 8) offset = 0;
        e.y = e.baseY - offset;

        // Only collide when meaningfully emerged
        if (!p.dead && offset > 14) {
          if (aabbOverlap(p.x + 4, p.y + 4, p.w - 8, p.h - 6, e.x + 5, e.y + 6, e.w - 10, offset - 6)) {
            if (p.starTimer > 0) {
              this.knockEnemyOut(e, p.facing, 200);
            } else {
              this.damagePlayer();
            }
          }
        }
        continue;
      }

      if (e.kind === 'bee') {
        // Smooth figure-wave hovering patrol
        e.x += e.vx * dt;
        if (e.patrolMinX !== undefined && e.x < e.patrolMinX) {
          e.x = e.patrolMinX;
          e.vx = Math.abs(e.vx);
        } else if (e.patrolMaxX !== undefined && e.x > e.patrolMaxX) {
          e.x = e.patrolMaxX;
          e.vx = -Math.abs(e.vx);
        }
        e.facing = e.vx >= 0 ? 1 : -1;
        e.y = e.baseY + Math.sin(e.animTime * 3.4) * 14;
      } else if (e.kind === 'yarn') {
        // Playful bouncy magenta yarn ball kicked backwards by Michi!
        e.vy = Math.min(PHYSICS.MAX_FALL, e.vy + 1150 * dt);
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        const bc = Math.floor((e.x + e.w * 0.5) / TILE);
        const br = Math.floor((e.y + e.h) / TILE);
        if (e.vy > 0 && (isSolidTile(this.getTile(bc, br)) || isOneWayTile(this.getTile(bc, br)))) {
          e.y = br * TILE - e.h;
          e.vy = -240; // lively gentle bounce!
        }
        // Reverse gently or pop on tall solid wall
        const frontC = Math.floor((e.x + (e.vx < 0 ? 0 : e.w)) / TILE);
        const midR = Math.floor((e.y + e.h * 0.5) / TILE);
        if (isSolidTile(this.getTile(frontC, midR))) {
          this.spawnConfetti(e.x + 14, e.y + 14, 6);
          e.y = WORLD_HEIGHT + 400;
          continue;
        }
      } else {
        // Ground walkers: wind-up mouse & shell turtle
        if (e.state === 'shell') {
          e.vx = 0;
          e.timer -= dt;
          if (e.timer <= 0) {
            e.state = 'walk';
            e.vx = e.facing * 64;
          }
        } else {
          // Shell spins fast with lively comic puff sparks, knocking enemies & startling Michi!
          if (e.state === 'shell_spin') {
            if (Math.random() < 0.45) {
              this.particles.push({
                x: e.x + e.w * 0.5,
                y: e.y + e.h - 4,
                vx: -Math.sign(e.vx) * (30 + Math.random() * 40),
                vy: -25 - Math.random() * 30,
                size: 4.5,
                life: 0.25,
                maxLife: 0.25,
                color: '#fff2be',
                kind: 'dust',
                rot: 0,
                vrot: 0,
                gravity: 20,
              });
            }
            for (const o of this.level.enemies) {
              if (o === e || o.state === 'dead' || o.state === 'squashed' || o.kind === 'plant') continue;
              if (aabbOverlap(e.x, e.y, e.w, e.h, o.x, o.y, o.w, o.h)) {
                this.knockEnemyOut(o, e.vx >= 0 ? 1 : -1, 300);
              }
            }
            // Kicking a shell into Michi dizzy-stuns him so you can pounce & win!
            if (
              this.cat.state !== 'caught' &&
              this.cat.state !== 'stunned' &&
              aabbOverlap(e.x, e.y, e.w, e.h, this.cat.x, this.cat.y, this.cat.w, this.cat.h)
            ) {
              this.stunCat('¡Pum! ¡Miau!');
              this.addScore(400);
            }
          }

          // Smart turn around right before pits for walking turtles
          if (e.kind === 'turtle' && e.state === 'walk' && e.onGround) {
            const lookX = e.vx > 0 ? e.x + e.w + 4 : e.x - 4;
            const lc = Math.floor(lookX / TILE);
            const lr = Math.floor((e.y + e.h + 8) / TILE);
            if (lr < WORLD_ROWS && !isSolidTile(this.getTile(lc, lr)) && !isOneWayTile(this.getTile(lc, lr))) {
              e.vx = -e.vx;
            }
          }

          const oldVx = e.vx;
          e.x += e.vx * dt;
          if (this.resolveHorizontalTiles(e)) {
            e.vx = -oldVx;
            if (e.state === 'shell_spin') this.audio.blockHit();
          }
          e.facing = e.vx >= 0 ? 1 : -1;
        }

        // Gravity
        e.vy = Math.min(PHYSICS.MAX_FALL, e.vy + 1480 * dt);
        e.y += e.vy * dt;
        e.onGround = false;
        const lc = Math.floor((e.x + 3) / TILE);
        const rc = Math.floor((e.x + e.w - 3) / TILE);
        const br = Math.floor((e.y + e.h) / TILE);
        if (e.vy >= 0) {
          for (let c = lc; c <= rc; c++) {
            const t = this.getTile(c, br);
            if (isSolidTile(t) || (isOneWayTile(t) && e.y + e.h - e.vy * dt <= br * TILE + 12)) {
              e.y = br * TILE - e.h;
              e.vy = 0;
              e.onGround = true;
              break;
            }
          }
        }
      }

      // Player vs Enemy interaction (generous stomp framing for peak fun!)
      if (!p.dead && aabbOverlap(p.x + 3, p.y + 3, p.w - 6, p.h - 4, e.x + 2, e.y + 2, e.w - 4, e.h - 2)) {
        if (p.starTimer > 0) {
          this.knockEnemyOut(e, p.facing, 250);
          continue;
        }
        if (p.dashTimer > 0 && (e.kind === 'yarn' || e.kind === 'mouse' || e.kind === 'bee')) {
          this.knockEnemyOut(e, p.facing, 200);
          continue;
        }

        // Stationary turtle shell -> awesome kick!
        if (e.kind === 'turtle' && e.state === 'shell') {
          if (e.shellKickCooldown <= 0) {
            const dir = p.x + p.w * 0.5 < e.x + e.w * 0.5 ? 1 : -1;
            e.state = 'shell_spin';
            e.vx = dir * 420;
            e.shellKickCooldown = 0.25;
            this.audio.shellKick();
            this.addShake(3.2);
            this.addScore(150);
            this.spawnPopup(e.x + 18, e.y - 12, '¡ZAS! +150', '#ffdc5e', 0.96);
          }
          continue;
        }

        // Generous Mario stomp check (descending OR landing anywhere in top half of enemy)
        const prevFootY = p.y + p.h - p.vy * dt;
        const isStomp = p.vy >= -30 && prevFootY <= e.y + e.h * 0.62;
        if (isStomp) {
          p.stompCombo += 1;
          const pts = STOMP_SCORES[Math.min(p.stompCombo - 1, STOMP_SCORES.length - 1)];
          p.y = e.y - p.h;
          p.vy = this.input.jumpHeld ? PHYSICS.STOMP_BOUNCE_HOLD : PHYSICS.STOMP_BOUNCE;
          p.onGround = false;
          p.canAirDash = true;
          p.squashX = 1.24;
          p.squashY = 0.78;
          this.hitstopTimer = 0.04;
          this.addShake(3.8);
          this.audio.stomp(p.stompCombo);
          this.addScore(pts);

          const label = p.stompCombo >= 2 ? `+${pts} ×${p.stompCombo}!` : `+${pts}`;
          this.spawnPopup(e.x + e.w * 0.5, e.y - 10, label, p.stompCombo >= 2 ? '#8eff9c' : '#fff7c4', p.stompCombo >= 2 ? 1.1 : 0.94);
          this.spawnStars(e.x + e.w * 0.5, e.y + 4, 7);

          if (e.kind === 'mouse') {
            e.state = 'squashed';
            e.timer = 0.36;
            e.vx = 0;
          } else if (e.kind === 'turtle') {
            e.state = 'shell';
            e.vx = 0;
            e.timer = 5.5;
            e.shellKickCooldown = 0.22;
          } else if (e.kind === 'bee' || e.kind === 'yarn') {
            e.state = 'dead';
            e.vx = p.facing * 90;
            e.vy = -220;
            if (e.kind === 'yarn') this.spawnConfetti(e.x + 14, e.y + 14, 10);
          }

          if (p.stompCombo >= 5 && this.lives < 9) {
            this.lives += 1;
            this.audio.oneUp();
            this.spawnPopup(p.x + 16, p.y - 28, '¡1-UP!', '#6effa4', 1.22);
          }
        } else {
          // Side hit (only if shell isn't on fresh kick grace window)
          if (e.state === 'shell_spin' && e.shellKickCooldown > 0) continue;
          this.damagePlayer();
        }
      }
    }

    // Remove off-world dead/despawned entities cleanly
    this.level.enemies = this.level.enemies.filter((e) => e.y < WORLD_HEIGHT + 220 && e.x > -120);
  }

  private knockEnemyOut(e: Enemy, dir: 1 | -1, pts: number): void {
    e.state = 'dead';
    e.vx = dir * 185;
    e.vy = -310;
    this.audio.stomp(2);
    this.addShake(3.6);
    this.hitstopTimer = 0.025;
    this.addScore(pts);
    this.spawnStars(e.x + e.w * 0.5, e.y + e.h * 0.5, 8);
    this.spawnPopup(e.x + e.w * 0.5, e.y - 10, `+${pts}`, '#ffe570', 0.95);
  }

  private damagePlayer(): void {
    const p = this.player;
    if (p.invulnTimer > 0 || p.starTimer > 0 || p.dead) return;

    if (p.isSuper) {
      // Classic Super Mario grace hit — shrinks back to cute regular Toby with brief protection!
      const bottom = p.y + p.h;
      p.isSuper = false;
      p.w = 30;
      p.h = 34;
      p.y = bottom - p.h;
      p.invulnTimer = PHYSICS.INVULN_TIME;
      p.growFlash = 0.5;
      p.vy = -260;
      p.squashX = 1.25;
      p.squashY = 0.78;
      this.hitstopTimer = 0.055;
      this.addShake(6.5);
      this.flashAlpha = 0.28;
      this.audio.hurt();
      this.spawnDust(p.x + p.w * 0.5, p.y + p.h * 0.5, 10);
      this.emitHud(true);
    } else {
      this.killPlayer('¡Auch!');
    }
  }

  private killPlayer(label: string): void {
    const p = this.player;
    if (p.dead) return;
    p.dead = true;
    p.isSuper = false;
    p.starTimer = 0;
    p.vx = 0;
    p.vy = -490;
    p.deathTimer = 1.25;
    this.hitstopTimer = 0.06;
    this.addShake(8);
    this.flashAlpha = 0.34;
    this.audio.stopMusic();
    this.audio.loseLife();
    this.spawnPopup(p.x + p.w * 0.5, Math.min(p.y - 10, WORLD_HEIGHT - 80), label, '#ff9aa8', 1.1);
    this.emitHud(true);
  }

  // ---- HELPER PHYSICS & EFFECTS ----

  private applySimpleGravityAndMove(ent: { x: number; y: number; vx: number; vy: number; w: number; h: number; onGround: boolean }, dt: number): void {
    ent.vy = Math.min(PHYSICS.MAX_FALL, ent.vy + 1500 * dt);
    ent.x += ent.vx * dt;
    this.resolveHorizontalTiles(ent);
    ent.y += ent.vy * dt;
    ent.onGround = false;
    if (ent.vy >= 0) {
      const lc = Math.floor((ent.x + 3) / TILE);
      const rc = Math.floor((ent.x + ent.w - 3) / TILE);
      const br = Math.floor((ent.y + ent.h) / TILE);
      for (let c = lc; c <= rc; c++) {
        if (isSolidTile(this.getTile(c, br))) {
          ent.y = br * TILE - ent.h;
          ent.vy = 0;
          ent.onGround = true;
          break;
        }
      }
    }
  }

  private findSafeSurfaceY(x: number): number {
    const col = Math.max(0, Math.min(this.level.cols - 1, Math.floor(x / TILE)));
    for (let r = 0; r < WORLD_ROWS; r++) {
      if (isSolidTile(this.getTile(col, r))) return r * TILE;
    }
    return GROUND_ROW * TILE;
  }

  private isGroundSafeAt(x: number): boolean {
    const col = Math.floor(x / TILE);
    if (col < 1 || col >= this.level.cols - 2) return false;
    return (
      isSolidTile(this.getTile(col, GROUND_ROW)) &&
      isSolidTile(this.getTile(col + 1, GROUND_ROW)) &&
      !isSolidTile(this.getTile(col, GROUND_ROW - 1))
    );
  }

  private findNearestSafeGroundX(approxX: number): number {
    const startCol = Math.max(2, Math.min(this.level.cols - 6, Math.floor(approxX / TILE)));
    for (let offset = 0; offset < 12; offset++) {
      for (const dir of [1, -1]) {
        const c = startCol + offset * dir;
        if (c > 2 && c < this.level.cols - 4) {
          if (
            this.getTile(c, GROUND_ROW) === TileType.GROUND &&
            this.getTile(c, GROUND_ROW - 1) === TileType.EMPTY &&
            this.getTile(c, GROUND_ROW - 2) === TileType.EMPTY
          ) {
            return c * TILE + 8;
          }
        }
      }
    }
    return 3 * TILE;
  }

  private findShadowBelow(cx: number, footY: number): number | null {
    const col = Math.floor(cx / TILE);
    if (col < 0 || col >= this.level.cols) return null;
    const startRow = Math.max(0, Math.floor((footY - 2) / TILE));
    for (let r = startRow; r < WORLD_ROWS; r++) {
      const t = this.getTile(col, r);
      if (isSolidTile(t) || isOneWayTile(t)) {
        return r * TILE;
      }
    }
    return null;
  }

  private getTile(col: number, row: number): TileType {
    if (col < 0 || col >= this.level.cols || row < 0 || row >= WORLD_ROWS) return TileType.EMPTY;
    return this.level.tiles[row * this.level.cols + col] as TileType;
  }

  private setTile(col: number, row: number, t: TileType): void {
    if (col < 0 || col >= this.level.cols || row < 0 || row >= WORLD_ROWS) return;
    this.level.tiles[row * this.level.cols + col] = t;
  }

  private triggerTileBounce(col: number, row: number, downward: boolean): void {
    const dur = downward ? 0.24 : 0.2;
    this.tileBounces.push({ col, row, timer: dur, duration: downward ? -dur : dur });
  }

  private updateTileBounces(dt: number): void {
    this.tileBounceMap.clear();
    for (let i = this.tileBounces.length - 1; i >= 0; i--) {
      const b = this.tileBounces[i];
      b.timer -= dt;
      if (b.timer <= 0) {
        this.tileBounces.splice(i, 1);
      } else {
        const down = b.duration < 0;
        const absDur = Math.abs(b.duration);
        const prog = 1 - b.timer / absDur;
        const off = Math.sin(prog * Math.PI) * (down ? 10 : -11);
        this.tileBounceMap.set(`${b.col},${b.row}`, off);
      }
    }
  }

  private updateCamera(dt: number): void {
    const p = this.player;
    if (p.dead) return;
    // Generous forward look-ahead framing so players always read upcoming jumps AND watch Michi!
    const lead = p.facing === 1 ? this.viewW * 0.34 : this.viewW * 0.44;
    const maxCam = Math.max(0, this.level.cols * TILE - this.viewW);
    const target = Math.max(0, Math.min(maxCam, p.x - lead));
    this.camX += (target - this.camX) * Math.min(1, dt * 8.5);
  }

  private addScore(pts: number): void {
    this.score += pts;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.isNewRecord = true;
    }
  }

  private addShake(amp: number): void {
    this.shakeAmp = Math.min(11, Math.max(this.shakeAmp, amp));
  }

  private updateShake(dt: number): void {
    if (this.shakeAmp > 0.1) {
      this.shakeX = (Math.random() * 2 - 1) * this.shakeAmp;
      this.shakeY = (Math.random() * 2 - 1) * this.shakeAmp;
      this.shakeAmp *= Math.pow(0.0008, dt);
    } else {
      this.shakeAmp = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }
  }

  private spawnDust(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 220) break;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 16,
        y: y - 2,
        vx: (Math.random() - 0.5) * 85,
        vy: -22 - Math.random() * 48,
        size: 4.5 + Math.random() * 4.5,
        life: 0.34 + Math.random() * 0.18,
        maxLife: 0.52,
        color: this.level.theme.isNight ? '#c8e4ef' : '#fff8ec',
        kind: 'dust',
        rot: 0,
        vrot: 0,
        gravity: 30,
      });
    }
  }

  private spawnStars(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 240) break;
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 65 + Math.random() * 125;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 45,
        size: 6 + Math.random() * 4.5,
        life: 0.42 + Math.random() * 0.25,
        maxLife: 0.67,
        color: i % 2 === 0 ? '#ffe14f' : '#fffbe0',
        kind: 'star',
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 10,
        gravity: 240,
      });
    }
  }

  private spawnConfetti(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 260) break;
      const a = -Math.PI * (0.1 + Math.random() * 0.8);
      const spd = 95 + Math.random() * 210;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 40,
        size: 8 + Math.random() * 5,
        life: 0.85 + Math.random() * 0.55,
        maxLife: 1.4,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        kind: 'confetti',
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 14,
        gravity: 380,
      });
    }
  }

  private spawnPopup(x: number, y: number, text: string, color: string, scale = 1): void {
    this.popups.push({
      x,
      y,
      vy: -56,
      text,
      color,
      scale,
      life: 0.92,
      maxLife: 0.92,
    });
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
      } else {
        pt.vy += pt.gravity * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.rot += pt.vrot * dt;
      }
    }
  }

  private updatePopups(dt: number): void {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const f = this.popups[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.popups.splice(i, 1);
      } else {
        f.y += f.vy * dt;
        f.vy *= Math.pow(0.18, dt);
      }
    }
  }

  private updateAmbient(dt: number): void {
    for (const m of this.ambient) {
      m.x += (m.vx + Math.sin(this.worldTime * 1.1 + m.phase) * 8) * dt;
      m.y += (m.vy + Math.cos(this.worldTime * 1.5 + m.phase) * 6) * dt;
      if (m.x < -20) m.x = this.viewW + 20;
      if (m.x > this.viewW + 20) m.x = -20;
      if (m.y < -20) m.y = WORLD_HEIGHT - 110;
      if (m.y > WORLD_HEIGHT - 95) m.y = 10;
    }
  }

  // ---- RENDERING (Crisp 60fps 2D Storybook Layers!) ----

  private render(): void {
    const ctx = this.ctx;
    const theme = this.level.theme;

    ctx.save();
    ctx.scale(this.dpr * this.renderScale, this.dpr * this.renderScale);

    // Align world vertically so ground rests crisply at screen bottom on tall portrait phones too!
    const worldOffY = Math.max(0, this.viewH - WORLD_HEIGHT);

    // 1. Luminous Sky + Distant Parallax Landmarks
    drawBackground(ctx, theme, this.camX, this.viewW, this.viewH, this.worldTime);

    // 2. Ambient softly glowing pollen / petals / fireflies
    ctx.save();
    ctx.translate(0, worldOffY);
    drawAmbientMotes(ctx, this.ambient, theme, this.worldTime);
    ctx.restore();

    // 3. Playable Foreground World Layer (with tactile camera shake!)
    ctx.save();
    ctx.translate(Math.round(-this.camX + this.shakeX), Math.round(worldOffY + this.shakeY));

    // Gentle sunlit sparkling water inside pit gaps
    drawPitShimmer(ctx, this.level, this.camX, this.viewW, this.worldTime);

    // Pipe snap-bud plants draw right behind pipe lips for seamless emerging effect!
    for (const e of this.level.enemies) {
      if (e.kind === 'plant' && e.x > this.camX - 80 && e.x < this.camX + this.viewW + 80) {
        drawEnemy(ctx, e, this.worldTime);
      }
    }

    // Playable terrain, beveled bricks, golden ? blocks, glossy pipes, bridges & bouncy awnings
    drawWorldTiles(ctx, this.level, this.camX, this.viewW, this.worldTime, this.tileBounceMap);

    // Charming background street decor (hydrants, bushes, flowers, lamps, benches)
    drawDecorPosts(ctx, this.level, this.camX, this.viewW, this.worldTime);

    // Grand final doghouse & paw flagpole goal plaza
    if (this.level.goalX > this.camX - 240 && this.level.goalX < this.camX + this.viewW + 240) {
      drawGoalPlaza(ctx, this.level, this.worldTime, this.cat.state === 'caught');
    }

    // Gleaming collectible bone trails
    for (const b of this.level.bones) {
      if (b.collected) continue;
      if (b.x < this.camX - 40 || b.x > this.camX + this.viewW + 40) continue;
      drawBone(ctx, b, this.worldTime);
    }

    // Power-ups (Super Bone & shimmering Star Tennis Ball)
    for (const item of this.powerUps) {
      drawPowerUp(ctx, item, this.worldTime);
    }

    // Toybox enemies (wind-up mice, turtles, bees, yarn balls)
    for (const e of this.level.enemies) {
      if (e.kind === 'plant') continue;
      if (e.x < this.camX - 80 || e.x > this.camX + this.viewW + 80) continue;
      drawEnemy(ctx, e, this.worldTime);
    }

    // Michi the mischievous cat!
    const catNear = Math.abs(this.cat.x - this.player.x) < 200;
    const catShadow = this.findShadowBelow(this.cat.x + this.cat.w * 0.5, this.cat.y + this.cat.h);
    drawCat(ctx, this.cat, this.worldTime, catShadow, catNear && this.phase === 'playing');

    // Hero Toby the puppy!
    const puppyShadow = this.findShadowBelow(this.player.x + this.player.w * 0.5, this.player.y + this.player.h);
    const happyWin = this.cat.state === 'caught';
    drawPuppy(ctx, this.player, this.worldTime, puppyShadow, happyWin);

    // Juicy particles (dust, bark sonic rings, confetti, brick chips, pink hearts, stars)
    drawParticles(ctx, this.particles);

    // Crisp popup feedback numbers & shouts
    drawPopups(ctx, this.popups);

    ctx.restore();

    // 4. Live off-screen Michi chase distance indicator badge!
    if (this.phase === 'playing' && this.cat.state !== 'caught' && !this.player.dead) {
      const catScreenX = this.cat.x + this.cat.w * 0.5 - this.camX;
      const catScreenY = this.cat.y + worldOffY;
      const distMeters = Math.max(1, Math.round(Math.abs(this.cat.x - this.player.x) / TILE));
      if (catScreenX > this.viewW - 12) {
        drawCatPointer(ctx, catScreenY, this.viewW, this.viewH, distMeters, this.worldTime, 1);
      } else if (catScreenX < 12) {
        drawCatPointer(ctx, catScreenY, this.viewW, this.viewH, distMeters, this.worldTime, -1);
      }
    }

    // 5. Crisp brief slide-away Stage Intro banner (celebrates every lush new world!)
    if (this.phase === 'playing' && this.stageBannerTimer > 0) {
      const t = this.stageBannerTimer;
      const enter = Math.min(1, (2.1 - t) / 0.22);
      const exit = Math.min(1, t / 0.32);
      const alpha = enter * exit;
      const slideY = (1 - enter) * -18;
      const loopTag = this.stageNumber > 3 ? ' ★ Turbo' : '';
      const label = `Nivel ${this.stageNumber} · ${theme.name}${loopTag}`;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(this.viewW * 0.5, 118 + slideY);
      ctx.font = '700 22px Fredoka, Nunito, sans-serif';
      const w = ctx.measureText(label).width + 44;
      ctx.fillStyle = 'rgba(255, 249, 232, 0.94)';
      ctx.strokeStyle = '#381f10';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.roundRect(-w * 0.5, -22, w, 44, 22);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#381f10';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 1);
      ctx.restore();
    }

    // 6. Crisp brief impact celebration flash
    if (this.flashAlpha > 0.01) {
      ctx.fillStyle = `rgba(255, 250, 224, ${this.flashAlpha})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }

    ctx.restore();
  }

  // ---- HUD SNAPSHOT ----

  private emitHud(force: boolean): void {
    if (!force && this.phase === 'title') return;
    const goalSpan = Math.max(1, this.level.goalX - this.level.playerStart.x);
    const progP = Math.max(0, Math.min(1, (this.player.x - this.level.playerStart.x) / goalSpan));
    const progC = Math.max(0, Math.min(1, (this.cat.x - this.level.playerStart.x) / goalSpan));
    const distM = Math.max(0, Math.round(Math.abs(this.cat.x - this.player.x) / TILE));

    this.onHud({
      phase: this.phase,
      score: Math.floor(this.score),
      highScore: Math.floor(this.highScore),
      bones: this.totalBones,
      lives: this.lives,
      stage: this.stageNumber,
      stageName: this.level.theme.name,
      timeLeft: Math.ceil(this.timeLeft),
      isSuper: this.player.isSuper,
      starRatio: Math.max(0, Math.min(1, this.player.starTimer / PHYSICS.STAR_DURATION)),
      dashReady: this.player.dashCooldown <= 0.02,
      progressPlayer: progP,
      progressCat: progC,
      catDistanceMeters: distM,
      catNear: distM <= 4 && this.cat.state !== 'caught',
      comboCount: this.player.stompCombo,
      muted: this.audio.isMuted(),
      showHint: this.showHint && this.stageNumber === 1,
      stageClear: this.stageClearSummary,
      isNewRecord: this.isNewRecord,
      catsCaught: this.catsCaught,
      themeId: this.level.theme.id,
    });
  }
}
