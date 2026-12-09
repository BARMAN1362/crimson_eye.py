/**
 * Real-time HTML5 Canvas 3D Spherical Ink ASCII Eye (148x74 = 10,952 glyphs)
 * Tilted almond geometry (-9 deg slant), full sclera corner shading,
 * crisp lash-line rim & glowing eyelid crease, dense CRT-style ASCII background,
 * and spring-damped Axis/Movement gaze physics.
 */

export const GRID_COLS = 148;
export const GRID_ROWS = 74;
export const CELL_W = 7;
export const CELL_H = 10;
export const WIN_WIDTH = GRID_COLS * CELL_W; // 1036
export const WIN_HEIGHT = GRID_ROWS * CELL_H; // 740

const ASCII_RAMP = " .'`^,:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";

const TONE_CRIMSON: Array<[number, number, number]> = [
  [52, 6, 10],
  [106, 10, 16],
  [160, 16, 24],
  [214, 28, 36],
  [246, 52, 56],
  [255, 114, 108],
];

const TONE_WHITE: Array<[number, number, number]> = [
  [58, 52, 54],
  [110, 102, 104],
  [164, 156, 158],
  [210, 202, 204],
  [240, 234, 236],
  [255, 250, 252],
];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function triangular(rand: () => number, low: number, high: number, mode: number) {
  const u = rand();
  const c = (mode - low) / (high - low);
  if (u < c) return low + Math.sqrt(u * (high - low) * (mode - low));
  return high - Math.sqrt((1 - u) * (high - low) * (high - mode));
}

class Axis {
  value: number;
  speed = 0;

  constructor(value: number) {
    this.value = value;
  }

  follow(target: number, rate: number, dt: number) {
    const delta = this.value - target;
    const impulse = this.speed + rate * delta;
    const decay = Math.exp(-rate * dt);
    this.value = target + (delta + impulse * dt) * decay;
    this.speed = (this.speed - rate * impulse * dt) * decay;
  }

  track(target: number, rate: number, dt: number) {
    const decayRate = 0.8 * rate;
    const frequency = 0.6 * rate;
    const decay = Math.exp(-decayRate * dt);
    const cosine = Math.cos(frequency * dt);
    const sineTerm = Math.sin(frequency * dt) / frequency;
    const offset = this.value - target;
    this.value = target + decay * (offset * cosine + (this.speed + decayRate * offset) * sineTerm);
    this.speed = decay * (this.speed * cosine - (decayRate * this.speed + rate * rate * offset) * sineTerm);
    if (Math.abs(this.value) > 1) {
      this.value = Math.sign(this.value);
      if (this.speed * this.value > 0) this.speed = 0;
    }
  }
}

class Movement {
  readonly x = new Axis(-0.14);
  readonly y = new Axis(-0.04);
  readonly pupil = new Axis(0.96);
  private readonly rand: () => number;

  elapsed = 0;
  gaze: [number, number] = [-0.14, -0.04];
  nextFixation = 1.1;
  pointer: [number, number] = [-0.14, -0.04];
  lastMove = -Infinity;
  attention = 0;
  closure = 0;
  lastBlink = -Infinity;
  nextBlink = 3.0;
  closing = 0.09;
  hold = 0.03;
  opening = 0.2;
  depth = 1.0;
  queued = false;
  burstAt = -Infinity;
  gain = 1.0;

  constructor(rand: () => number) {
    this.rand = rand;
    this.nextBlink = 2.4 + rand() * 1.6;
  }

