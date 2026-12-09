import {
  GROUND_ROW,
  TILE,
  TileType,
  WORLD_ROWS,
  type BoneCollectible,
  type Enemy,
  type EnemyKind,
  type LevelData,
  type ThemePalette,
} from './types';

export const THEMES: Record<'park' | 'sunset' | 'night', ThemePalette> = {
  park: {
    id: 'park',
    name: 'Parque Soleado',
    subtitle: 'Mundo 1',
    skyTop: '#2f9cf0',
    skyMid: '#7ad0ff',
    skyBottom: '#dff6ff',
    sunColor: '#fff6b8',
    sunGlow: 'rgba(255, 244, 170, 0.42)',
    cloudFill: '#ffffff',
    cloudShade: '#d8eefc',
    farHill: '#7bc98d',
    farHillTop: '#9be0a6',
    nearHill: '#52b868',
    nearHillTop: '#78d984',
    sceneryAccent: '#e66551',
    grassTop: '#6ce04c',
    grassMid: '#3eb838',
    grassRim: '#258a29',
    dirtMain: '#c97e48',
    dirtDark: '#a55e30',
    dirtPebble: '#e09d67',
    brickMain: '#d46b3c',
    brickLight: '#ef9360',
    brickDark: '#9e4522',
    brickMortar: '#6a2d15',
    pipeMain: '#30be4a',
    pipeLight: '#85ef7e',
    pipeDark: '#1b8533',
    pipeEdge: '#155422',
    stoneMain: '#b8aa98',
    stoneLight: '#dfd5c6',
    stoneDark: '#8a7c6b',
    awningA: '#f24b4b',
    awningB: '#fff6e8',
    outline: '#341e12',
    ambientKind: 'pollen',
    isNight: false,
  },
  sunset: {
    id: 'sunset',
    name: 'Tejados al Sol',
    subtitle: 'Mundo 2',
    skyTop: '#c94f6d',
    skyMid: '#f48c5f',
    skyBottom: '#ffe29c',
    sunColor: '#fff3be',
    sunGlow: 'rgba(255, 210, 118, 0.5)',
    cloudFill: '#fff0dd',
    cloudShade: '#f5be9f',
    farHill: '#b06478',
    farHillTop: '#cc7c84',
    nearHill: '#8a4c60',
    nearHillTop: '#ab6370',
    sceneryAccent: '#f9ca6b',
    grassTop: '#a6cc3b',
    grassMid: '#769f28',
    grassRim: '#4d731b',
    dirtMain: '#b56343',
    dirtDark: '#8c432b',
    dirtPebble: '#d4825d',
    brickMain: '#c8553d',
    brickLight: '#e88264',
    brickDark: '#8d3224',
    brickMortar: '#5c1f17',
    pipeMain: '#1ea8a8',
    pipeLight: '#7ce5de',
    pipeDark: '#127378',
    pipeEdge: '#0b474d',
    stoneMain: '#c89b79',
    stoneLight: '#e9c7aa',
    stoneDark: '#91674a',
    awningA: '#1ea8a8',
    awningB: '#fff5e0',
    outline: '#361918',
    ambientKind: 'petals',
    isNight: false,
  },
  night: {
    id: 'night',
    name: 'Feria Nocturna',
    subtitle: 'Mundo 3',
    skyTop: '#162456',
    skyMid: '#26467e',
    skyBottom: '#4276a1',
    sunColor: '#fff6c9',
    sunGlow: 'rgba(255, 240, 178, 0.34)',
    cloudFill: '#6489b8',
    cloudShade: '#426191',
    farHill: '#254a6e',
    farHillTop: '#386891',
    nearHill: '#1d5669',
    nearHillTop: '#2f7a88',
    sceneryAccent: '#ffd466',
    grassTop: '#46d19a',
    grassMid: '#269e76',
    grassRim: '#166e56',
    dirtMain: '#5d5784',
    dirtDark: '#423d66',
    dirtPebble: '#7f79a8',
    brickMain: '#8b5ea3',
    brickLight: '#b98ad1',
    brickDark: '#5e3b73',
    brickMortar: '#372149',
    pipeMain: '#eb6c4e',
    pipeLight: '#ffa788',
    pipeDark: '#b3432c',
    pipeEdge: '#6b2217',
    stoneMain: '#848fb5',
    stoneLight: '#b3bee0',
    stoneDark: '#586285',
    awningA: '#f5a623',
    awningB: '#fff6dc',
    outline: '#1a1530',
    ambientKind: 'fireflies',
    isNight: true,
  },
};

