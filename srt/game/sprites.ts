import {
  GROUND_ROW,
  TILE,
  TileType,
  WORLD_HEIGHT,
  type AmbientMote,
  type BoneCollectible,
  type Cat,
  type Enemy,
  type FloatingPopup,
  type LevelData,
  type Particle,
  type Player,
  type PowerUpItem,
  type ThemePalette,
} from './types';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rad);
}

// ============================================================
// SKY & PARALLAX WORLD SCENERY
// ============================================================
export function drawBackground(
  ctx: CanvasRenderingContext2D,
  theme: ThemePalette,
  camX: number,
  viewW: number,
  viewH: number,
  time: number
): void {
  // 1. Multi-stop atmospheric sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, viewH);
  skyGrad.addColorStop(0, theme.skyTop);
  skyGrad.addColorStop(0.56, theme.skyMid);
  skyGrad.addColorStop(1, theme.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, viewW, viewH);

  // 2. Twinkling stars for night sky
  if (theme.isNight) {
    for (let i = 0; i < 48; i++) {
      const sx = ((i * 197.3 + 41) % (viewW + 120)) - ((camX * 0.04) % (viewW + 120));
      const wx = ((sx % viewW) + viewW) % viewW;
      const sy = ((i * 89.7 + 19) % (viewH * 0.54));
      const twinkle = 0.45 + 0.55 * Math.sin(time * (1.8 + (i % 5) * 0.5) + i * 2.1);
      const r = i % 7 === 0 ? 2.6 : i % 3 === 0 ? 1.8 : 1.2;
      ctx.globalAlpha = twinkle * 0.92;
      ctx.fillStyle = i % 5 === 0 ? '#ffeaa6' : '#ffffff';
      if (i % 7 === 0) {
        // 4-point cute twinkle sparkle
        ctx.beginPath();
        ctx.moveTo(wx, sy - r * 2.1);
        ctx.lineTo(wx + r * 0.65, sy - r * 0.65);
        ctx.lineTo(wx + r * 2.1, sy);
        ctx.lineTo(wx + r * 0.65, sy + r * 0.65);
        ctx.lineTo(wx, sy + r * 2.1);
        ctx.lineTo(wx - r * 0.65, sy + r * 0.65);
        ctx.lineTo(wx - r * 2.1, sy);
        ctx.lineTo(wx - r * 0.65, sy - r * 0.65);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(wx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  // 3. Sun or glowing crescent moon
  const sunX = viewW * (theme.id === 'sunset' ? 0.72 : 0.8);
  const sunY = viewH * (theme.id === 'sunset' ? 0.34 : 0.19);
  const glowR = theme.id === 'sunset' ? 145 : 108;
  const glow = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, glowR);
  glow.addColorStop(0, theme.sunGlow);
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, glowR, 0, Math.PI * 2);
  ctx.fill();

  if (theme.isNight) {
    // Cozy warm crescent moon
    ctx.save();
    ctx.fillStyle = theme.sunColor;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = theme.skyTop;
    ctx.beginPath();
    ctx.arc(sunX + 13, sunY - 7, 29, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = theme.sunColor;
    ctx.beginPath();
    ctx.arc(sunX, sunY, theme.id === 'sunset' ? 46 : 36, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Fluffy storybook drifting clouds
  const cloudSpan = 340;
  const cloudDrift = camX * 0.12 + time * 11;
  const startCloud = Math.floor(cloudDrift / cloudSpan) - 1;
  const endCloud = startCloud + Math.ceil(viewW / cloudSpan) + 3;
  ctx.save();
  if (theme.isNight) ctx.globalAlpha = 0.45;
  for (let i = startCloud; i <= endCloud; i++) {
    const cx = i * cloudSpan - cloudDrift;
    const hSeed = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
    const cy = 72 + hSeed * 125;
    const sc = 0.78 + ((i * 37) & 3) * 0.14;
    drawCloud(ctx, cx, cy, sc, theme.cloudFill, theme.cloudShade);
  }
  ctx.restore();

  // 5. Night rotating distant Ferris Wheel silhouette (Feria Nocturna charm!)
  if (theme.id === 'night') {
    const fwSpan = 1050;
    const fxOff = camX * 0.2;
    const first = Math.floor(fxOff / fwSpan);
    for (let i = first; i <= first + 2; i++) {
      const fx = i * fwSpan + 360 - fxOff;
      if (fx < -160 || fx > viewW + 160) continue;
      drawFerrisWheel(ctx, fx, viewH - 220, 92, time);
    }
  }

  // 6. Far rolling hills (0.22x parallax)
  drawHillBand(ctx, camX * 0.22, viewW, viewH, viewH - 170, 56, 420, theme.farHill, theme.farHillTop, 1.1);

  // 7. World mid-distance architectural landmarks (0.34x parallax)
  if (theme.id === 'sunset') {
    drawSunsetRooftops(ctx, camX * 0.32, viewW, viewH - 135);
  } else if (theme.id === 'park') {
    drawParkCottages(ctx, camX * 0.3, viewW, viewH - 152, theme);
  }

  // 8. Near juicy Mario-style rolling hills (0.42x parallax)
  drawHillBand(ctx, camX * 0.42, viewW, viewH, viewH - 108, 46, 300, theme.nearHill, theme.nearHillTop, 2.7);

  // 9. Cute Mario-style scenic foreground rhythm: picket fence + butterflies in Park, fairy lights in Night
  if (theme.id === 'park') {
    drawPicketFence(ctx, camX * 0.55, viewW, viewH - 96);
    drawParkButterflies(ctx, camX * 0.6, viewW, viewH, time);
  } else if (theme.id === 'night') {
    drawFairyLights(ctx, camX * 0.5, viewW, viewH - 150, time);
  }
}

function drawParkButterflies(
  ctx: CanvasRenderingContext2D,
  scrollX: number,
  viewW: number,
  viewH: number,
  time: number
): void {
  const palette = ['#fff5a0', '#ffb8d2', '#c2f0ff'];
  for (let i = 0; i < 4; i++) {
    const base = (i * 290 + time * (18 + i * 3) - scrollX * 0.4);
    const bx = ((base % (viewW + 80)) + (viewW + 80)) % (viewW + 80) - 40;
    const by = viewH - 165 - i * 26 + Math.sin(time * 2.6 + i * 2.1) * 18;
    const flap = Math.max(0.2, Math.abs(Math.sin(time * 12 + i * 1.7)));
    ctx.save();
    ctx.translate(bx, by);
    ctx.fillStyle = palette[i % palette.length];
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.ellipse(-3.5 * flap, -1, 4.5 * flap, 3, -0.3, 0, Math.PI * 2);
    ctx.ellipse(3.5 * flap, -1, 4.5 * flap, 3, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawCloud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  fill: string,
  shade: string
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Soft bottom belly tint
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.roundRect(-52, -4, 104, 28, 14);
  ctx.fill();

  // Soft sunlit puffy lobes
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(-28, 2, 20, 0, Math.PI * 2);
  ctx.arc(-4, -10, 27, 0, Math.PI * 2);
  ctx.arc(24, -2, 22, 0, Math.PI * 2);
  ctx.arc(40, 6, 14, 0, Math.PI * 2);
  ctx.arc(-42, 8, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHillBand(
  ctx: CanvasRenderingContext2D,
  scrollX: number,
  viewW: number,
  viewH: number,
  baseY: number,
  amp: number,
  period: number,
  fill: string,
  topHighlight: string,
  phase: number
): void {
  const step = 28;
  ctx.beginPath();
  ctx.moveTo(-step, viewH);
  for (let x = -step; x <= viewW + step; x += step) {
    const wx = x + scrollX;
    const h =
      Math.sin((wx / period) * Math.PI * 2 + phase) * amp * 0.65 +
      Math.cos((wx / (period * 0.58)) * Math.PI * 2 + phase * 1.4) * amp * 0.35;
    ctx.lineTo(x, baseY - h);
  }
  ctx.lineTo(viewW + step, viewH);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();

  // Gentle glossy sunlit crown highlight stroke
  ctx.beginPath();
  for (let x = -step; x <= viewW + step; x += step) {
    const wx = x + scrollX;
    const h =
      Math.sin((wx / period) * Math.PI * 2 + phase) * amp * 0.65 +
      Math.cos((wx / (period * 0.58)) * Math.PI * 2 + phase * 1.4) * amp * 0.35;
    if (x === -step) ctx.moveTo(x, baseY - h + 3);
    else ctx.lineTo(x, baseY - h + 3);
  }
  ctx.strokeStyle = topHighlight;
  ctx.lineWidth = 7;
  ctx.stroke();
}

function drawParkCottages(
  ctx: CanvasRenderingContext2D,
  scrollX: number,
  viewW: number,
  baseY: number,
  theme: ThemePalette
): void {
  const span = 520;
  const start = Math.floor(scrollX / span) - 1;
  const end = start + Math.ceil(viewW / span) + 2;
  for (let i = start; i <= end; i++) {
    const x = i * span - scrollX + 90;
    // Fluffy background lollipop trees
    ctx.fillStyle = '#5c9f69';
    ctx.beginPath();
    ctx.arc(x - 42, baseY - 22, 22, 0, Math.PI * 2);
    ctx.arc(x + 76, baseY - 18, 20, 0, Math.PI * 2);
    ctx.fill();
    // Cute sunny storybook cottage
    ctx.fillStyle = '#fbf3e4';
    ctx.fillRect(x, baseY - 40, 52, 46);
    // Warm red roof
    ctx.fillStyle = theme.sceneryAccent;
    ctx.beginPath();
    ctx.moveTo(x - 8, baseY - 38);
    ctx.lineTo(x + 26, baseY - 68);
    ctx.lineTo(x + 60, baseY - 38);
    ctx.closePath();
    ctx.fill();
    // Tiny warm window
    ctx.fillStyle = '#8ad1f5';
    ctx.fillRect(x + 11, baseY - 28, 11, 11);
    ctx.fillRect(x + 30, baseY - 28, 11, 11);
  }
}

function drawSunsetRooftops(
  ctx: CanvasRenderingContext2D,
  scrollX: number,
  viewW: number,
  baseY: number
): void {
  const span = 320;
  const start = Math.floor(scrollX / span) - 1;
  const end = start + Math.ceil(viewW / span) + 2;
  for (let i = start; i <= end; i++) {
    const x = i * span - scrollX;
    const shapes = [
      { dx: 0, w: 68, h: 62, roof: 24, bell: false },
      { dx: 72, w: 54, h: 86, roof: 20, bell: i % 2 === 0 },
      { dx: 130, w: 82, h: 52, roof: 26, bell: false },
      { dx: 218, w: 62, h: 68, roof: 22, bell: false },
    ];
    for (const b of shapes) {
      const bx = x + b.dx;
      const by = baseY - b.h;
      ctx.fillStyle = 'rgba(130, 58, 78, 0.58)';
      ctx.fillRect(bx, by, b.w, b.h + 45);
      // Gable roof
      ctx.beginPath();
      ctx.moveTo(bx - 5, by + 1);
      ctx.lineTo(bx + b.w * 0.5, by - b.roof);
      ctx.lineTo(bx + b.w + 5, by + 1);
      ctx.closePath();
      ctx.fillStyle = 'rgba(105, 42, 62, 0.65)';
      ctx.fill();
      // Warm golden dusk windows
      ctx.fillStyle = 'rgba(255, 224, 138, 0.68)';
      for (let wx = bx + 12; wx < bx + b.w - 14; wx += 20) {
        ctx.fillRect(wx, by + 14, 9, 13);
      }
      if (b.bell) {
        ctx.fillStyle = '#ffe59c';
        ctx.beginPath();
        ctx.arc(bx + b.w * 0.5, by - 4, 8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawFerrisWheel(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  time: number
): void {
  ctx.save();
  ctx.globalAlpha = 0.68;
  // A-frame support legs
  ctx.strokeStyle = '#3d6b99';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.5, cy + r + 40);
  ctx.lineTo(cx, cy);
  ctx.lineTo(cx + r * 0.5, cy + r + 40);
  ctx.stroke();

  // Outer rim
  ctx.strokeStyle = '#6da6d8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  // Spokes + warmly glowing colorful gondolas
  const colors = ['#ffd86b', '#ff8d85', '#7ef2c8', '#ffeaa8'];
  const count = 10;
  for (let i = 0; i < count; i++) {
    const a = time * 0.22 + (i / count) * Math.PI * 2;
    const gx = cx + Math.cos(a) * r;
    const gy = cy + Math.sin(a) * r;
    ctx.strokeStyle = 'rgba(130, 180, 228, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(gx, gy);
    ctx.stroke();
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.arc(gx, gy + 5, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPicketFence(
  ctx: CanvasRenderingContext2D,
  scrollX: number,
  viewW: number,
  y: number
): void {
  ctx.save();
  ctx.globalAlpha = 0.52;
  ctx.fillStyle = '#f5fbef';
  ctx.fillRect(0, y + 6, viewW, 5);
  ctx.fillRect(0, y + 18, viewW, 4);
  const gap = 22;
  const off = ((scrollX % gap) + gap) % gap;
  for (let x = -off; x < viewW + gap; x += gap) {
    ctx.beginPath();
    ctx.moveTo(x, y + 26);
    ctx.lineTo(x, y);
    ctx.lineTo(x + 5, y - 6);
    ctx.lineTo(x + 10, y);
    ctx.lineTo(x + 10, y + 26);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawFairyLights(
  ctx: CanvasRenderingContext2D,
  scrollX: number,
  viewW: number,
  y: number,
  time: number
): void {
  const span = 180;
  const start = Math.floor(scrollX / span) - 1;
  const end = start + Math.ceil(viewW / span) + 2;
  ctx.save();
  ctx.strokeStyle = 'rgba(30, 38, 72, 0.55)';
  ctx.lineWidth = 2;
  const bulbs = ['#ffe07d', '#ff9f80', '#9ef5d8', '#fff2b2'];
  for (let i = start; i <= end; i++) {
    const x1 = i * span - scrollX;
    const x2 = x1 + span;
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.quadraticCurveTo(x1 + span * 0.5, y + 30, x2, y);
    ctx.stroke();
    for (let k = 1; k <= 5; k++) {
      const t = k / 6;
      const bx = x1 + t * span;
      const by = y + 4 * t * (1 - t) * 15 + 15 * (1 - Math.pow(2 * t - 1, 2)) * 0.4;
      const pulse = 0.72 + 0.28 * Math.sin(time * 3 + i * 2 + k);
      ctx.globalAlpha = pulse;
      ctx.fillStyle = bulbs[(i + k + 100) % bulbs.length];
      ctx.beginPath();
      ctx.arc(bx, by, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// ============================================================
// AMBIENT FLOATING MOTES (pollen / golden petals / fireflies)
// ============================================================
export function drawAmbientMotes(
  ctx: CanvasRenderingContext2D,
  motes: AmbientMote[],
  theme: ThemePalette,
  time: number
): void {
  ctx.save();
  for (const m of motes) {
    const pulse = 0.55 + 0.45 * Math.sin(time * 2.8 + m.phase);
    ctx.globalAlpha = m.alpha * pulse;
    if (theme.ambientKind === 'fireflies') {
      const g = ctx.createRadialGradient(m.x, m.y, 0.5, m.x, m.y, m.r * 4.5);
      g.addColorStop(0, '#fff7b0');
      g.addColorStop(0.5, 'rgba(255, 224, 110, 0.35)');
      g.addColorStop(1, 'rgba(255, 224, 110, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r * 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (theme.ambientKind === 'petals') {
      ctx.fillStyle = m.color;
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(time * 1.4 + m.phase);
      ctx.beginPath();
      ctx.ellipse(0, 0, m.r * 1.7, m.r * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// ============================================================
// TILES & PLAYABLE LEVEL ARCHITECTURE
// ============================================================
export function drawWorldTiles(
  ctx: CanvasRenderingContext2D,
  level: LevelData,
  camX: number,
  viewW: number,
  time: number,
  bounces: Map<string, number>
): void {
  const { cols, tiles, theme } = level;
  const startCol = Math.max(0, Math.floor(camX / TILE) - 1);
  const endCol = Math.min(cols - 1, Math.ceil((camX + viewW) / TILE) + 1);
  const rows = Math.floor(tiles.length / cols);

  const getTile = (c: number, r: number): TileType => {
    if (c < 0 || c >= cols || r < 0 || r >= rows) return TileType.EMPTY;
    return tiles[r * cols + c] as TileType;
  };

  for (let r = 0; r < rows; r++) {
    for (let c = startCol; c <= endCol; c++) {
      const t = getTile(c, r);
      if (t === TileType.EMPTY) continue;

      const x = c * TILE;
      let y = r * TILE;
      const bounceOffset = bounces.get(`${c},${r}`);
      if (bounceOffset) {
        y += bounceOffset;
      }

      switch (t) {
        case TileType.GROUND: {
          const isTop = getTile(c, r - 1) !== TileType.GROUND;
          const leftEmpty = getTile(c - 1, r) !== TileType.GROUND;
          const rightEmpty = getTile(c + 1, r) !== TileType.GROUND;
          drawGroundTile(ctx, x, y, c, r, isTop, leftEmpty, rightEmpty, theme, time);
          break;
        }
        case TileType.BRICK:
          drawBrickTile(ctx, x, y, theme);
          break;
        case TileType.Q_BONE:
        case TileType.Q_SUPER:
        case TileType.Q_STAR:
        case TileType.Q_MULTI:
          drawQuestionTile(ctx, x, y, time, c, theme, t === TileType.Q_STAR);
          break;
        case TileType.USED:
          drawUsedTile(ctx, x, y, theme);
          break;
        case TileType.STONE:
          drawStoneTile(ctx, x, y, theme);
          break;
        case TileType.PIPE_TL:
          drawPipeTop(ctx, x, y, theme);
          break;
        case TileType.PIPE_TR:
          // Drawn paired with PIPE_TL for crisp full gradient highlight!
          break;
        case TileType.PIPE_BL:
          drawPipeBody(ctx, x, y, theme);
          break;
        case TileType.PIPE_BR:
          // Paired with PIPE_BL
          break;
        case TileType.ONEWAY:
          drawBridgeTile(ctx, x, y, getTile(c - 1, r) === TileType.ONEWAY, getTile(c + 1, r) === TileType.ONEWAY, theme);
          break;
        case TileType.BOUNCE:
          drawAwningTile(ctx, x, y, c, getTile(c - 1, r) === TileType.BOUNCE, getTile(c + 1, r) === TileType.BOUNCE, theme, bounceOffset ?? 0);
          break;
      }
    }
  }
}

function drawGroundTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  col: number,
  row: number,
  isTop: boolean,
  leftEdge: boolean,
  rightEdge: boolean,
  theme: ThemePalette,
  time: number
): void {
  // Base earth body
  ctx.fillStyle = theme.dirtMain;
  ctx.fillRect(x, y, TILE + 0.5, TILE + 0.5);

  // Subtle geometric cobblestone depth chunks
  ctx.fillStyle = theme.dirtDark;
  if ((col + row) % 2 === 0) {
    roundRect(ctx, x + 5, y + 20, 18, 12, 5);
    ctx.fill();
    roundRect(ctx, x + 28, y + 32, 15, 11, 5);
    ctx.fill();
  } else {
    roundRect(ctx, x + 22, y + 20, 20, 12, 5);
    ctx.fill();
    roundRect(ctx, x + 6, y + 33, 14, 10, 4);
    ctx.fill();
  }
  // Light warm pebble dots
  ctx.fillStyle = theme.dirtPebble;
  ctx.beginPath();
  ctx.arc(x + ((col * 17) % 28) + 10, y + 28, 3.2, 0, Math.PI * 2);
  ctx.arc(x + ((col * 29 + 13) % 30) + 9, y + 40, 2.4, 0, Math.PI * 2);
  ctx.fill();

  // Crisp pit cliff-edge borders so drops are 100% readable!
  if (leftEdge) {
    ctx.fillStyle = theme.dirtDark;
    ctx.fillRect(x, y, 5, TILE);
    ctx.fillStyle = theme.outline;
    ctx.fillRect(x, y, 2.5, TILE);
  }
  if (rightEdge) {
    ctx.fillStyle = theme.dirtDark;
    ctx.fillRect(x + TILE - 5, y, 5, TILE);
    ctx.fillStyle = theme.outline;
    ctx.fillRect(x + TILE - 2.5, y, 2.5, TILE);
  }

  // Overhanging lush Mario-world scalloped turf ribbon on surface tiles
  if (isTop) {
    // Contact lip shadow onto dirt
    ctx.fillStyle = 'rgba(28, 14, 6, 0.24)';
    ctx.fillRect(x, y + 15, TILE + 0.5, 5);

    // Darker bottom scalloped rim
    ctx.fillStyle = theme.grassRim;
    ctx.fillRect(x, y + 10, TILE + 0.5, 7);
    ctx.beginPath();
    ctx.arc(x + 12, y + 15, 7, 0, Math.PI);
    ctx.arc(x + 36, y + 15, 7, 0, Math.PI);
    ctx.fill();

    // Rich mid grass layer
    ctx.fillStyle = theme.grassMid;
    ctx.fillRect(x, y + 3, TILE + 0.5, 11);

    // Sunny bright grass highlight stripe
    ctx.fillStyle = theme.grassTop;
    ctx.fillRect(x, y + 1, TILE + 0.5, 6);

    // Crisp warm top ink line
    ctx.fillStyle = theme.outline;
    ctx.fillRect(x, y, TILE + 0.5, 2.2);

    // Tiny swaying blades & sunny wildflowers for storybook aliveness!
    if (col % 3 === 1 && !leftEdge && !rightEdge) {
      const sway = Math.sin(time * 2.6 + col) * 2.2;
      ctx.strokeStyle = theme.grassMid;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 18, y + 1);
      ctx.lineTo(x + 15 + sway, y - 6);
      ctx.moveTo(x + 22, y + 1);
      ctx.lineTo(x + 25 + sway, y - 5);
      ctx.stroke();
    }
    if (col % 7 === 3 && !leftEdge && !rightEdge) {
      // Little white daisy
      const fx = x + 24 + Math.sin(time * 2.1 + col) * 1.4;
      const fy = y - 4;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(fx - 3, fy, 2.3, 0, Math.PI * 2);
      ctx.arc(fx + 3, fy, 2.3, 0, Math.PI * 2);
      ctx.arc(fx, fy - 2.6, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd038';
      ctx.beginPath();
      ctx.arc(fx, fy, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawBrickTile(ctx: CanvasRenderingContext2D, x: number, y: number, theme: ThemePalette): void {
  roundRect(ctx, x + 1, y + 1, TILE - 2, TILE - 2, 6);
  ctx.fillStyle = theme.brickMain;
  ctx.fill();

  // Top warm bevel highlight
  ctx.fillStyle = theme.brickLight;
  roundRect(ctx, x + 3, y + 3, TILE - 6, 7, 3);
  ctx.fill();

  // Bottom shadow edge
  ctx.fillStyle = theme.brickDark;
  ctx.fillRect(x + 3, y + TILE - 8, TILE - 6, 5);

  // Staggered horizontal + vertical brick mortar courses
  ctx.fillStyle = theme.brickMortar;
  ctx.fillRect(x + 2, y + 16, TILE - 4, 2.5);
  ctx.fillRect(x + 2, y + 32, TILE - 4, 2.5);
  ctx.fillRect(x + 23, y + 2, 2.5, 15);
  ctx.fillRect(x + 12, y + 17, 2.5, 16);
  ctx.fillRect(x + 34, y + 17, 2.5, 16);
  ctx.fillRect(x + 23, y + 33, 2.5, 13);

  // Crisp frame outline
  roundRect(ctx, x + 1, y + 1, TILE - 2, TILE - 2, 6);
  ctx.strokeStyle = theme.outline;
  ctx.lineWidth = 2.6;
  ctx.stroke();
}

function drawQuestionTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  col: number,
  theme: ThemePalette,
  isStarHint: boolean
): void {
  const pulse = 0.5 + 0.5 * Math.sin(time * 5.2 + col * 0.7);
  const grad = ctx.createLinearGradient(x, y, x, y + TILE);
  grad.addColorStop(0, isStarHint ? '#fff080' : '#ffde59');
  grad.addColorStop(0.55, '#f7b222');
  grad.addColorStop(1, '#d98114');

  roundRect(ctx, x + 1, y + 1, TILE - 2, TILE - 2, 7);
  ctx.fillStyle = grad;
  ctx.fill();

  // Top glossy sheen
  ctx.fillStyle = `rgba(255, 255, 232, ${0.42 + pulse * 0.3})`;
  roundRect(ctx, x + 5, y + 4, TILE - 10, 8, 4);
  ctx.fill();

  // Corner brass rivets
  ctx.fillStyle = '#8b490c';
  const rPos = [
    [x + 8, y + 8],
    [x + TILE - 8, y + 8],
    [x + 8, y + TILE - 8],
    [x + TILE - 8, y + TILE - 8],
  ];
  for (const [rx, ry] of rPos) {
    ctx.beginPath();
    ctx.arc(rx, ry, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bold classic Mario ? glyph (slight gentle bounce!)
  const qBob = Math.sin(time * 4.5 + col) * 1.4;
  ctx.font = '700 28px Fredoka, Nunito, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#7f3c08';
  ctx.fillText('?', x + TILE * 0.5 + 1.5, y + TILE * 0.54 + 2 + qBob);
  ctx.fillStyle = '#fffdf0';
  ctx.fillText('?', x + TILE * 0.5, y + TILE * 0.54 + qBob);

  // Outline
  roundRect(ctx, x + 1, y + 1, TILE - 2, TILE - 2, 7);
  ctx.strokeStyle = theme.outline;
  ctx.lineWidth = 2.8;
  ctx.stroke();
}

function drawUsedTile(ctx: CanvasRenderingContext2D, x: number, y: number, theme: ThemePalette): void {
  roundRect(ctx, x + 1, y + 1, TILE - 2, TILE - 2, 6);
  ctx.fillStyle = '#b98f66';
  ctx.fill();
  ctx.fillStyle = '#d1ac84';
  ctx.fillRect(x + 4, y + 4, TILE - 8, 5);
  ctx.fillStyle = '#8d6745';
  ctx.fillRect(x + 4, y + TILE - 8, TILE - 8, 4);
  // 4 rivets
  ctx.fillStyle = '#6c4b30';
  for (const [rx, ry] of [
    [x + 9, y + 9],
    [x + TILE - 9, y + 9],
    [x + 9, y + TILE - 9],
    [x + TILE - 9, y + TILE - 9],
  ]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  roundRect(ctx, x + 1, y + 1, TILE - 2, TILE - 2, 6);
  ctx.strokeStyle = theme.outline;
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

function drawStoneTile(ctx: CanvasRenderingContext2D, x: number, y: number, theme: ThemePalette): void {
  roundRect(ctx, x + 1, y + 1, TILE - 2, TILE - 2, 5);
  ctx.fillStyle = theme.stoneMain;
  ctx.fill();
  // Clean crisp Mario pyramid-block bevel
  ctx.fillStyle = theme.stoneLight;
  ctx.beginPath();
  ctx.moveTo(x + 3, y + 3);
  ctx.lineTo(x + TILE - 3, y + 3);
  ctx.lineTo(x + TILE - 10, y + 10);
  ctx.lineTo(x + 10, y + 10);
  ctx.lineTo(x + 10, y + TILE - 10);
  ctx.lineTo(x + 3, y + TILE - 3);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = theme.stoneDark;
  ctx.beginPath();
  ctx.moveTo(x + TILE - 3, y + 3);
  ctx.lineTo(x + TILE - 3, y + TILE - 3);
  ctx.lineTo(x + 3, y + TILE - 3);
  ctx.lineTo(x + 10, y + TILE - 10);
  ctx.lineTo(x + TILE - 10, y + TILE - 10);
  ctx.lineTo(x + TILE - 10, y + 10);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = theme.stoneMain;
  ctx.fillRect(x + 10, y + 10, TILE - 20, TILE - 20);

  roundRect(ctx, x + 1, y + 1, TILE - 2, TILE - 2, 5);
  ctx.strokeStyle = theme.outline;
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

function drawPipeTop(ctx: CanvasRenderingContext2D, x: number, y: number, theme: ThemePalette): void {
  const pw = TILE * 2;
  const shaftPad = 6;

  // Lower shaft piece under lip
  drawPipeShaftRect(ctx, x + shaftPad, y + 26, pw - shaftPad * 2, TILE - 25, theme);

  // Subtle lip underside cast shadow
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(x + shaftPad, y + 28, pw - shaftPad * 2, 6);

  // Iconic wide glossy rounded rim lip
  const g = ctx.createLinearGradient(x, y, x + pw, y);
  g.addColorStop(0, theme.pipeDark);
  g.addColorStop(0.16, theme.pipeMain);
  g.addColorStop(0.3, theme.pipeLight);
  g.addColorStop(0.46, theme.pipeMain);
  g.addColorStop(0.82, theme.pipeDark);
  g.addColorStop(1, theme.pipeEdge);
  roundRect(ctx, x - 2, y + 1, pw + 4, 28, 7);
  ctx.fillStyle = g;
  ctx.fill();

  // Sharp specular highlight stripes
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(x + 18, y + 4, 10, 22);
  ctx.fillRect(x + 32, y + 4, 4, 22);

  // Top edge rim glow
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.fillRect(x + 4, y + 3, pw - 8, 4);

  roundRect(ctx, x - 2, y + 1, pw + 4, 28, 7);
  ctx.strokeStyle = theme.outline;
  ctx.lineWidth = 3;
  ctx.stroke();
}

function drawPipeBody(ctx: CanvasRenderingContext2D, x: number, y: number, theme: ThemePalette): void {
  const pw = TILE * 2;
  const pad = 6;
  drawPipeShaftRect(ctx, x + pad, y - 0.5, pw - pad * 2, TILE + 1, theme);
}

function drawPipeShaftRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  theme: ThemePalette
): void {
  const g = ctx.createLinearGradient(x, y, x + w, y);
  g.addColorStop(0, theme.pipeDark);
  g.addColorStop(0.18, theme.pipeMain);
  g.addColorStop(0.32, theme.pipeLight);
  g.addColorStop(0.5, theme.pipeMain);
  g.addColorStop(0.84, theme.pipeDark);
  g.addColorStop(1, theme.pipeEdge);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);

  ctx.fillStyle = 'rgba(255,255,255,0.34)';
  ctx.fillRect(x + 14, y, 8, h);
  ctx.fillRect(x + 26, y, 3, h);

  // Vertical crisp pipe outlines
  ctx.fillStyle = theme.outline;
  ctx.fillRect(x, y, 3, h);
  ctx.fillRect(x + w - 3, y, 3, h);
}

function drawBridgeTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  connLeft: boolean,
  connRight: boolean,
  theme: ThemePalette
): void {
  // Warm floating park boardwalk plank (clearly one-way pass-through!)
  const h = 16;
  const rx = connLeft ? x : x + 2;
  const rw = TILE - (connLeft ? 0 : 2) - (connRight ? 0 : 2);
  ctx.fillStyle = 'rgba(40, 20, 8, 0.2)';
  ctx.fillRect(rx, y + h, rw, 4);

  ctx.fillStyle = '#c88142';
  ctx.fillRect(rx, y + 2, rw, h - 2);
  ctx.fillStyle = '#f2b872';
  ctx.fillRect(rx, y + 2, rw, 5);
  ctx.fillStyle = '#8e5324';
  ctx.fillRect(rx, y + h - 4, rw, 4);

  // Vertical wood plank joints & bright little gold pins
  ctx.fillStyle = '#734018';
  ctx.fillRect(x + TILE * 0.5, y + 3, 2, h - 4);
  ctx.fillStyle = '#ffe58f';
  ctx.beginPath();
  ctx.arc(x + 12, y + 9, 2.1, 0, Math.PI * 2);
  ctx.arc(x + TILE - 12, y + 9, 2.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = theme.outline;
  ctx.lineWidth = 2.4;
  ctx.strokeRect(rx, y + 1.5, rw, h);
}

function drawAwningTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  col: number,
  connLeft: boolean,
  connRight: boolean,
  theme: ThemePalette,
  bounceY: number
): void {
  // Bouncy festive striped café awning with coiled shine & adorable upward chevron cue!
  const h = 22;
  const squash = bounceY > 0 ? Math.min(6, bounceY * 0.6) : 0;
  const topY = y + squash;
  const rx = connLeft ? x : x + 1;
  const rw = TILE - (connLeft ? 0 : 1) - (connRight ? 0 : 1);

  // Thin vertical brass posts under outer corners
  ctx.fillStyle = '#d9b56c';
  if (!connLeft) ctx.fillRect(x + 7, topY + h, 5, 16);
  if (!connRight) ctx.fillRect(x + TILE - 12, topY + h, 5, 16);

  // Vertical festive stripes (2 per tile)
  const stripeW = TILE / 2;
  for (let i = 0; i < 2; i++) {
    const sx = x + i * stripeW;
    const isColorA = (col * 2 + i) % 2 === 0;
    ctx.fillStyle = isColorA ? theme.awningA : theme.awningB;
    ctx.fillRect(sx, topY + 2, stripeW + 0.5, h - 4);
    // Scallop bottom edge
    ctx.beginPath();
    ctx.arc(sx + stripeW * 0.5, topY + h - 2, stripeW * 0.5, 0, Math.PI);
    ctx.fill();
    ctx.strokeStyle = theme.outline;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx + stripeW * 0.5, topY + h - 2, stripeW * 0.5, 0, Math.PI);
    ctx.stroke();
  }

  // Sunny bounce sheen band on top
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  ctx.fillRect(rx + 2, topY + 3, rw - 4, 5);

  // Subtle top rail outline
  ctx.strokeStyle = theme.outline;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(rx, topY + 2);
  ctx.lineTo(rx + rw, topY + 2);
  ctx.stroke();

  // Tiny crisp bounce up-arrow motif right on left half join
  if (!connLeft && connRight) {
    const cx = x + TILE;
    ctx.strokeStyle = '#ffd93d';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 7, topY - 4);
    ctx.lineTo(cx, topY - 10);
    ctx.lineTo(cx + 7, topY - 4);
    ctx.stroke();
  }
}

// ============================================================
// CHARMING GROUND DECORATIONS & FINAL GOAL PAVILION
// ============================================================
export function drawDecorPosts(
  ctx: CanvasRenderingContext2D,
  level: LevelData,
  camX: number,
  viewW: number,
  time: number
): void {
  const { theme } = level;
  for (const d of level.decorPosts) {
    if (d.x < camX - 80 || d.x > camX + viewW + 80) continue;
    ctx.save();
    ctx.translate(d.x, d.y);
    if (d.kind === 'hydrant') {
      // Classic bright cute cartoon park fire hydrant!
      ctx.fillStyle = '#e7483e';
      ctx.strokeStyle = theme.outline;
      ctx.lineWidth = 2.5;
      roundRect(ctx, -10, -30, 20, 30, 4);
      ctx.fill();
      ctx.stroke();
      // Dome cap
      ctx.beginPath();
      ctx.arc(0, -30, 11, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = '#ff6a5b';
      ctx.fill();
      ctx.stroke();
      // Top nut & side caps
      ctx.fillStyle = '#f5d259';
      ctx.fillRect(-14, -22, 5, 7);
      ctx.fillRect(9, -22, 5, 7);
      ctx.beginPath();
      ctx.arc(0, -42, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Rim highlight
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fillRect(-5, -26, 4, 21);
    } else if (d.kind === 'bush') {
      ctx.fillStyle = theme.grassMid;
      ctx.strokeStyle = theme.outline;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(-20, -11, 14, Math.PI * 0.85, Math.PI * 2.1);
      ctx.arc(0, -18, 20, Math.PI, Math.PI * 2);
      ctx.arc(20, -11, 14, Math.PI * 0.9, Math.PI * 2.15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Sunny blush berries / highlight
      ctx.fillStyle = theme.grassTop;
      ctx.beginPath();
      ctx.arc(-4, -24, 7, 0, Math.PI * 2);
      ctx.arc(14, -15, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffdf64';
      ctx.beginPath();
      ctx.arc(-14, -12, 3, 0, Math.PI * 2);
      ctx.arc(8, -14, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'flowers') {
      const cols = ['#ff7a96', '#ffde59', '#ffffff'];
      for (let i = -1; i <= 1; i++) {
        const sway = Math.sin(time * 2.5 + d.x + i) * 2.5;
        const fx = i * 15;
        const fh = 18 + (i === 0 ? 7 : 0);
        ctx.strokeStyle = theme.grassRim;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(fx, 0);
        ctx.quadraticCurveTo(fx + sway * 0.5, -fh * 0.5, fx + sway, -fh);
        ctx.stroke();
        ctx.fillStyle = cols[i + 1];
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2 + time * 0.4;
          ctx.beginPath();
          ctx.arc(fx + sway + Math.cos(a) * 4.2, -fh + Math.sin(a) * 4.2, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#ffaa22';
        ctx.beginPath();
        ctx.arc(fx + sway, -fh, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (d.kind === 'bench') {
      // Cozy storybook park bench
      ctx.fillStyle = '#4a3a35';
      ctx.fillRect(-28, -15, 5, 15);
      ctx.fillRect(23, -15, 5, 15);
      ctx.fillStyle = '#c47b40';
      ctx.strokeStyle = theme.outline;
      ctx.lineWidth = 2;
      roundRect(ctx, -33, -29, 66, 9, 3);
      ctx.fill();
      ctx.stroke();
      roundRect(ctx, -35, -17, 70, 7, 3);
      ctx.fill();
      ctx.stroke();
    } else if (d.kind === 'lamp') {
      // Elegant vintage glowing iron streetlamp
      ctx.fillStyle = '#31374d';
      ctx.fillRect(-4, -84, 8, 84);
      roundRect(ctx, -10, -10, 20, 10, 3);
      ctx.fill();
      // Glowing amber lantern sphere
      if (theme.isNight || theme.id === 'sunset') {
        const g = ctx.createRadialGradient(0, -94, 4, 0, -94, theme.isNight ? 58 : 34);
        g.addColorStop(0, 'rgba(255, 232, 140, 0.72)');
        g.addColorStop(1, 'rgba(255, 220, 110, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, -94, theme.isNight ? 58 : 34, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fff5be';
      ctx.strokeStyle = '#31374d';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, -94, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Tiny pointed lamp cap
      ctx.fillStyle = '#31374d';
      ctx.beginPath();
      ctx.moveTo(-13, -102);
      ctx.lineTo(0, -114);
      ctx.lineTo(13, -102);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawGoalPlaza(
  ctx: CanvasRenderingContext2D,
  level: LevelData,
  time: number,
  caught: boolean
): void {
  const gx = level.goalX;
  const gy = level.goalSurfaceY;
  const { theme } = level;

  ctx.save();
  ctx.translate(gx, gy);

  // Iconic Mario-inspired golden fish/paw flagpole!
  ctx.fillStyle = theme.stoneMain;
  ctx.strokeStyle = theme.outline;
  ctx.lineWidth = 3;
  roundRect(ctx, -22, -26, 44, 26, 5);
  ctx.fill();
  ctx.stroke();

  // Candy-bright vertical pole
  ctx.fillStyle = '#fff7e2';
  ctx.fillRect(-5, -220, 10, 195);
  ctx.strokeRect(-5, -220, 10, 195);

  // Gleaming fluttering red-and-gold paw pennant flag
  const flagY = caught ? -68 : -206;
  const wave = Math.sin(time * 5.2) * 5;
  ctx.fillStyle = '#f24b4b';
  ctx.beginPath();
  ctx.moveTo(5, flagY);
  ctx.quadraticCurveTo(36, flagY - 5 + wave, 64, flagY + 14 + wave * 0.6);
  ctx.lineTo(5, flagY + 34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Cute tiny white paw dot on flag
  ctx.fillStyle = '#fff6da';
  ctx.beginPath();
  ctx.arc(24, flagY + 17, 5.5, 0, Math.PI * 2);
  ctx.arc(17, flagY + 10, 2.3, 0, Math.PI * 2);
  ctx.arc(24, flagY + 8, 2.3, 0, Math.PI * 2);
  ctx.arc(31, flagY + 11, 2.3, 0, Math.PI * 2);
  ctx.fill();

  // Shining golden yarn-ball finial on top of flagpole
  const gGrad = ctx.createRadialGradient(-4, -230, 2, 0, -226, 16);
  gGrad.addColorStop(0, '#fff7b2');
  gGrad.addColorStop(0.6, '#ffca2c');
  gGrad.addColorStop(1, '#cf7d12');
  ctx.fillStyle = gGrad;
  ctx.beginPath();
  ctx.arc(0, -226, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Super cozy charming Goal Doghouse right behind flagpole!
  const hx = 102;
  // Wall
  ctx.fillStyle = '#fff3d6';
  roundRect(ctx, hx - 48, -76, 96, 76, 6);
  ctx.fill();
  ctx.stroke();
  // Warm wooden trim stripes
  ctx.fillStyle = '#edd8b0';
  ctx.fillRect(hx - 45, -52, 90, 4);
  ctx.fillRect(hx - 45, -28, 90, 4);

  // Cute arched doorway
  ctx.fillStyle = '#4e2d1d';
  ctx.beginPath();
  ctx.moveTo(hx - 20, 0);
  ctx.lineTo(hx - 20, -34);
  ctx.arc(hx, -34, 20, Math.PI, 0);
  ctx.lineTo(hx + 20, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Pitched cozy festive red terracotta roof
  ctx.fillStyle = '#e54d3f';
  ctx.beginPath();
  ctx.moveTo(hx - 60, -70);
  ctx.lineTo(hx, -124);
  ctx.lineTo(hx + 60, -70);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Roof cream gable edge
  ctx.strokeStyle = '#ffdfd0';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(hx - 48, -74);
  ctx.lineTo(hx, -116);
  ctx.lineTo(hx + 48, -74);
  ctx.stroke();

  // Golden tiny name plaque over doghouse door (little painted bone!)
  ctx.fillStyle = '#ffcf48';
  ctx.strokeStyle = theme.outline;
  ctx.lineWidth = 2.2;
  roundRect(ctx, hx - 20, -76, 40, 15, 7);
  ctx.fill();
  ctx.stroke();

  // Festive hanging pennant bunting from flagpole to doghouse roof
  ctx.strokeStyle = theme.outline;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(5, -142);
  ctx.quadraticCurveTo(54, -108, hx - 12, -116);
  ctx.stroke();
  const pCols = ['#ffcf40', '#4fd17c', '#ff6e7a', '#5dc9ff'];
  for (let i = 0; i < 4; i++) {
    const t = (i + 0.7) / 4.6;
    const px = 5 + t * (hx - 17);
    const py = -142 + (t * 26) + Math.sin(t * Math.PI) * 18;
    ctx.fillStyle = pCols[i];
    ctx.beginPath();
    ctx.moveTo(px - 6, py);
    ctx.lineTo(px + 6, py);
    ctx.lineTo(px + Math.sin(time * 4 + i) * 2, py + 13);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

// ============================================================
// COLLECTIBLES & POWER-UPS
// ============================================================
export function drawBone(ctx: CanvasRenderingContext2D, b: BoneCollectible, time: number): void {
  const bob = Math.sin(time * 4.4 + b.bobPhase) * 4.5;
  const tilt = Math.sin(time * 2.8 + b.bobPhase) * 0.22;
  const scale = b.isGolden ? 1.32 : 0.96;

  ctx.save();
  ctx.translate(b.x, b.y + bob);
  ctx.rotate(tilt);
  ctx.scale(scale, scale);

  // Warm radial sparkle glow behind bone
  if (b.isGolden) {
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
    g.addColorStop(0, 'rgba(255, 232, 102, 0.72)');
    g.addColorStop(1, 'rgba(255, 210, 60, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
  }

  const fill = b.isGolden ? '#ffd63a' : '#fff5d6';
  const shade = b.isGolden ? '#f29e16' : '#f2cf78';

  // Crisp silhouette outline pass
  ctx.fillStyle = '#3c2110';
  drawBonePath(ctx, 13.5, 6.2, 6.8);
  ctx.fill();

  // Inner golden bone shape
  ctx.fillStyle = shade;
  drawBonePath(ctx, 11.5, 4.4, 5.2);
  ctx.fill();

  ctx.fillStyle = fill;
  ctx.save();
  ctx.translate(0, -1);
  drawBonePath(ctx, 11, 3.8, 4.5);
  ctx.fill();
  ctx.restore();

  // Specular gleam
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(-2, -1.8, 5, 1.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tiny twinkling sparkle cross for golden rare bone
  if (b.isGolden) {
    const sp = 0.6 + 0.4 * Math.sin(time * 7 + b.bobPhase);
    ctx.fillStyle = '#fffef0';
    ctx.translate(10, -10);
    ctx.scale(sp, sp);
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(1.8, -1.8);
    ctx.lineTo(6, 0);
    ctx.lineTo(1.8, 1.8);
    ctx.lineTo(0, 6);
    ctx.lineTo(-1.8, 1.8);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-1.8, -1.8);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function drawBonePath(ctx: CanvasRenderingContext2D, halfLen: number, barHalfH: number, knobR: number): void {
  ctx.beginPath();
  ctx.rect(-halfLen + 2, -barHalfH, (halfLen - 2) * 2, barHalfH * 2);
  ctx.arc(-halfLen, -barHalfH * 0.9, knobR, 0, Math.PI * 2);
  ctx.arc(-halfLen, barHalfH * 0.9, knobR, 0, Math.PI * 2);
  ctx.arc(halfLen, -barHalfH * 0.9, knobR, 0, Math.PI * 2);
  ctx.arc(halfLen, barHalfH * 0.9, knobR, 0, Math.PI * 2);
}

export function drawPowerUp(ctx: CanvasRenderingContext2D, p: PowerUpItem, time: number): void {
  const cx = p.x + p.w * 0.5;
  const cy = p.y + p.h * 0.5;
  ctx.save();
  ctx.translate(cx, cy);

  if (p.kind === 'super_bone') {
    // Gleaming Giant Hero Super-Bone with festive red collar ribbon!
    const pulse = 1 + Math.sin(time * 8) * 0.06;
    ctx.scale(pulse, pulse);

    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 28);
    g.addColorStop(0, 'rgba(255, 226, 98, 0.72)');
    g.addColorStop(1, 'rgba(255, 190, 40, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(Math.sin(time * 5) * 0.14);
    ctx.fillStyle = '#3b1d0c';
    drawBonePath(ctx, 15.5, 7.2, 8);
    ctx.fill();
    ctx.fillStyle = '#f5a623';
    drawBonePath(ctx, 13.5, 5.4, 6.3);
    ctx.fill();
    ctx.fillStyle = '#ffeb82';
    drawBonePath(ctx, 12.5, 4.2, 5.1);
    ctx.fill();

    // Cute crimson hero bow-ribbon strapped around middle!
    ctx.fillStyle = '#eb3845';
    ctx.strokeStyle = '#3b1d0c';
    ctx.lineWidth = 2;
    roundRect(ctx, -5, -7, 10, 14, 3);
    ctx.fill();
    ctx.stroke();
    // Little gold medallion dot
    ctx.fillStyle = '#fff59c';
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.kind === 'star_ball') {
    // Dazzling Rainbow-Gold Star Tennis Ball!
    const g = ctx.createRadialGradient(0, 0, 3, 0, 0, 32);
    g.addColorStop(0, 'rgba(255, 252, 138, 0.85)');
    g.addColorStop(0.55, 'rgba(130, 255, 175, 0.35)');
    g.addColorStop(1, 'rgba(255, 220, 80, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.rotate(p.spin);
    // Fuzzy bright gold-lime tennis ball
    const hue = (time * 240) % 360;
    ctx.fillStyle = `hsl(${55 + Math.sin(time * 9) * 28}, 96%, 60%)`;
    ctx.strokeStyle = '#2d1c0c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Classic curved white tennis seams
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(-11, 0, 10, -0.85, 0.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(11, 0, 10, Math.PI - 0.85, Math.PI + 0.85);
    ctx.stroke();
    ctx.restore();

    // Cute orbiting tiny sparkle star
    for (let i = 0; i < 3; i++) {
      const a = time * 5 + (i * Math.PI * 2) / 3;
      ctx.fillStyle = `hsl(${(hue + i * 110) % 360}, 95%, 72%)`;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 20, Math.sin(a) * 20, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// ============================================================
// PLAYFUL TOYBOX ENEMIES
// ============================================================
export function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, time: number): void {
  const cx = e.x + e.w * 0.5;
  const bottom = e.y + e.h;

  ctx.save();
  if (e.kind === 'mouse') {
    drawWindupMouse(ctx, e, cx, bottom, time);
  } else if (e.kind === 'turtle') {
    drawShellTurtle(ctx, e, cx, bottom, time);
  } else if (e.kind === 'bee') {
    drawGardenBee(ctx, e, cx, e.y + e.h * 0.5, time);
  } else if (e.kind === 'yarn') {
    drawYarnBall(ctx, e, cx, e.y + e.h * 0.5);
  } else if (e.kind === 'plant') {
    drawPipePlant(ctx, e, cx, e.y, time);
  }
  ctx.restore();
}

function drawWindupMouse(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  cx: number,
  bottom: number,
  time: number
): void {
  ctx.translate(cx, bottom);
  if (e.state === 'squashed') {
    ctx.scale(1.36, 0.34);
  } else if (e.state === 'dead') {
    ctx.translate(0, -14);
    ctx.scale(1, -1);
    ctx.translate(0, 14);
  } else {
    const bob = Math.abs(Math.sin(e.animTime * 9)) * 2.5;
    ctx.translate(0, -bob);
  }
  ctx.scale(e.facing, 1);

  const outline = '#2c1d30';

  // Subtle anchored contact shadow
  if (e.state !== 'dead') {
    ctx.fillStyle = 'rgba(26, 16, 12, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 1, 15, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Spinning golden brass wind-up key on top-back!
  const keySpin = Math.cos(time * 9 + e.id);
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.4;
  ctx.fillStyle = '#ffd046';
  ctx.fillRect(-10, -34, 4, 12);
  ctx.beginPath();
  ctx.ellipse(-8, -36, Math.max(2.5, Math.abs(keySpin) * 9), 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Wiggling cute rear wire tail
  ctx.strokeStyle = '#ff98b6';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-14, -10);
  ctx.quadraticCurveTo(-22, -16 + Math.sin(time * 10 + e.id) * 4, -24, -10);
  ctx.stroke();

  // Tiny marching shoes
  const step = Math.sin(e.animTime * 11) * 4;
  ctx.fillStyle = '#ff6b7d';
  ctx.beginPath();
  ctx.ellipse(-5 + step, -3, 6, 4, 0, 0, Math.PI * 2);
  ctx.ellipse(6 - step, -3, 6, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Plump cool slate-lavender rounded mouse dome
  ctx.fillStyle = '#7c82b8';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(0, -14, 17, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Glossy soft highlight
  ctx.fillStyle = '#a9b0e0';
  ctx.beginPath();
  ctx.ellipse(-3, -20, 9, 4.5, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Big cute rounded pink-lined mouse ear
  ctx.fillStyle = '#6c72a8';
  ctx.beginPath();
  ctx.arc(2, -25, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ff9ebb';
  ctx.beginPath();
  ctx.arc(3, -25, 4.2, 0, Math.PI * 2);
  ctx.fill();

  // Bright cute grumpy-playful eye
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(9, -15, 4.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1f1629';
  ctx.beginPath();
  ctx.arc(10.5, -15, 2.3, 0, Math.PI * 2);
  ctx.fill();
  // Eyebrow
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(5, -20);
  ctx.lineTo(13, -18);
  ctx.stroke();

  // Shiny pink toy nose
  ctx.fillStyle = '#ff5478';
  ctx.beginPath();
  ctx.arc(17, -11, 3.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawShellTurtle(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  cx: number,
  bottom: number,
  time: number
): void {
  ctx.translate(cx, bottom);
  const outline = '#261b18';
  const isShell = e.state === 'shell' || e.state === 'shell_spin';

  if (e.state === 'dead') {
    ctx.translate(0, -14);
    ctx.scale(1, -1);
    ctx.translate(0, 14);
  }
  ctx.scale(e.facing, 1);

  if (e.state !== 'dead') {
    ctx.fillStyle = 'rgba(26, 16, 12, 0.24)';
    ctx.beginPath();
    ctx.ellipse(0, 1, 16, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (!isShell) {
    // Little bouncing orange boots
    const step = Math.sin(e.animTime * 10) * 4.5;
    ctx.fillStyle = '#ffb338';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(-6 + step, -4, 6.5, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(6 - step, -4, 6.5, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cheerful peeking turtle head
    ctx.fillStyle = '#ffe18a';
    ctx.beginPath();
    ctx.arc(15, -18, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Eye
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(17, -20, 3.4, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#201815';
    ctx.beginPath();
    ctx.arc(18, -19.5, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glossy vivid turquoise-and-gold armored shell (Kooper homage!)
  const spinWobble = e.state === 'shell_spin' ? Math.sin(time * 42) * 2.5 : 0;
  ctx.fillStyle = '#f56a4d';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(0, -8, 17, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Golden hex ridge patterns (shift while spinning!)
  ctx.fillStyle = '#ffd55a';
  ctx.beginPath();
  ctx.ellipse(spinWobble, -18, 8, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff5d1';
  roundRect(ctx, -18, -10, 36, 7, 3.5);
  ctx.fill();
  ctx.stroke();

  // Speed streak lines when kicked!
  if (e.state === 'shell_spin') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-24, -15);
    ctx.lineTo(-16, -15);
    ctx.moveTo(16, -12);
    ctx.lineTo(25, -12);
    ctx.stroke();
  }
}

function drawGardenBee(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  cx: number,
  cy: number,
  time: number
): void {
  ctx.translate(cx, cy);
  if (e.state === 'dead') ctx.scale(1, -1);
  ctx.scale(e.facing, 1);

  const wingFlap = Math.sin(time * 38 + e.id) * 0.48;
  const outline = '#2c1c12';

  // Rapidly fluttering glossy pale wings
  ctx.save();
  ctx.translate(-2, -10);
  ctx.rotate(wingFlap);
  ctx.fillStyle = 'rgba(235, 250, 255, 0.88)';
  ctx.strokeStyle = '#6da8c9';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(-6, -7, 9, 5.5, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(4, -8, 8, 5, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Chubby sunny golden body
  ctx.fillStyle = '#ffcf2e';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 12.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Warm chocolate fuzzy stripes (clipped inside body)
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 11.5, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#472a1c';
  ctx.fillRect(-10, -14, 6, 28);
  ctx.fillRect(0, -14, 5.5, 28);
  ctx.restore();

  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 12.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Tiny stinger dot & expressive eye + rosy cheek
  ctx.fillStyle = '#472a1c';
  ctx.beginPath();
  ctx.moveTo(-15, 0);
  ctx.lineTo(-21, 2);
  ctx.lineTo(-15, 4);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(9, -2, 4.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1e1410';
  ctx.beginPath();
  ctx.arc(10.5, -2, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 110, 120, 0.65)';
  ctx.beginPath();
  ctx.arc(10, 5, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawYarnBall(ctx: CanvasRenderingContext2D, e: Enemy, cx: number, cy: number): void {
  const r = e.w * 0.5;
  ctx.translate(cx, cy);

  // Cute trailing ribbon tail
  ctx.strokeStyle = '#ff5c93';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(r * 0.6, r * 0.3);
  ctx.quadraticCurveTo(r + 8, Math.sin(e.animTime * 10) * 6, r + 15, r * 0.4);
  ctx.stroke();

  ctx.rotate(e.animTime * -7);
  // Vivid magenta-coral yarn sphere (instant crisp readability!)
  ctx.fillStyle = '#f24b88';
  ctx.strokeStyle = '#3b1526';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // Woven curved wool thread texture
  ctx.strokeStyle = '#ff9dc2';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.arc(-4, -3, r * 0.65, -0.5, 1.8);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(5, 3, r * 0.58, 2.2, 4.5);
  ctx.stroke();
  ctx.strokeStyle = '#bd2a61';
  ctx.beginPath();
  ctx.arc(0, 6, r * 0.72, 3.6, 5.8);
  ctx.stroke();

  ctx.strokeStyle = '#3b1526';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
}

function drawPipePlant(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  cx: number,
  topY: number,
  time: number
): void {
  const rise = e.baseY - topY;
  if (rise <= 2) return;

  // Clip cleanly at the top edge of the pipe lip so the plant hides smoothly inside!
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - 32, topY - 12, 64, rise + 12);
  ctx.clip();

  // Fresh bright leaf stem
  ctx.fillStyle = '#2da843';
  ctx.strokeStyle = '#1b3519';
  ctx.lineWidth = 2.4;
  ctx.fillRect(cx - 5, topY + 18, 10, rise);
  ctx.strokeRect(cx - 5, topY + 18, 10, rise);

  // Side cute curling leaves
  ctx.fillStyle = '#4ad158';
  ctx.beginPath();
  ctx.ellipse(cx - 12, topY + 30, 9, 5, -0.4, 0, Math.PI * 2);
  ctx.ellipse(cx + 12, topY + 30, 9, 5, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Playful chomping spotted scarlet Piranha-blossom head
  const bite = Math.abs(Math.sin(time * 7 + e.id)) * 0.42;
  ctx.translate(cx, topY + 14);
  // White cute teeth lip
  ctx.fillStyle = '#e83b4e';
  ctx.beginPath();
  ctx.arc(0, 0, 15, -Math.PI * 0.5 + bite, Math.PI * 1.5 - bite);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crisp polka dots
  ctx.fillStyle = '#fff5ea';
  ctx.beginPath();
  ctx.arc(-6, 4, 3.3, 0, Math.PI * 2);
  ctx.arc(7, 3, 2.8, 0, Math.PI * 2);
  ctx.arc(-5, -6, 2.6, 0, Math.PI * 2);
  ctx.fill();

  // Soft white mouth rim dots
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-4, -12, 2.5, 0, Math.PI * 2);
  ctx.arc(4, -12, 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// ============================================================
// HERO: TOBY THE PUPPY (super expressive, full life & motion!)
// ============================================================
export function drawPuppy(
  ctx: CanvasRenderingContext2D,
  p: Player,
  time: number,
  shadowY: number | null,
  isHappyWin = false
): void {
  const cx = p.x + p.w * 0.5;
  const footY = p.y + p.h;

  // Grounded elliptical contact shadow right beneath Toby so landings read with pixel clarity!
  if (!p.dead && shadowY !== null) {
    const dist = Math.max(0, shadowY - footY);
    if (dist < 220) {
      const fade = 1 - dist / 220;
      ctx.save();
      ctx.fillStyle = `rgba(28, 18, 10, ${0.28 * fade})`;
      ctx.beginPath();
      ctx.ellipse(cx, shadowY + 1, (p.isSuper ? 21 : 17) * (0.55 + 0.45 * fade), 4.5 * fade, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Invulnerability blink frame
  if (!p.dead && p.invulnTimer > 0 && Math.floor(p.invulnTimer * 18) % 2 === 0 && p.starTimer <= 0) {
    ctx.save();
    ctx.globalAlpha = 0.42;
    drawPuppyBody(ctx, p, cx, footY, time, isHappyWin);
    ctx.restore();
    return;
  }

  drawPuppyBody(ctx, p, cx, footY, time, isHappyWin);
}

function drawPuppyBody(
  ctx: CanvasRenderingContext2D,
  p: Player,
  cx: number,
  footY: number,
  time: number,
  isHappyWin: boolean
): void {
  const isStar = p.starTimer > 0;
  const speed = Math.abs(p.vx);
  const running = p.onGround && speed > 18 && !p.skidding;
  const airborne = !p.onGround;
  const isDashing = p.dashTimer > 0;
  const scaleSize = p.isSuper ? 1.18 : 1.0;
  const growPulse = p.growFlash > 0 ? 1 + Math.sin(p.growFlash * 32) * 0.14 : 1;

  ctx.save();
  ctx.translate(cx, footY);

  // Radiant Star Tennis Ball rainbow halo aura!
  if (isStar) {
    const hue = (time * 420) % 360;
    const g = ctx.createRadialGradient(0, -20 * scaleSize, 4, 0, -20 * scaleSize, 38 * scaleSize);
    g.addColorStop(0, `hsla(${hue}, 100%, 72%, 0.72)`);
    g.addColorStop(0.6, `hsla(${(hue + 80) % 360}, 100%, 66%, 0.25)`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, -20 * scaleSize, 38 * scaleSize, 0, Math.PI * 2);
    ctx.fill();
  }

  // Happy subtle bob in run / death rotation / air forward tilt
  let tilt = 0;
  if (p.dead) {
    tilt = Math.sin(time * 10) * 0.35;
  } else if (isDashing) {
    tilt = 0.22;
  } else if (p.skidding) {
    tilt = -0.18;
  } else if (airborne) {
    tilt = Math.max(-0.24, Math.min(0.24, p.vy * 0.00038));
  } else if (running) {
    tilt = Math.min(0.14, speed * 0.00032);
  }

  ctx.scale(p.facing * p.squashX * scaleSize * growPulse, p.squashY * scaleSize * growPulse);
  ctx.rotate(tilt);

  // Coat colors (warm storybook golden caramel puppy, sparkling gold in Star mode!)
  const coatMain = isStar ? `hsl(${46 + Math.sin(time * 26) * 24}, 96%, 64%)` : '#e99e3e';
  const coatLight = isStar ? '#fffbe0' : '#ffcf7d';
  const coatEar = isStar ? '#f5842a' : '#a85a24';
  const belly = '#fff5df';
  const outline = '#2f190d';

  const bodyBounce = running ? -Math.abs(Math.sin(p.runCycle)) * 3.5 : isHappyWin ? -Math.abs(Math.sin(time * 10)) * 5 : 0;

  // --- Super Toby flowing crimson cape (waves joyfully behind him!) ---
  if (p.isSuper) {
    const flap = Math.sin(time * (running || airborne ? 18 : 6)) * (running || airborne ? 6 : 2.5);
    const stretch = running || airborne || isDashing ? 28 : 18;
    ctx.fillStyle = '#e5333f';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(2, -21 + bodyBounce);
    ctx.quadraticCurveTo(-stretch * 0.6, -26 + flap * 0.5 + bodyBounce, -stretch, -12 + flap + bodyBounce);
    ctx.quadraticCurveTo(-stretch * 0.55, -4 + bodyBounce, -4, -10 + bodyBounce);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // --- Happy fluffy wagging curled tail ---
  const wagAngle = Math.sin(p.tailWag) * 0.52;
  ctx.save();
  ctx.translate(-14, -17 + bodyBounce);
  ctx.rotate(-0.45 + wagAngle);
  ctx.fillStyle = coatMain;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(-6, -4, 7.5, 4.4, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Cute cream tail tip
  ctx.fillStyle = belly;
  ctx.beginPath();
  ctx.arc(-11, -6, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // --- Back paws ---
  const stride = running ? Math.sin(p.runCycle) : 0;
  const frontStride = running ? Math.sin(p.runCycle + Math.PI) : 0;
  const backPawX = airborne ? -11 : p.skidding ? -8 : -8 + stride * 7;
  const backPawY = airborne ? -5 : -4 - Math.max(0, -stride) * 4;
  const frontPawX = airborne ? 11 : p.skidding ? 12 : 8 + frontStride * 7;
  const frontPawY = airborne ? -7 : -4 - Math.max(0, -frontStride) * 4;

  // Far legs (darker warm hue for depth)
  drawPaw(ctx, backPawX + 3, backPawY + 0.5, '#c77c2b', belly, outline);
  drawPaw(ctx, frontPawX - 3, frontPawY + 0.5, '#c77c2b', belly, outline);

  // --- Plump cozy golden torso ---
  ctx.fillStyle = coatMain;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.7;
  ctx.beginPath();
  ctx.ellipse(-1, -15 + bodyBounce, 15.5, 11.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Warm sunlit back shine
  ctx.fillStyle = coatLight;
  ctx.beginPath();
  ctx.ellipse(-3, -21 + bodyBounce, 9, 3.8, -0.1, 0, Math.PI * 2);
  ctx.fill();

  // Fluffy snowy-cream belly & chest patch
  ctx.fillStyle = belly;
  ctx.beginPath();
  ctx.ellipse(5, -13 + bodyBounce, 9.5, 7.5, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Near legs (lively white-sock paws!)
  drawPaw(ctx, backPawX - 1, backPawY, coatMain, belly, outline);
  drawPaw(ctx, frontPawX + 1, frontPawY, coatMain, belly, outline);

  // Speed-rush white-gold streak lines behind Toby while Guau-Dashing!
  if (isDashing) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 250, 206, 0.9)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-22, -28);
    ctx.lineTo(-42, -28);
    ctx.moveTo(-20, -17);
    ctx.lineTo(-48, -17);
    ctx.moveTo(-18, -7);
    ctx.lineTo(-34, -7);
    ctx.stroke();
    ctx.restore();
  }

  // Cheerful fluttering bandana knot ribbons streaming back on non-Super Toby!
  if (!p.isSuper) {
    const wave = Math.sin(time * (running || airborne ? 18 : 6)) * (running || airborne ? 3.5 : 1.2);
    const tailLen = running || airborne || isDashing ? 11 : 6;
    ctx.fillStyle = '#ec3443';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(0, -21 + bodyBounce);
    ctx.lineTo(-tailLen, -24 + wave + bodyBounce);
    ctx.lineTo(-tailLen + 2, -17 + wave * 0.7 + bodyBounce);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // --- Signature crisp crimson hero collar/bandana + tiny gold tag ---
  ctx.fillStyle = '#ec3443';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;
  roundRect(ctx, -1, -23 + bodyBounce, 14, 6.2, 3);
  ctx.fill();
  ctx.stroke();
  // Golden round collar tag (like Mario's overalls button!)
  ctx.fillStyle = '#ffe052';
  ctx.beginPath();
  ctx.arc(11.5, -17 + bodyBounce, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // --- Adorable oversized Nintendo-proportion puppy head! ---
  ctx.save();
  ctx.translate(6, -28 + bodyBounce);
  if (isHappyWin) ctx.rotate(Math.sin(time * 8) * 0.12);

  // Main head round shape
  ctx.fillStyle = coatMain;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.7;
  ctx.beginPath();
  ctx.arc(0, 0, 13.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Top head soft warm golden crown highlight
  ctx.fillStyle = coatLight;
  ctx.beginPath();
  ctx.ellipse(-2, -7.5, 7.2, 4.2, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Soft cream cheek + projecting cute puppy muzzle
  ctx.fillStyle = belly;
  ctx.beginPath();
  ctx.ellipse(10.5, 3.5, 8.2, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(11.5, 3.2, 6.6, -1.1, 1.35);
  ctx.stroke();

  // Playful happy smile & cute little pink bouncing tongue!
  if (running || isDashing || airborne || isHappyWin) {
    ctx.fillStyle = '#ff6d8d';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.6;
    const tongueWig = Math.sin(time * 16) * 0.8;
    ctx.beginPath();
    ctx.ellipse(11, 8.2 + tongueWig * 0.4, 3.2, 4.1, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(6.5, 6.2);
  ctx.quadraticCurveTo(11, 8.2, 15.5, 5.4);
  ctx.stroke();

  // Glossy adorable espresso button nose + highlight
  ctx.fillStyle = '#29150c';
  ctx.beginPath();
  ctx.ellipse(17.2, 0.5, 4.1, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(16.2, -0.6, 1.2, 0, Math.PI * 2);
  ctx.fill();

  // Cute rosy blush cheek
  ctx.fillStyle = 'rgba(255, 118, 112, 0.5)';
  ctx.beginPath();
  ctx.ellipse(4.5, 4.5, 3.2, 2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Expressive eye!
  if (p.dead) {
    // Classic goofy cartoon X eye
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(4, -5);
    ctx.lineTo(10, 0);
    ctx.moveTo(10, -5);
    ctx.lineTo(4, 0);
    ctx.stroke();
  } else if (isHappyWin) {
    // Joyful happy curved ^ eye
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(7.2, -1.5, 4, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  } else {
    // Big sparkling soulful dark puppy eye!
    ctx.fillStyle = '#1f120b';
    ctx.beginPath();
    ctx.ellipse(7.5, -2.5, 3.6, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Dual gleaming Nintendo catchlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(8.6, -4.1, 1.6, 0, Math.PI * 2);
    ctx.arc(6.3, -1.1, 0.85, 0, Math.PI * 2);
    ctx.fill();
    // Cute determined tiny eyebrow during dash / sprint!
    if (isDashing || speed > 310) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(4.2, -8.2);
      ctx.lineTo(10.6, -6.5);
      ctx.stroke();
    }
  }

  // Soft spring-bouncing floppy dark-caramel ear!
  ctx.save();
  ctx.translate(-5.5, -4);
  const earRot = Math.max(-0.55, Math.min(1.05, p.earBounce + (speed > 200 ? 0.38 : 0) + (isDashing ? 0.5 : 0)));
  ctx.rotate(earRot);
  ctx.fillStyle = coatEar;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(-2, 7.5, 5.8, 10.2, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Classic charming little Mario-inspired bright red mini cap badge when Super Toby!
  if (p.isSuper) {
    ctx.fillStyle = '#ec3443';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(-1, -10.5, 10.5, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cute cap brim pointing forward
    ctx.fillStyle = '#cf2434';
    ctx.beginPath();
    ctx.ellipse(8.5, -10.5, 7, 2.8, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Tiny white circle emblem with golden paw star
    ctx.fillStyle = '#fff9e6';
    ctx.beginPath();
    ctx.arc(1.5, -15, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  ctx.restore();
}

function drawPaw(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  legColor: string,
  sockColor: string,
  outline: string
): void {
  ctx.fillStyle = legColor;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(x, y, 5.2, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = sockColor;
  ctx.beginPath();
  ctx.arc(x + 1.5, y + 0.6, 2.6, 0, Math.PI * 2);
  ctx.fill();
}

// ============================================================
// QUARRY: MICHI THE MISCHIEVOUS TUXEDO CAT!
// ============================================================
export function drawCat(
  ctx: CanvasRenderingContext2D,
  c: Cat,
  time: number,
  shadowY: number | null,
  playerNear: boolean
): void {
  const cx = c.x + c.w * 0.5;
  const footY = c.y + c.h;

  // Ground contact shadow
  if (shadowY !== null) {
    const d = Math.max(0, shadowY - footY);
    if (d < 220) {
      const fade = 1 - d / 220;
      ctx.save();
      ctx.fillStyle = `rgba(22, 16, 32, ${0.26 * fade})`;
      ctx.beginPath();
      ctx.ellipse(cx, shadowY + 1, 16 * (0.55 + 0.45 * fade), 4 * fade, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Subtle luminous target halo + exciting gold grab-ring when Toby gets right within catching range!
  const glowR = playerNear ? 42 : 30;
  const aura = ctx.createRadialGradient(cx, footY - 20, 4, cx, footY - 20, glowR);
  aura.addColorStop(0, playerNear ? 'rgba(255, 234, 108, 0.65)' : 'rgba(116, 245, 224, 0.36)');
  aura.addColorStop(1, 'rgba(116, 245, 224, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, footY - 20, glowR, 0, Math.PI * 2);
  ctx.fill();

  if (playerNear && c.state !== 'caught') {
    const pulseR = 26 + Math.sin(time * 12) * 4;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 232, 92, 0.78)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 5]);
    ctx.lineDashOffset = -time * 28;
    ctx.beginPath();
    ctx.arc(cx, footY - 20, pulseR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const running = c.onGround && Math.abs(c.vx) > 25;
  const stride = running ? Math.sin(c.runCycle) : 0;
  const leapBody = !c.onGround ? Math.max(-0.26, Math.min(0.24, c.vy * 0.00045)) : 0;
  const bodyBob = running ? -Math.abs(Math.sin(c.runCycle)) * 4 : c.state === 'taunt' ? Math.sin(time * 7) * 2 : 0;

  ctx.save();
  ctx.translate(cx, footY);
  ctx.scale(c.facing * c.squashX, c.squashY);
  ctx.rotate(leapBody);

  const furDark = '#2d3147';
  const furHighlight = '#515a7d';
  const white = '#fffaf0';
  const outline = '#171626';

  // --- Iconic graceful swaying tuxedo S-tail with white brush tip! ---
  const tWave = Math.sin(c.tailPhase) * 7;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 9.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-13, -15 + bodyBob);
  ctx.bezierCurveTo(-24, -22 + bodyBob, -28, -36 + tWave * 0.5, -17, -40 + tWave * 0.4);
  ctx.stroke();

  ctx.strokeStyle = furDark;
  ctx.lineWidth = 5.6;
  ctx.stroke();

  // White snowy tip
  ctx.fillStyle = white;
  ctx.beginPath();
  ctx.arc(-17, -40 + tWave * 0.4, 4.2, 0, Math.PI * 2);
  ctx.fill();

  // --- Agile leaping kitty paws with snowy tuxedo mittens ---
  const bpX = !c.onGround ? -13 : -9 + stride * 8;
  const fpX = !c.onGround ? 13 : 9 - stride * 8;
  const bpY = !c.onGround ? -5 : -4 - Math.max(0, -stride) * 5;
  const fpY = !c.onGround ? -8 : -4 - Math.max(0, stride) * 5;
  drawPaw(ctx, bpX, bpY, furDark, white, outline);
  drawPaw(ctx, fpX, fpY, furDark, white, outline);

  // --- Sleek athletic feline torso ---
  ctx.fillStyle = furDark;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(0, -15 + bodyBob, 15.5, 9.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cool velvet sky rim highlight along sleek back
  ctx.fillStyle = furHighlight;
  ctx.beginPath();
  ctx.ellipse(-2, -20.5 + bodyBob, 9.5, 3.2, -0.05, 0, Math.PI * 2);
  ctx.fill();

  // Crisp white tuxedo bib
  ctx.fillStyle = white;
  ctx.beginPath();
  ctx.ellipse(8.5, -14 + bodyBob, 6.8, 6.2, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // --- Vivid mint-teal collar + shining golden jingle bell! ---
  ctx.fillStyle = '#24d9c4';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2;
  roundRect(ctx, 1, -23 + bodyBob, 13, 5.2, 2.5);
  ctx.fill();
  ctx.stroke();

  const bellSwing = Math.sin(c.bellPhase) * 2.2;
  ctx.fillStyle = '#ffd93d';
  ctx.beginPath();
  ctx.arc(13 + bellSwing * 0.4, -17 + bodyBob, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff9d6';
  ctx.beginPath();
  ctx.arc(12, -18.3 + bodyBob, 1.4, 0, Math.PI * 2);
  ctx.fill();

  // --- Cheeky expressive tuxedo cat head + tall pointed ears! ---
  ctx.save();
  ctx.translate(7, -29 + bodyBob);

  // Back ear
  ctx.fillStyle = furDark;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(2, -9);
  ctx.lineTo(9, -22);
  ctx.lineTo(12, -7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Main sleek round face
  ctx.beginPath();
  ctx.ellipse(0, 0, 12.5, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Front pointed ear + vivid pink inner triangle
  ctx.fillStyle = furDark;
  ctx.beginPath();
  ctx.moveTo(-10, -5);
  ctx.lineTo(-6, -22);
  ctx.lineTo(2, -9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ff98b6';
  ctx.beginPath();
  ctx.moveTo(-7.2, -8);
  ctx.lineTo(-5.4, -17);
  ctx.lineTo(-0.8, -9.8);
  ctx.closePath();
  ctx.fill();

  // Cute tuxedo snowy muzzle + little pink nose!
  ctx.fillStyle = white;
  ctx.beginPath();
  ctx.ellipse(4, 5.2, 8.8, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff7fa3';
  ctx.beginPath();
  ctx.moveTo(6, 2.2);
  ctx.lineTo(10, 2.2);
  ctx.lineTo(8, 5);
  ctx.closePath();
  ctx.fill();

  // Tiny playful cat `:3` grin
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(5.5, 6.2, 2.4, 0, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(10.2, 6.2, 2.4, 0, Math.PI);
  ctx.stroke();

  // Delicate crisp whiskers
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(11, 2);
  ctx.lineTo(19, 0.5);
  ctx.moveTo(11, 5);
  ctx.lineTo(19, 6);
  ctx.moveTo(-4, 3);
  ctx.lineTo(-12, 2);
  ctx.stroke();

  // Glowing vibrant lime-gold expressive cat eyes!
  if (c.state === 'caught') {
    // Happy blushing purr eyes!
    ctx.strokeStyle = '#fff5b8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(1, -1.5, 3.6, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(9, -1.5, 3.2, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 130, 165, 0.72)';
    ctx.beginPath();
    ctx.ellipse(-2, 3, 3.2, 2, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const surprised = c.state === 'cornered' || c.state === 'stunned' || playerNear;
    const ey = -2.2;
    ctx.fillStyle = '#b9ff5c';
    ctx.beginPath();
    ctx.ellipse(2, ey, surprised ? 4.3 : 3.8, surprised ? 4.8 : 4.1, 0, 0, Math.PI * 2);
    ctx.ellipse(9.5, ey, surprised ? 3.5 : 3.1, surprised ? 4.3 : 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Crisp dark pupil slits
    ctx.fillStyle = '#151221';
    ctx.beginPath();
    ctx.ellipse(2.6, ey, surprised ? 2.1 : 1.4, 3.1, 0, 0, Math.PI * 2);
    ctx.ellipse(10, ey, surprised ? 1.8 : 1.2, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Catchlight gleam
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(3.5, ey - 1.7, 1.3, 0, Math.PI * 2);
    ctx.arc(10.6, ey - 1.5, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Spinning little dizzy gold stars if stunned by a shell/bark!
  if (c.state === 'stunned') {
    for (let i = 0; i < 3; i++) {
      const a = time * 8 + (i * Math.PI * 2) / 3;
      ctx.fillStyle = '#ffe14f';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 14, -18 + Math.sin(a) * 4, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
  ctx.restore();

  // Playful crisp comic speech bubble ("¡Miau!", "¡Jiji!", "¡Ay!")
  if (c.bubbleTimer > 0 && c.bubbleText) {
    const pop = Math.min(1, c.bubbleTimer * 4);
    ctx.save();
    ctx.translate(cx, footY - 62 - Math.sin(time * 6) * 2.5);
    ctx.scale(pop, pop);
    ctx.font = '700 14px Fredoka, Nunito, sans-serif';
    const tw = Math.max(48, ctx.measureText(c.bubbleText).width + 20);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#251a2e';
    ctx.lineWidth = 2.6;
    roundRect(ctx, -tw * 0.5, -15, tw, 26, 12);
    ctx.fill();
    ctx.stroke();
    // Tiny bubble tail
    ctx.beginPath();
    ctx.moveTo(-5, 10);
    ctx.lineTo(0, 17);
    ctx.lineTo(6, 10);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = c.state === 'cornered' || c.state === 'stunned' ? '#e03a52' : '#251a2e';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.bubbleText, 0, -1.5);
    ctx.restore();
  }
}

// ============================================================
// OFF-SCREEN CAT CHASE DIRECTIONAL POINTER (super clean badge!)
// ============================================================
export function drawCatPointer(
  ctx: CanvasRenderingContext2D,
  catScreenY: number,
  viewW: number,
  viewH: number,
  meters: number,
  time: number,
  dir: 1 | -1
): void {
  const y = Math.max(96, Math.min(viewH - 110, catScreenY));
  const bob = Math.sin(time * 7) * 3.5;
  const x = dir === 1 ? viewW - 56 + bob : 56 - bob;

  ctx.save();
  ctx.translate(x, y);

  // Soft crisp golden badge pill
  ctx.fillStyle = 'rgba(255, 250, 232, 0.94)';
  ctx.strokeStyle = '#331c10';
  ctx.lineWidth = 3;
  roundRect(ctx, -36, -22, 72, 44, 22);
  ctx.fill();
  ctx.stroke();

  // Mini cute black cat silhouette head inside pill
  const catX = dir === 1 ? -11 : 11;
  ctx.fillStyle = '#2d3147';
  ctx.beginPath();
  ctx.moveTo(catX - 9, -6);
  ctx.lineTo(catX - 10, -15);
  ctx.lineTo(catX - 2, -9);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(catX + 9, -6);
  ctx.lineTo(catX + 10, -15);
  ctx.lineTo(catX + 2, -9);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(catX, -2, 10, 0, Math.PI * 2);
  ctx.fill();
  // Bright green tiny eyes
  ctx.fillStyle = '#b9ff5c';
  ctx.beginPath();
  ctx.arc(catX - 3.6, -2.5, 2.3, 0, Math.PI * 2);
  ctx.arc(catX + 3.6, -2.5, 2.3, 0, Math.PI * 2);
  ctx.fill();
  // Tiny distance under/next
  ctx.fillStyle = '#331c10';
  ctx.font = '800 11px Nunito, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${meters}m`, catX, 16);

  // Vibrant chevron arrow pointing to Michi
  const ax = dir === 1 ? 18 : -18;
  ctx.fillStyle = '#ff5a4f';
  ctx.beginPath();
  ctx.moveTo(ax + dir * 10, 0);
  ctx.lineTo(ax - dir * 2, -9);
  ctx.lineTo(ax - dir * 2, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

// ============================================================
// JUICY PARTICLES & FLOATING SCORE POPUPS
// ============================================================
export function drawParticles(ctx: CanvasRenderingContext2D, list: Particle[]): void {
  for (const p of list) {
    const t = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);

    if (p.kind === 'dust') {
      ctx.globalAlpha = t * 0.78;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * (0.65 + (1 - t) * 0.6), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'ring') {
      // Expanding tactile sonic bark ring!
      const prog = 1 - t;
      const rx = p.size * (0.4 + prog * 1.9);
      ctx.globalAlpha = t * 0.9;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(1.5, 5 * t);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.65, rx, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'brick') {
      ctx.globalAlpha = Math.min(1, t * 2);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#3a1f10';
      ctx.lineWidth = 2;
      ctx.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size * 0.78);
      ctx.strokeRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size * 0.78);
    } else if (p.kind === 'star') {
      ctx.globalAlpha = Math.min(1, t * 1.6);
      const r = p.size * (0.5 + 0.5 * t);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? r : r * 0.42;
        const a = (i * Math.PI) / 4;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
    } else if (p.kind === 'heart') {
      ctx.globalAlpha = Math.min(1, t * 1.5);
      const s = p.size * (0.85 + 0.3 * Math.sin((1 - t) * Math.PI));
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#6b1831';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.35);
      ctx.bezierCurveTo(s * 0.8, -s * 0.35, s * 0.6, -s, 0, -s * 0.45);
      ctx.bezierCurveTo(-s * 0.6, -s, -s * 0.8, -s * 0.35, 0, s * 0.35);
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 'note') {
      // Classic authentic Mario-pop spinning gleaming golden bone burst out of a ? block!
      ctx.globalAlpha = Math.min(1, t * 2.2);
      const sc = p.size / 12;
      ctx.scale(sc, sc);
      ctx.fillStyle = '#3c2110';
      drawBonePath(ctx, 13, 6, 6.4);
      ctx.fill();
      ctx.fillStyle = p.color;
      drawBonePath(ctx, 11, 4.2, 4.9);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(-2, -1.5, 4.5, 1.3, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'confetti') {
      ctx.globalAlpha = Math.min(1, t * 1.8);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size * 0.5, -p.size * 0.28, p.size, p.size * 0.56);
    } else {
      ctx.globalAlpha = t;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * t, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawPopups(ctx: CanvasRenderingContext2D, popups: FloatingPopup[]): void {
  for (const f of popups) {
    const prog = 1 - f.life / f.maxLife;
    const popScale = prog < 0.16 ? 0.6 + (prog / 0.16) * 0.55 : prog < 0.3 ? 1.15 - ((prog - 0.16) / 0.14) * 0.15 : 1;
    const alpha = f.life < 0.25 ? f.life / 0.25 : 1;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.translate(f.x, f.y);
    ctx.scale(f.scale * popScale, f.scale * popScale);
    ctx.font = '700 18px Fredoka, Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#331b0e';
    ctx.lineJoin = 'round';
    ctx.strokeText(f.text, 0, 0);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, 0, 0);
    ctx.restore();
  }
}

// Quick warm water sparkle right at the bottom of park pit gaps so holes feel scenic & inviting!
export function drawPitShimmer(
  ctx: CanvasRenderingContext2D,
  level: LevelData,
  camX: number,
  viewW: number,
  time: number
): void {
  const startCol = Math.max(0, Math.floor(camX / TILE) - 1);
  const endCol = Math.min(level.cols - 1, Math.ceil((camX + viewW) / TILE) + 1);
  const waterY = WORLD_HEIGHT - 22;

  for (let c = startCol; c <= endCol; c++) {
    const t = level.tiles[GROUND_ROW * level.cols + c];
    if (t === TileType.EMPTY) {
      const x = c * TILE;
      ctx.fillStyle = level.theme.isNight ? 'rgba(62, 168, 210, 0.55)' : 'rgba(66, 184, 240, 0.62)';
      ctx.fillRect(x - 1, waterY + Math.sin(time * 3 + c) * 2, TILE + 2, 32);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.fillRect(x + 4, waterY + Math.sin(time * 3 + c) * 2, TILE - 8, 3);
    }
  }
}