  look(x: number, y: number) {
    this.pointer = [Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y))];
    this.lastMove = this.elapsed;
  }

  blink(manual = false) {
    if (this.elapsed - this.lastBlink < this.closing + this.hold + this.opening) {
      this.queued = this.queued || manual;
      return;
    }
    this.queued = false;
    this.lastBlink = this.elapsed;
    this.closing = 0.075 + this.rand() * 0.03;
    this.hold = 0.021 + this.rand() * 0.02;
    this.opening = 0.155 + this.rand() * 0.085;
    this.depth = manual || this.rand() > 0.14 ? 1.0 : 0.76 + this.rand() * 0.16;
    this.nextBlink =
      this.elapsed + (this.rand() < 0.11 ? 0.54 + this.rand() * 0.18 : 2.7 + this.rand() * 3.9);
  }

  burst(gain = 1.0) {
    this.burstAt = this.elapsed;
    this.gain = gain;
  }

  get interference(): number {
    const age = this.elapsed - this.burstAt;
    if (age >= 0.85) return 0;
    const envelope = Math.min(1, 0.72 + age * 6) * Math.min(1, (0.85 - age) / 0.38);
    return this.gain * envelope * (0.86 + 0.14 * Math.cos(age * 19));
  }

  update(dt: number) {
    this.elapsed += dt;
    const t = this.elapsed;

    if (t >= this.nextFixation) {
      if (this.rand() < 0.45) {
        this.gaze = [
          Math.max(-0.8, Math.min(0.8, this.gaze[0] + (this.rand() * 0.16 - 0.08))),
          Math.max(-0.65, Math.min(0.65, this.gaze[1] + (this.rand() * 0.11 - 0.055))),
        ];
      } else {
        this.gaze = [triangular(this.rand, -0.92, 0.92, 0), triangular(this.rand, -0.57, 0.57, 0)];
      }
      this.nextFixation = t + 0.48 + this.rand() * 2.17;
    }

    if (this.queued || t >= this.nextBlink) {
      this.blink(this.queued);
    }

    const tracking = t - this.lastMove < 3.0;
    this.attention += ((tracking ? 1 : 0) - this.attention) * -Math.expm1(-dt * (tracking ? 23 : 1.45));
    const a = this.attention;

    const idleX = this.gaze[0] + 0.009 * Math.sin(t * 1.8) + 0.004 * Math.sin(t * 4.7);
    const idleY = this.gaze[1] + 0.007 * Math.sin(t * 1.17 + 2.1) + 0.003 * Math.sin(t * 3.6);
    let [px, py] = this.pointer;

    if (tracking) {
      const rest = 1 - Math.exp(-6 * Math.max(0, t - this.lastMove - 0.14));
      const dx = 0.0055 * Math.sin(2.3 * t + 0.7) + 0.0025 * Math.sin(5.1 * t);
      const dy = 0.0048 * Math.sin(1.7 * t + 1.9) + 0.0028 * Math.sin(4.3 * t + 0.3);
      px += dx * rest * (1 - Math.abs(px));
      py += dy * rest * (1 - Math.abs(py));
      this.x.track(idleX * (1 - a) + px * a, 24 + 6 * a, dt);
      this.y.track(idleY * (1 - a) + py * a, 23 + 7 * a, dt);
    } else {
      this.x.follow(idleX * (1 - a) + px * a, 24 + 6 * a, dt);
      this.y.follow(idleY * (1 - a) + py * a, 23 + 7 * a, dt);
    }

    const age = t - this.lastBlink;
    const lid =
      age < this.closing ? age / this.closing : Math.max(0, Math.min(1, 1 - (age - this.closing - this.hold) / this.opening));
    const restLid = 0.014 + 0.065 * Math.max(0, this.y.value) + 0.009 * Math.sin(t * 1.05);
    this.closure = restLid + (1 - restLid) * this.depth * lid * lid * (3 - 2 * lid);

    const pulse = 0.045 * Math.sin(1.22 * t) + 0.021 * Math.sin(2.06 * t + 1.4);
    const reflex = age < 1.1 ? 0.09 * Math.sin((Math.PI * age) / 1.1) : 0;
    this.pupil.follow(0.96 - 0.1 * a + pulse - reflex, 5.4, dt);

    if (Math.hypot(this.x.speed, this.y.speed) > 2.8 && this.elapsed - this.burstAt > 1.9) {
      this.burst(0.95);
    }
  }
}

export class CrimsonEyeSimulation {
  private readonly rand = mulberry32(2026);
  private readonly motion: Movement;
  private readonly atlasCrimson: HTMLCanvasElement[][];
  private readonly atlasWhite: HTMLCanvasElement[][];
  private readonly offCanvas: HTMLCanvasElement;
  private readonly offCtx: CanvasRenderingContext2D;
  private readonly bloomCanvas: HTMLCanvasElement;
  private readonly bloomCtx: CanvasRenderingContext2D;

  private readonly gx: Float32Array;
  private readonly gy: Float32Array;
  private readonly nx: Float32Array;
  private readonly ny: Float32Array;
  private readonly nz: Float32Array;
  private readonly sphereMask: Uint8Array;
  private readonly scleraMask: Uint8Array;
  private readonly scleraNz: Float32Array;
  private readonly absX: Float32Array;
  private readonly upperRest: Float32Array;
  private readonly lowerRest: Float32Array;
  private readonly bgField: Float32Array;