class LevelBuilder {
  public cols: number;
  public tiles: Uint8Array;
  public bones: BoneCollectible[] = [];
  public enemies: Enemy[] = [];
  public multiBlockHits = new Map<string, number>();
  public decorPosts: LevelData['decorPosts'] = [];
  private nextBoneId = 1;
  private nextEnemyId = 1;

  constructor(cols: number) {
    this.cols = cols;
    this.tiles = new Uint8Array(cols * WORLD_ROWS);
    // Start with continuous cozy solid ground
    for (let c = 0; c < cols; c++) {
      this.set(c, GROUND_ROW, TileType.GROUND);
      this.set(c, GROUND_ROW + 1, TileType.GROUND);
    }
  }

  public set(col: number, row: number, t: TileType): void {
    if (col < 0 || col >= this.cols || row < 0 || row >= WORLD_ROWS) return;
    this.tiles[row * this.cols + col] = t;
    if (t === TileType.Q_MULTI) {
      this.multiBlockHits.set(`${col},${row}`, 5);
    }
  }

  public get(col: number, row: number): TileType {
    if (col < 0 || col >= this.cols || row < 0 || row >= WORLD_ROWS) return TileType.EMPTY;
    return this.tiles[row * this.cols + col] as TileType;
  }

  public pit(startCol: number, width: number): void {
    // Hard safety cap: never wider than 3 tiles (144px) for effortless fair jumping
    const safeW = Math.min(3, Math.max(1, width));
    for (let c = startCol; c < startCol + safeW; c++) {
      this.set(c, GROUND_ROW, TileType.EMPTY);
      this.set(c, GROUND_ROW + 1, TileType.EMPTY);
    }
  }

  public pipe(col: number, height: number, hasPlant = false): void {
    // height 2 or 3 tiles above ground
    const h = Math.max(2, Math.min(3, height));
    const topRow = GROUND_ROW - h;
    this.set(col, topRow, TileType.PIPE_TL);
    this.set(col + 1, topRow, TileType.PIPE_TR);
    for (let r = topRow + 1; r < GROUND_ROW; r++) {
      this.set(col, r, TileType.PIPE_BL);
      this.set(col + 1, r, TileType.PIPE_BR);
    }
    if (hasPlant) {
      const centerX = (col + 1) * TILE;
      const topY = topRow * TILE;
      this.enemies.push({
        id: this.nextEnemyId++,
        kind: 'plant',
        x: centerX - 16,
        y: topY,
        vx: 0,
        vy: 0,
        w: 32,
        h: 40,
        facing: -1,
        state: 'walk',
        timer: 0,
        animTime: Math.random() * 4,
        baseY: topY,
        onGround: false,
        shellKickCooldown: 0,
      });
    }
  }

  public row(startCol: number, r: number, types: TileType[]): void {
    for (let i = 0; i < types.length; i++) {
      if (types[i] !== TileType.EMPTY) {
        this.set(startCol + i, r, types[i]);
      }
    }
  }

  public bridge(startCol: number, r: number, width: number): void {
    for (let i = 0; i < width; i++) {
      this.set(startCol + i, r, TileType.ONEWAY);
    }
  }

  public awning(startCol: number, r: number, width = 2): void {
    for (let i = 0; i < width; i++) {
      this.set(startCol + i, r, TileType.BOUNCE);
    }
  }

  public stairsUp(startCol: number, steps: number, baseRow = GROUND_ROW): void {
    for (let s = 0; s < steps; s++) {
      for (let h = 0; h <= s; h++) {
        this.set(startCol + s, baseRow - 1 - h, TileType.STONE);
      }
    }
  }

  public stairsDown(startCol: number, steps: number, baseRow = GROUND_ROW): void {
    for (let s = 0; s < steps; s++) {
      const count = steps - s;
      for (let h = 0; h < count; h++) {
        this.set(startCol + s, baseRow - 1 - h, TileType.STONE);
      }
    }
  }

