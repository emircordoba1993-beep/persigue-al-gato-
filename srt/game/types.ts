export const TILE = 48;
export const WORLD_ROWS = 14;
export const WORLD_HEIGHT = WORLD_ROWS * TILE; // 672px
export const GROUND_ROW = 12; // surface y = 576px

export const PHYSICS = {
  WALK_SPEED: 280,
  SPRINT_SPEED: 372,
  STAR_SPEED: 432,
  SUPER_BONUS_SPEED: 16,
  GROUND_ACCEL: 1920,
  GROUND_SKID: 3400,
  GROUND_FRICTION: 2050,
  AIR_ACCEL: 1420,
  AIR_DRAG: 260,
  JUMP_VEL: -652,
  SPRINT_JUMP_BONUS: -22,
  JUMP_CUT: 0.5,
  GRAVITY_UP: 1280,
  GRAVITY_APEX: 800,
  GRAVITY_DOWN: 1980,
  MAX_FALL: 780,
  AWNING_BOUNCE: -770,
  STOMP_BOUNCE: -420,
  STOMP_BOUNCE_HOLD: -575,
  DASH_SPEED: 525,
  DASH_DURATION: 0.17,
  DASH_COOLDOWN: 0.85,
  COYOTE_TIME: 0.12,
  JUMP_BUFFER: 0.13,
  INVULN_TIME: 1.65,
  STAR_DURATION: 8.5,
} as const;

export const enum TileType {
  EMPTY = 0,
  GROUND = 1,      // Grass-topped dirt (auto-surfaces if air above)
  BRICK = 2,       // Breakable terracotta/wood block
  Q_BONE = 3,      // Question block -> golden bone(s)
  Q_SUPER = 4,     // Question block -> Super Bone power-up
  Q_STAR = 5,      // Question block -> Star Tennis Ball power-up
  Q_MULTI = 6,     // Question block -> rapid 4-bone bonus block
  USED = 7,        // Spent question block
  STONE = 8,       // Indestructible carved stair/curb stone
  PIPE_TL = 9,     // Pipe rim top-left
  PIPE_TR = 10,    // Pipe rim top-right
  PIPE_BL = 11,    // Pipe shaft left
  PIPE_BR = 12,    // Pipe shaft right
  ONEWAY = 13,     // Semi-solid decorative wooden/park bridge
  BOUNCE = 14,     // Semi-solid striped bouncy awning!
}

export type GamePhase = 'title' | 'playing' | 'paused' | 'stage_clear' | 'gameover';

export type WorldThemeId = 'park' | 'sunset' | 'night';

export interface ThemePalette {
  id: WorldThemeId;
  name: string;
  subtitle: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  sunColor: string;
  sunGlow: string;
  cloudFill: string;
  cloudShade: string;
  farHill: string;
  farHillTop: string;
  nearHill: string;
  nearHillTop: string;
  sceneryAccent: string;
  grassTop: string;
  grassMid: string;
  grassRim: string;
  dirtMain: string;
  dirtDark: string;
  dirtPebble: string;
  brickMain: string;
  brickLight: string;
  brickDark: string;
  brickMortar: string;
  pipeMain: string;
  pipeLight: string;
  pipeDark: string;
  pipeEdge: string;
  stoneMain: string;
  stoneLight: string;
  stoneDark: string;
  awningA: string;
  awningB: string;
  outline: string;
  ambientKind: 'pollen' | 'petals' | 'fireflies';
  isNight: boolean;
}

export interface TileBounce {
  col: number;
  row: number;
  timer: number; // counts down from 0.22 to 0
  duration: number;
}

export interface BoneCollectible {
  id: number;
  x: number;
  y: number;
  collected: boolean;
  isGolden?: boolean; // big special bone (300pts)
  bobPhase: number;
}

export type PowerUpKind = 'super_bone' | 'star_ball' | 'heart_treat';

export interface PowerUpItem {
  id: number;
  kind: PowerUpKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  emergeTimer: number;
  startY: number;
  collected: boolean;
  spin: number;
}

export type EnemyKind = 'mouse' | 'turtle' | 'bee' | 'yarn' | 'plant';

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  state: 'walk' | 'shell' | 'shell_spin' | 'squashed' | 'dead';
  timer: number;
  animTime: number;
  baseY: number;
  patrolMinX?: number;
  patrolMaxX?: number;
  onGround: boolean;
  shellKickCooldown: number;
}

export interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  onGround: boolean;
  wasOnGround: boolean;
  coyoteTimer: number;
  jumpBuffer: number;
  isSuper: boolean;
  starTimer: number;
  invulnTimer: number;
  dashTimer: number;
  dashCooldown: number;
  canAirDash: boolean;
  skidding: boolean;
  runCycle: number;
  squashX: number;
  squashY: number;
  earBounce: number;
  earVel: number;
  tailWag: number;
  stompCombo: number;
  barkRingTimer: number;
  dead: boolean;
  deathTimer: number;
  winAnimTimer: number;
  growFlash: number;
  lastBonkTime: number;
}

export interface Cat {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  onGround: boolean;
  runCycle: number;
  tailPhase: number;
  state: 'tease_start' | 'run' | 'taunt' | 'cornered' | 'caught' | 'stunned';
  stateTimer: number;
  yarnCooldown: number;
  stunTimer: number;
  squashX: number;
  squashY: number;
  bubbleText: string;
  bubbleTimer: number;
  lastPerchIdx: number;
  jumpCooldown: number;
  corneredX: number;
  corneredY: number;
  bellPhase: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  color2?: string;
  kind: 'dust' | 'spark' | 'star' | 'brick' | 'heart' | 'ring' | 'confetti' | 'leaf' | 'note';
  rot: number;
  vrot: number;
  gravity: number;
  text?: string;
}

export interface FloatingPopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface AmbientMote {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
  alpha: number;
  color: string;
}

export interface LevelData {
  stageNumber: number;
  theme: ThemePalette;
  cols: number;
  tiles: Uint8Array;
  multiBlockHits: Map<string, number>;
  bones: BoneCollectible[];
  enemies: Enemy[];
  playerStart: { x: number; y: number };
  catStart: { x: number; y: number };
  catPerches: number[]; // x positions where Michi briefly pauses to grin if well ahead
  goalX: number;
  goalSurfaceY: number;
  timeLimit: number;
  decorPosts: Array<{ x: number; y: number; kind: 'sign' | 'bush' | 'lamp' | 'hydrant' | 'flowers' | 'bench' }>;
  speedMultiplier: number;
}

export interface StageClearSummary {
  stageNumber: number;
  stageName: string;
  earlyCatch: boolean;
  catchBonus: number;
  timeBonus: number;
  superBonus: number;
  totalAdded: number;
  timeLeft: number;
  bonesCollected: number;
  bonesTotal: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  score: number;
  highScore: number;
  bones: number;
  lives: number;
  stage: number;
  stageName: string;
  timeLeft: number;
  isSuper: boolean;
  starRatio: number; // 0..1
  dashReady: boolean;
  progressPlayer: number; // 0..1 along level
  progressCat: number;    // 0..1 along level
  catDistanceMeters: number;
  catNear: boolean;
  comboCount: number;
  muted: boolean;
  showHint: boolean;
  stageClear: StageClearSummary | null;
  isNewRecord: boolean;
  catsCaught: number;
  themeId: WorldThemeId;
}

export interface HighScoreEntry {
  id: string;
  name: string;
  score: number;
  stage: number;
  catsCaught: number;
  date: string;
}

export interface InputState {
  left: boolean;
  right: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  dashHeld: boolean;
  dashPressed: boolean;
}