  private readonly cornerY = 0.02;
  private readonly texSz = 320;
  private readonly irisTex: Float32Array;
  private readonly veinTex: Float32Array;
  private readonly bgNoise: Float32Array;
  private readonly bgPhase: Float32Array;
  private readonly ditherGrid: Float32Array;
  private readonly lumBuf = new Float32Array(GRID_COLS * GRID_ROWS);
  private readonly rowTmp = new Float32Array(GRID_COLS);
  private readonly crimBuf = new Float32Array(GRID_COLS * GRID_ROWS);

  constructor() {
    this.motion = new Movement(this.rand);
    this.atlasCrimson = this.buildAtlas(TONE_CRIMSON);
    this.atlasWhite = this.buildAtlas(TONE_WHITE);

    this.offCanvas = document.createElement('canvas');
    this.offCanvas.width = WIN_WIDTH;
    this.offCanvas.height = WIN_HEIGHT;
    this.offCtx = this.offCanvas.getContext('2d', {alpha: false})!;

    this.bloomCanvas = document.createElement('canvas');
    this.bloomCanvas.width = 260;
    this.bloomCanvas.height = 185;
    this.bloomCtx = this.bloomCanvas.getContext('2d', {alpha: false})!;

    const n = GRID_COLS * GRID_ROWS;
    this.gx = new Float32Array(n);
    this.gy = new Float32Array(n);
    this.nx = new Float32Array(n);
    this.ny = new Float32Array(n);
    this.nz = new Float32Array(n);
    this.sphereMask = new Uint8Array(n);
    this.scleraMask = new Uint8Array(n);
    this.scleraNz = new Float32Array(n);
    this.absX = new Float32Array(n);
    this.upperRest = new Float32Array(n);
    this.lowerRest = new Float32Array(n);
    this.bgField = new Float32Array(n);
    this.bgNoise = new Float32Array(n);
    this.bgPhase = new Float32Array(n);
    this.ditherGrid = new Float32Array(n);

    const aspect = WIN_WIDTH / WIN_HEIGHT;
    const eyeRadius = 0.86;
    const tilt = -0.155;
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);

    for (let row = 0; row < GRID_ROWS; row++) {
      const gyRaw = -1 + (2 * row) / (GRID_ROWS - 1);
      for (let col = 0; col < GRID_COLS; col++) {
        const gxRaw = -aspect + (2 * aspect * col) / (GRID_COLS - 1);
        const idx = row * GRID_COLS + col;

        const gx = gxRaw * ct - gyRaw * st;
        const gy = gxRaw * st + gyRaw * ct + 0.02;
        this.gx[idx] = gx;
        this.gy[idx] = gy;

        const nxv = gx / eyeRadius;
        const nyv = (gy - 0.02) / eyeRadius;
        this.nx[idx] = nxv;
        this.ny[idx] = nyv;
        const r2 = nxv * nxv + nyv * nyv;
        this.sphereMask[idx] = r2 <= 1 ? 1 : 0;
        this.nz[idx] = Math.sqrt(Math.max(0, 1 - r2));

        const sR2 = (gx / 1.15) * (gx / 1.15) + ((gy - 0.02) / 0.8) * ((gy - 0.02) / 0.8);
        this.scleraMask[idx] = sR2 <= 1 ? 1 : 0;
        this.scleraNz[idx] = Math.sqrt(Math.max(0, 1 - sR2));

        const xEye = gx / 1.12;
        const ax = Math.abs(xEye);
        this.absX[idx] = ax;
        const uClamped = Math.max(-1, Math.min(1, xEye));
        const span = Math.max(0, 1 - uClamped * uClamped);
        const archTop = Math.pow(span, 0.82) * (1 - 0.14 * uClamped);
        const archBot = Math.pow(span, 0.9) * (1 + 0.1 * uClamped);
        this.upperRest[idx] = this.cornerY - 0.6 * archTop;
        this.lowerRest[idx] = this.cornerY + 0.54 * archBot;

        const rSocket = Math.hypot(gx * 0.82, (gy + 0.02) * 1.42);
        const socketShadow = 0.42 + 0.58 * (1 - Math.exp(-Math.pow(rSocket / 0.92, 2.4)));
        const outerGlow = Math.min(1.18, 0.46 + 0.68 * Math.pow(Math.hypot(gxRaw * 0.65, gyRaw), 1.05));
        this.bgField[idx] = socketShadow * outerGlow;

        this.bgNoise[idx] = this.rand();
        this.bgPhase[idx] = this.rand() * Math.PI * 2;
        this.ditherGrid[idx] = ((row + col) & 1) * 0.06 - 0.03;
      }
    }