  public plateau(startCol: number, width: number, topRow: number): void {
    for (let c = startCol; c < startCol + width; c++) {
      for (let r = topRow; r < GROUND_ROW; r++) {
        this.set(c, r, TileType.GROUND);
      }
    }
  }

  public boneLine(startCol: number, row: number, count: number, goldenLast = false): void {
    for (let i = 0; i < count; i++) {
      this.bones.push({
        id: this.nextBoneId++,
        x: (startCol + i + 0.5) * TILE,
        y: (row + 0.5) * TILE,
        collected: false,
        isGolden: goldenLast && i === count - 1,
        bobPhase: i * 0.45,
      });
    }
  }

  public boneArc(centerCol: number, baseRow: number, count: number, spanCols: number, peakTiles: number, goldenPeak = false): void {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const col = centerCol + (t - 0.5) * spanCols;
      const arc = Math.sin(t * Math.PI) * peakTiles;
      const isPeak = goldenPeak && i === Math.floor(count / 2);
      this.bones.push({
        id: this.nextBoneId++,
        x: col * TILE,
        y: (baseRow - arc) * TILE,
        collected: false,
        isGolden: isPeak,
        bobPhase: i * 0.5,
      });
    }
  }

  public bigBone(col: number, row: number): void {
    this.bones.push({
      id: this.nextBoneId++,
      x: (col + 0.5) * TILE,
      y: (row + 0.5) * TILE,
      collected: false,
      isGolden: true,
      bobPhase: col * 0.3,
    });
  }

  public enemy(kind: EnemyKind, col: number, surfaceRow = GROUND_ROW, patrolSpan?: [number, number]): void {
    const w = kind === 'mouse' ? 34 : kind === 'turtle' ? 36 : 34;
    const h = kind === 'mouse' ? 28 : kind === 'turtle' ? 34 : 28;
    const y = kind === 'bee' ? surfaceRow * TILE : surfaceRow * TILE - h;
    const baseSpeed = kind === 'mouse' ? 68 : kind === 'turtle' ? 62 : 76;
    this.enemies.push({
      id: this.nextEnemyId++,
      kind,
      x: col * TILE + (TILE - w) * 0.5,
      y,
      vx: -baseSpeed,
      vy: 0,
      w,
      h,
      facing: -1,
      state: 'walk',
      timer: 0,
      animTime: col * 0.7,
      baseY: y,
      patrolMinX: patrolSpan ? patrolSpan[0] * TILE : undefined,
      patrolMaxX: patrolSpan ? patrolSpan[1] * TILE : undefined,
      onGround: kind !== 'bee',
      shellKickCooldown: 0,
    });
  }

  public decor(col: number, kind: LevelData['decorPosts'][number]['kind'], surfaceRow = GROUND_ROW): void {
    this.decorPosts.push({
      x: col * TILE + TILE * 0.5,
      y: surfaceRow * TILE,
      kind,
    });
  }
}

export function buildLevel(stageNumber: number): LevelData {
  const cycleIdx = (stageNumber - 1) % 3;
  const loopNum = Math.floor((stageNumber - 1) / 3);
  const speedMultiplier = 1 + Math.min(loopNum * 0.14, 0.45);

  if (cycleIdx === 0) return buildParkStage(stageNumber, speedMultiplier);
  if (cycleIdx === 1) return buildSunsetStage(stageNumber, speedMultiplier);
  return buildNightStage(stageNumber, speedMultiplier);
}

/**
 * Stage 1: Parque Soleado — Pure joyous Mario Bros 1-1 warmth!
 * Immediate cat chase sightline, iconic first ? block + Super Bone within 3 seconds,
 * crisp bones tracing jump arcs, green pipes, bouncy picnic awning upper road,
 * wind-up mice, one playful shell turtle to bowl down enemies, grand doghouse fountain plaza!
 */
function buildParkStage(stageNumber: number, speedMultiplier: number): LevelData {
  const cols = 122;
  const b = new LevelBuilder(cols);
  const { BRICK: B, Q_BONE: Q, Q_SUPER: S, Q_STAR: T, Q_MULTI: M } = {
    BRICK: TileType.BRICK,
    Q_BONE: TileType.Q_BONE,
    Q_SUPER: TileType.Q_SUPER,
    Q_STAR: TileType.Q_STAR,
    Q_MULTI: TileType.Q_MULTI,
  };

  // Decor cozy start
  b.decor(1.5, 'hydrant');
  b.decor(5, 'flowers');
  b.decor(15, 'bush');
  b.decor(29, 'bench');
  b.decor(43, 'flowers');
  b.decor(58, 'hydrant');
  b.decor(72, 'bush');
  b.decor(88, 'bench');
  b.decor(100, 'flowers');

  // Opening iconic screen (visible in first 3 seconds!)
  b.boneArc(9, 10.6, 3, 2.6, 1.0);
  b.row(11, 9, [B, Q, B, S, B]); // Instant ? bone AND Super Bone right away!
  b.boneLine(11, 7.6, 5);
  b.enemy('mouse', 14);

  // First sunny green pipes
  b.pipe(19, 2);
  b.boneArc(20, 9.2, 3, 2.4, 0.9);
  b.enemy('mouse', 23);

  b.pipe(26, 3);
  b.boneArc(27, 8.2, 3, 2.2, 0.8);

  // First exciting bouncy awning -> sunny upper biscuit route!
  b.awning(31, 10, 2);
  b.bridge(34, 6, 8);
  b.boneLine(34, 4.7, 8, true);
  b.row(35, 9, [B, M, B]); // multi-bone tapper below
  b.enemy('mouse', 36);
  b.enemy('turtle', 41); // Kickable shell right into mice ahead!

  // First very gentle park pond gap (2 tiles wide!) with joyful bone arc
  b.pit(45, 2);
  b.boneArc(46, 10.2, 5, 4.2, 1.5, true);

  // Brick promenade + bonus high block
  b.row(50, 9, [B, Q, B, Q, B]);
  b.row(51, 6, [Q, B, Q]);
  b.bigBone(52, 4.5);
  b.enemy('mouse', 52);
  b.enemy('mouse', 55);

  // Rolling elevated park meadow + second gap
  b.pipe(60, 2, true);
  b.boneArc(61, 8.8, 3, 2.2, 0.9);
  b.pit(64, 2);
  b.boneArc(65, 10.2, 3, 2.6, 1.2);

  // Fast action strip with Star Tennis Ball surprise!
  b.row(69, 9, [B, B, T, B]);
  b.enemy('mouse', 72);
  b.enemy('mouse', 75);
  b.enemy('turtle', 78);
  b.enemy('mouse', 81);
  b.boneLine(73, 10.6, 5);
  b.awning(82, 10, 2);
  b.bridge(85, 6, 7);
  b.boneLine(85, 4.7, 7, true);
  b.row(86, 9, [Q, B, S, B, Q]); // backup Super Bone before finale!

  // Cozy twin pipe hurdle & short gap
  b.pipe(93, 2);
  b.pit(96, 2);
  b.boneArc(97, 9.6, 5, 4.0, 1.5, true);
  b.pipe(99, 3, true);

  // Classic celebratory Mario brick staircase to the Park Goal Plaza!
  b.stairsUp(104, 4);
  b.boneArc(109.5, 8.0, 4, 3.2, 1.0, true);
  b.bigBone(107, 6.2);

  // Flat sunny catch-the-cat pavilion plaza (cols 109..121)
  b.decor(118, 'flowers');

  return {
    stageNumber,
    theme: THEMES.park,
    cols,
    tiles: b.tiles,
    multiBlockHits: b.multiBlockHits,
    bones: b.bones,
    enemies: b.enemies,
    playerStart: { x: 3 * TILE, y: GROUND_ROW * TILE - 34 },
    catStart: { x: 8.6 * TILE, y: GROUND_ROW * TILE - 32 },
    catPerches: [26.5 * TILE, 50 * TILE, 76 * TILE, 94 * TILE],
    goalX: 113.5 * TILE,
    goalSurfaceY: GROUND_ROW * TILE,
    timeLimit: 180,
    decorPosts: b.decorPosts,
    speedMultiplier,
  };
}

/**
 * Stage 2: Tejados al Sol — Golden-hour terracotta rooftops & bouncy café awnings!
 * Faster chase energy, generous bouncy awnings linking sun-soaked rooftop bridges,
 * darting garden bees to stomp-chain high across the skyline, rolling shell fun!
 */