    this.irisTex = new Float32Array(this.texSz * this.texSz);
    this.veinTex = new Float32Array(this.texSz * this.texSz);
    for (let y = 0; y < this.texSz; y++) {
      const v = (y / (this.texSz - 1)) * 2 - 1;
      for (let x = 0; x < this.texSz; x++) {
        const u = (x / (this.texSz - 1)) * 2 - 1;
        const rad = Math.hypot(u, v);
        const ang = Math.atan2(v, u);

        const warp = 0.24 * Math.sin(ang * 7 + rad * 5) + 0.14 * Math.cos(ang * 13 - rad * 9);
        const angW = ang + warp;
        const flame =
          0.52 * Math.sin(angW * 11 + rad * 4.5) +
          0.36 * Math.cos(angW * 23 - rad * 8) +
          0.28 * Math.sin(angW * 41 + Math.cos(angW * 5) * 2.4) +
          0.16 * Math.cos(angW * 79 + rad * 16);

        let irisW = Math.pow(Math.max(0, Math.min(1, 0.56 + flame * 0.78)), 1.12);
        const limbal = Math.max(0, Math.min(1, (rad - 0.82) / 0.18));
        const innerFlare = Math.exp(-Math.pow((rad - 0.32) / 0.16, 2)) * 0.25;
        irisW = Math.max(0, Math.min(1, (irisW + innerFlare) * (1 - 0.86 * Math.pow(limbal, 1.3))));
        this.irisTex[y * this.texSz + x] = irisW;

        const vWarp = 0.22 * Math.sin(rad * 14 + ang * 3) + 0.14 * Math.cos(rad * 22 - ang * 5);
        const v1 = Math.abs(Math.sin((ang + vWarp) * 9 + Math.sin(rad * 12) * 0.8));
        const v2 = Math.abs(Math.sin((ang - vWarp * 1.3) * 19 + rad * 6));
        const vp = Math.exp(-Math.pow(v1 / 0.11, 2));
        const vs = Math.exp(-Math.pow(v2 / 0.09, 2)) * 0.65;
        this.veinTex[y * this.texSz + x] = Math.min(1, vp + vs);
      }
    }

    this.motion.update(0);
  }

  private buildAtlas(palette: Array<[number, number, number]>): HTMLCanvasElement[][] {
    const atlas: HTMLCanvasElement[][] = [];
    for (const [r, g, b] of palette) {
      const row: HTMLCanvasElement[] = [];
      for (let i = 0; i < ASCII_RAMP.length; i++) {
        const ch = ASCII_RAMP[i];
        const c = document.createElement('canvas');
        c.width = CELL_W;
        c.height = CELL_H;
        const ctx = c.getContext('2d', {alpha: false})!;
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, CELL_W, CELL_H);
        if (ch !== ' ') {
          ctx.fillStyle = `rgb(${r},${g},${b})`;
          ctx.font = 'bold 10px "JetBrains Mono", Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(ch, CELL_W * 0.5, CELL_H * 0.54);
        }
        row.push(c);
      }
      atlas.push(row);
    }
    return atlas;
  }

  private sampleTex(tex: Float32Array, u: number, v: number): number {
    const tx = Math.max(0, Math.min(this.texSz - 1.001, u * (this.texSz - 1)));
    const ty = Math.max(0, Math.min(this.texSz - 1.001, v * (this.texSz - 1)));
    const x0 = tx | 0;
    const y0 = ty | 0;
    const fx = tx - x0;
    const fy = ty - y0;
    const sz = this.texSz;
    const v00 = tex[y0 * sz + x0];
    const v10 = tex[y0 * sz + x0 + 1];
    const v01 = tex[(y0 + 1) * sz + x0];
    const v11 = tex[(y0 + 1) * sz + x0 + 1];
    return (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy;
  }

  setCursor(nx: number, ny: number) {
    this.motion.look(nx, ny);
  }

  triggerBlink() {
    this.motion.blink(true);
  }

  triggerGlitch() {
    this.motion.burst(1.0);
  }

  stepAndRender(targetCanvas: HTMLCanvasElement, dt: number, paused: boolean) {
    if (!paused) {
      this.motion.update(Math.min(dt, 0.075));
    }

    const gazeX = this.motion.x.value;
    const gazeY = this.motion.y.value;
    const pupilScale = this.motion.pupil.value;
    const closure = this.motion.closure;
    const elapsed = this.motion.elapsed;
    const interference = this.motion.interference;

    const yaw = gazeX * 0.64;
    const pitch = gazeY * 0.44;
    const lidOpen = Math.max(0.02, 1 - closure);

    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);

    const irisRadius = 0.59;
    const pupilRadius = 0.27 * pupilScale;
    const irisSpanInv = 1 / Math.max(0.05, irisRadius - pupilRadius);
    const lx = -0.22;
    const ly = 0.3;
    const lz = 0.92;

    const n = GRID_COLS * GRID_ROWS;
    for (let i = 0; i < n; i++) {
      const gx = this.gx[i];
      const gy = this.gy[i];
      const ax = this.absX[i];

      const meetY = this.cornerY + 0.08 * (1 - Math.pow(Math.min(1, ax), 1.6)) + 0.02 * gazeY;
      const upperY = this.upperRest[i] * lidOpen + meetY * (1 - lidOpen);
      const lowerY = this.lowerRest[i] * lidOpen + meetY * (1 - lidOpen);
      const inOpening = ax < 1 && gy >= upperY && gy <= lowerY;

      let lum = 0;
      let crim = 0;

      if (inOpening && this.scleraMask[i]) {
        const lidTopD = Math.max(0, Math.min(1, (gy - upperY) / 0.18));
        const lidBotD = Math.max(0, Math.min(1, (lowerY - gy) / 0.08));
        const lidShadow = Math.min(0.32 + 0.68 * Math.pow(lidTopD, 0.82), 0.7 + 0.3 * Math.pow(lidBotD, 0.55));

        let frontFacing = false;
        let rx = 0;
        let ry = 0;
        let rad = 99;
        let ang = 0;

        if (this.sphereMask[i]) {
          const nxv = this.nx[i];
          const nyv = this.ny[i];
          const nzv = this.nz[i];
          rx = nxv * cy - nzv * sy;
          const rz1 = nxv * sy + nzv * cy;
          ry = nyv * cp + rz1 * sp;
          const rz = -nyv * sp + rz1 * cp;
          if (rz > 0) {
            frontFacing = true;
            rad = Math.hypot(rx, ry);
            ang = Math.atan2(ry, rx);
          }
        }

        if (frontFacing && rad < pupilRadius) {
          lum = 0;
          crim = 0;
        } else if (frontFacing && rad <= irisRadius) {
          const normR = Math.max(0, Math.min(1, (rad - pupilRadius) * irisSpanInv));
          const radW = Math.max(0, Math.min(1, 0.22 + normR * 0.78));
          const uI = 0.5 + Math.cos(ang) * radW * 0.49;
          const vI = 0.5 + Math.sin(ang) * radW * 0.49;
          const irisW = this.sampleTex(this.irisTex, uI, vI);
          lum = Math.max(
            0,
            Math.min(1, (0.3 + 0.7 * irisW) * (0.42 + 0.58 * lidShadow) + this.ditherGrid[i] * 0.65),
          );
          crim = Math.max(0.08, Math.min(1, 1.24 - irisW * 0.92));
        } else {
          const snx = gx / 1.15;
          const sny = (gy - 0.02) / 0.8;
          const snz = this.scleraNz[i];
          const diff = Math.max(0, Math.min(1, snx * lx + sny * ly + snz * lz));
          const shade = 0.34 + 0.66 * Math.pow(diff, 0.75);
          const edgeVig = Math.max(0, Math.min(1, 0.38 + 0.62 * Math.pow(snz, 0.52)));

          const scX = frontFacing ? rx : snx;
          const scY = frontFacing ? ry : sny;
          const radSc = Math.hypot(scX, scY);
          const angSc = Math.atan2(scY, scX);
          const radSclera = Math.max(0, Math.min(1, (radSc - irisRadius) / 0.45));
          const uV = 0.5 + Math.cos(angSc) * (0.35 + radSclera * 0.62) * 0.49;
          const vV = 0.5 + Math.sin(angSc) * (0.35 + radSclera * 0.62) * 0.49;
          const veinV = this.sampleTex(this.veinTex, uV, vV);
          const cornerF = Math.max(0, Math.min(1, (radSclera - 0.1) / 0.82));
          const veins = veinV * (0.3 + 0.85 * cornerF);

          lum = Math.max(0, Math.min(1, shade * edgeVig * lidShadow + this.ditherGrid[i]));
          crim = Math.min(1, veins * 1.1 + (1 - lidShadow) * 0.55 + (1 - edgeVig) * 0.55);
        }

        if (frontFacing) {
          const sdx = rx + 0.14;
          const sdy = ry + 0.12;
          const spec = Math.exp(-(sdx * sdx + sdy * sdy) / 0.0055);
          if (spec > 0.08) {
            lum = Math.max(lum, spec * 0.95);
            crim *= 1 - Math.min(1, spec * 1.6);
          }
        }
      } else {
        const dOutY = Math.max(0, upperY - gy, gy - lowerY);
        const dCornerX = Math.max(0, ax - 1) * 1.12;
        const dCornerY = Math.abs(gy - meetY);
        const dLid = ax < 1 ? dOutY : Math.hypot(dCornerX, dCornerY);

        const lashMargin = 1 - 0.88 * Math.exp(-Math.pow(dLid / 0.042, 1.8));
        const lidFoldGlow =
          Math.exp(-Math.pow((dLid - 0.095) / 0.055, 2)) * Math.max(0.25, Math.min(1, 1.35 - ax * 0.45));
        const socketTrough = 1 - 0.42 * Math.exp(-Math.pow((dLid - 0.22) / 0.14, 2));

        const waveA = 0.5 + 0.5 * Math.sin(gy * 14 + gx * 3.5 + elapsed * 1.4);
        const waveB = 0.5 + 0.5 * Math.cos(gx * 9 - gy * 7 - elapsed * 0.9);
        const shimmer = 0.65 + 0.35 * Math.sin(this.bgPhase[i] + elapsed * 2.5);
        const bgTex = (0.38 + 0.44 * waveA * waveB + 0.3 * this.bgNoise[i]) * shimmer;
        lum = (this.bgField[i] * socketTrough * bgTex + lidFoldGlow * 0.52) * lashMargin;
        crim =
          lidFoldGlow > 0.35
            ? gy < this.cornerY
              ? 0.76
              : 0.42
            : waveA * waveB + this.bgNoise[i] * 0.4 > 0.68
              ? 0.28
              : 0.86;
      }

      this.lumBuf[i] = Math.max(0, Math.min(1, lum));
      this.crimBuf[i] = Math.max(0, Math.min(1, crim));
    }

    const ctx = this.offCtx;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, WIN_WIDTH, WIN_HEIGHT);

    const rampMax = ASCII_RAMP.length - 1;
    const toneMax = TONE_CRIMSON.length - 1;

    for (let row = 0; row < GRID_ROWS; row++) {
      let shift = 0;
      if (interference > 0.01) {
        const j = Math.sin(row * 0.85 + elapsed * 48);
        if (Math.abs(j) > 0.72) shift = (j * 8 * interference) | 0;
      }
      const rowOff = row * GRID_COLS;
      const yp = row * CELL_H;
      for (let col = 0; col < GRID_COLS; col++) {
        this.rowTmp[col] = this.lumBuf[rowOff + col];
      }
      for (let col = 0; col < GRID_COLS; col++) {
        const lRaw =
          this.rowTmp[col] * 0.8 +
          this.rowTmp[(col - 1 + GRID_COLS) % GRID_COLS] * 0.1 +
          this.rowTmp[(col + 1) % GRID_COLS] * 0.1;
        const srcCol = ((col - shift) % GRID_COLS + GRID_COLS) % GRID_COLS;
        const idx = rowOff + srcCol;
        const l = Math.min(1, lRaw);
        const ci = (l * rampMax) | 0;
        if (ci <= 1) continue;
        const ki = Math.min(toneMax, (l * toneMax) | 0);
        const isCrim = this.crimBuf[idx] >= 0.48;
        ctx.drawImage((isCrim ? this.atlasCrimson : this.atlasWhite)[ki][ci], col * CELL_W, yp);
      }
    }

    this.bloomCtx.drawImage(this.offCanvas, 0, 0, 260, 185);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.48;
    ctx.drawImage(this.bloomCanvas, 0, 0, WIN_WIDTH, WIN_HEIGHT);
    ctx.globalAlpha = 1;

    const outCtx = targetCanvas.getContext('2d', {alpha: false});
    if (!outCtx) return;
    const cw = targetCanvas.width;
    const ch = targetCanvas.height;
    outCtx.fillStyle = '#000000';
    outCtx.fillRect(0, 0, cw, ch);
    const scale = Math.min(cw / WIN_WIDTH, ch / WIN_HEIGHT);
    const dw = WIN_WIDTH * scale;
    const dh = WIN_HEIGHT * scale;
    outCtx.drawImage(this.offCanvas, (cw - dw) * 0.5, (ch - dh) * 0.5, dw, dh);
  }
}