function buildSunsetStage(stageNumber: number, speedMultiplier: number): LevelData {
  const cols = 132;
  const b = new LevelBuilder(cols);
  const { BRICK: B, Q_BONE: Q, Q_SUPER: S, Q_STAR: T, Q_MULTI: M } = {
    BRICK: TileType.BRICK,
    Q_BONE: TileType.Q_BONE,
    Q_SUPER: TileType.Q_SUPER,
    Q_STAR: TileType.Q_STAR,
    Q_MULTI: TileType.Q_MULTI,
  };

  b.decor(2, 'lamp');
  b.decor(14, 'bench');
  b.decor(32, 'lamp');
  b.decor(55, 'lamp');
  b.decor(78, 'bench');
  b.decor(104, 'lamp');

  // Sunny bouncy opening!
  b.row(9, 9, [Q, B, S, B]);
  b.awning(14, 10, 2);
  b.bridge(17, 7, 6);
  b.boneLine(17, 5.7, 6, true);
  b.enemy('mouse', 18);
  b.enemy('turtle', 22);

  // Elevated terrace + teal pipe
  b.pipe(25, 2, true);
  b.pit(28, 2);
  b.boneArc(29, 9.8, 4, 3.2, 1.3);

  // Dual rooftop café awnings with hovering bees for super fun bounce-chains!
  b.row(33, 9, [B, M, B]);
  b.enemy('bee', 37, 8.2, [35, 42]);
  b.pit(38, 3);
  b.bridge(38, 9, 3); // cozy safety roof bridge right over the wider gap!
  b.boneArc(39.5, 7.6, 5, 4.2, 1.4, true);

  // Rolling flat-crested stone pyramid + shell alley
  b.stairsUp(44, 3);
  b.set(47, GROUND_ROW - 1, TileType.STONE);
  b.set(47, GROUND_ROW - 2, TileType.STONE);
  b.set(47, GROUND_ROW - 3, TileType.STONE);
  b.stairsDown(48, 3);
  b.boneArc(47.5, 7.6, 5, 3.8, 1.1, true);
  b.enemy('turtle', 53);
  b.enemy('mouse', 56);
  b.enemy('mouse', 59);
  b.row(54, 9, [Q, B, Q, B, Q]);

  // Double balcony skyline run (high shortcut!)
  b.awning(62, 10, 2);
  b.bridge(65, 6, 5);
  b.boneLine(65, 4.7, 5);
  b.pit(67, 2);
  b.bridge(72, 6, 6);
  b.boneLine(72, 4.7, 6, true);
  b.enemy('bee', 71, 7.8, [68, 76]);
  b.pipe(71, 3, true);
  b.row(75, 9, [B, T, B]); // Golden Star Ball right on the lower path!

  // Exciting sunset sprint stretch
  b.pit(80, 2);
  b.boneArc(81, 10, 3, 2.8, 1.2);
  b.enemy('mouse', 84);
  b.enemy('turtle', 87);
  b.enemy('mouse', 90);
  b.enemy('bee', 93, 8.4, [89, 97]);
  b.row(86, 9, [B, Q, S, Q, B]);
  b.boneLine(86, 7.6, 5);

  // Rhythmic golden-hour pipe-and-awning combo
  b.pipe(96, 2);
  b.awning(99, 10, 2);
  b.pit(102, 3);
  b.boneArc(103.5, 7.5, 5, 4.6, 1.6, true);
  b.bridge(106, 8, 4);
  b.boneLine(106, 6.7, 4);
  b.enemy('turtle', 108);

  // Grand terraced stair to the sunset cupola goal
  b.stairsUp(113, 5);
  b.bigBone(117, 5.2);
  b.boneArc(119, 7.2, 4, 3.0, 1.0, true);

  return {
    stageNumber,
    theme: THEMES.sunset,
    cols,
    tiles: b.tiles,
    multiBlockHits: b.multiBlockHits,
    bones: b.bones,
    enemies: b.enemies,
    playerStart: { x: 3 * TILE, y: GROUND_ROW * TILE - 34 },
    catStart: { x: 8.8 * TILE, y: GROUND_ROW * TILE - 32 },
    catPerches: [25.5 * TILE, 52 * TILE, 83 * TILE, 106 * TILE],
    goalX: 123.5 * TILE,
    goalSurfaceY: GROUND_ROW * TILE,
    timeLimit: 185,
    decorPosts: b.decorPosts,
    speedMultiplier: speedMultiplier * 1.06,
  };
}

/**
 * Stage 3: Feria Nocturna — Luminous firefly starlit park chase!
 * Dynamic split high/low platforming, snap-bud coral pipes, rhythmic awning chains,
 * thrilling final race to the glowing park pavilion!
 */
function buildNightStage(stageNumber: number, speedMultiplier: number): LevelData {
  const cols = 140;
  const b = new LevelBuilder(cols);
  const { BRICK: B, Q_BONE: Q, Q_SUPER: S, Q_STAR: T, Q_MULTI: M } = {
    BRICK: TileType.BRICK,
    Q_BONE: TileType.Q_BONE,
    Q_SUPER: TileType.Q_SUPER,
    Q_STAR: TileType.Q_STAR,
    Q_MULTI: TileType.Q_MULTI,
  };

  for (let c = 4; c < 134; c += 16) {
    b.decor(c, 'lamp');
  }

  // Luminous opening with instant power-up + aerial bridge
  b.row(8, 9, [Q, S, Q]);
  b.boneLine(12, 10.6, 3);
  b.enemy('mouse', 14);
  b.pipe(18, 2, true);
  b.awning(21, 10, 2);
  b.bridge(24, 6, 7);
  b.boneLine(24, 4.7, 7, true);
  b.enemy('turtle', 26);

  // Rhythmic twilight pit-bridge playground
  b.pit(30, 3);
  b.boneArc(31.5, 9.6, 5, 4.2, 1.5);
  b.pipe(34, 3, true);
  b.row(38, 9, [B, M, B, Q, B]);
  b.enemy('mouse', 40);
  b.enemy('bee', 44, 7.6, [40, 49]);

  // Classic double stairs across moonlit pond
  b.stairsUp(47, 3);
  b.pit(50, 3);
  b.boneArc(51.5, 7.8, 5, 4.2, 1.4, true);
  b.stairsDown(53, 3);

  // Action boardwalk with Star Ball boost!
  b.row(59, 9, [B, T, B]);
  b.enemy('turtle', 63);
  b.enemy('mouse', 66);
  b.enemy('mouse', 69);
  b.enemy('turtle', 72);
  b.boneLine(64, 10.5, 7, true);

  // Bouncy carnival tent chain!
  b.awning(76, 10, 2);
  b.pit(79, 3);
  b.awning(82, 9, 2);
  b.boneArc(80.5, 6.2, 4, 3.6, 1.2, true);
  b.pit(85, 2);
  b.bridge(88, 7, 7);
  b.boneLine(88, 5.6, 7, true);
  b.row(89, 9, [B, S, B]); // second Super Bone below
  b.enemy('bee', 92, 8.2, [88, 97]);

  // Coral pipe gauntlet + floating prize arches (generous safe landing pad before tall pipe!)
  b.pipe(96, 2, true);
  b.pit(99, 2);
  b.pipe(102, 3, true);
  b.boneArc(100.5, 8.0, 5, 4.2, 1.4, true);
  b.enemy('turtle', 107);
  b.enemy('mouse', 110);
  b.enemy('bee', 114, 7.8, [109, 118]);
  b.row(108, 9, [Q, B, M, B, Q]);
  b.pit(116, 2);
  b.boneArc(117, 9.6, 3, 2.8, 1.3);

  // Grand illuminated staircase & night carnival victory arch!
  b.stairsUp(121, 5);
  b.bigBone(125, 5.2);
  b.boneArc(127.5, 7.0, 5, 4.0, 1.2, true);

  return {
    stageNumber,
    theme: THEMES.night,
    cols,
    tiles: b.tiles,
    multiBlockHits: b.multiBlockHits,
    bones: b.bones,
    enemies: b.enemies,
    playerStart: { x: 3 * TILE, y: GROUND_ROW * TILE - 34 },
    catStart: { x: 9.0 * TILE, y: GROUND_ROW * TILE - 32 },
    catPerches: [25 * TILE, 56 * TILE, 89 * TILE, 113 * TILE],
    goalX: 131.5 * TILE,
    goalSurfaceY: GROUND_ROW * TILE,
    timeLimit: 195,
    decorPosts: b.decorPosts,
    speedMultiplier: speedMultiplier * 1.12,
  };
}
