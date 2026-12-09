"""
Eye - Crimson :: 3D Spherical Ink ASCII (10,952 glyphs)
Real-time tilted almond eye rendered in a 148x74 monochrome/crimson ASCII grid
with anatomical eyelid rim definition, deep orbital socket shading, dense CRT-style
matrix background, and spring-damped Axis & Movement gaze physics.

Runs windowed (1036x740) by default.
Controls:
  Mouse Move : Follow cursor with natural saccadic overshoot (~1.5%)
  Left Click : Look at cursor + manual blink
  G          : Trigger glitch interference burst
  Space      : Pause / resume animation
  F / F11    : Toggle windowed / fullscreen mode
  Esc / Q    : Quit
"""

from contextlib import contextmanager
from dataclasses import dataclass
import ctypes
import math
import random
import sys
import time
import numpy as np
import pygame


# ---------------------------------------------------------------------------
# Window and ASCII Grid Configuration (148x74 = 1036x740 Windowed Default)
# ---------------------------------------------------------------------------
TITLE = "Eye - Crimson"
GRID_COLS = 148
GRID_ROWS = 74
CELL_W = 7
CELL_H = 10

WIN_WIDTH = GRID_COLS * CELL_W    # 1036 px
WIN_HEIGHT = GRID_ROWS * CELL_H   # 740 px
TARGET_FPS = 60
FRAME_INTERVAL = 1.0 / TARGET_FPS

ASCII_RAMP = " .'`^,:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$"

TONE_CRIMSON = [
    (52, 6, 10),
    (106, 10, 16),
    (160, 16, 24),
    (214, 28, 36),
    (246, 52, 56),
    (255, 114, 108),
]

TONE_WHITE = [
    (58, 52, 54),
    (110, 102, 104),
    (164, 156, 158),
    (210, 202, 204),
    (240, 234, 236),
    (255, 250, 252),
]


# ---------------------------------------------------------------------------
# High-Resolution Frame Timer & Global Windows Cursor Tracking
# ---------------------------------------------------------------------------
@contextmanager
def frame_waiter():
    if sys.platform != "win32" or sys.version_info >= (3, 11):
        yield time.sleep
        return
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    create = kernel.CreateWaitableTimerExW
    create.argtypes = (ctypes.c_void_p, ctypes.c_wchar_p, ctypes.c_uint32, ctypes.c_uint32)
    create.restype = ctypes.c_void_p
    handle = create(None, None, 2, 0x100002)
    if not handle:
        yield time.sleep
        return
    timer = ctypes.c_void_p(handle)

    def wait(seconds):
        due = ctypes.c_int64(-max(1, round(seconds * 10_000_000)))
        if kernel.SetWaitableTimer(timer, ctypes.byref(due), 0, None, None, False):
            kernel.WaitForSingleObject(timer, 0xFFFFFFFF)
        else:
            time.sleep(seconds)

    try:
        yield wait
    finally:
        kernel.CloseHandle(timer)


class _POINT(ctypes.Structure):
    _fields_ = [("x", ctypes.c_long), ("y", ctypes.c_long)]


def get_global_cursor_pos():
    if sys.platform != "win32":
        return None
    try:
        pt = _POINT()
        if ctypes.windll.user32.GetCursorPos(ctypes.byref(pt)):
            return int(pt.x), int(pt.y)
    except Exception:
        pass
    return None


def get_desktop_size():
    if sys.platform == "win32":
        try:
            u32 = ctypes.windll.user32
            return max(1, int(u32.GetSystemMetrics(0))), max(1, int(u32.GetSystemMetrics(1)))
        except Exception:
            pass
    info = pygame.display.Info()
    return max(1, info.current_w), max(1, info.current_h)


# ---------------------------------------------------------------------------
# Gaze, Saccade, Blink, and Pupil Physics (Axis & Movement)
# ---------------------------------------------------------------------------
@dataclass
class Axis:
    value: float
    speed: float = 0.0

    def follow(self, target, rate, dt):
        delta = self.value - target
        impulse = self.speed + rate * delta
        decay = math.exp(-rate * dt)
        self.value = target + (delta + impulse * dt) * decay
        self.speed = (self.speed - rate * impulse * dt) * decay

    def track(self, target, rate, dt):
        decay_rate = 0.80 * rate
        frequency = 0.60 * rate
        decay = math.exp(-decay_rate * dt)
        cosine = math.cos(frequency * dt)
        sine_term = math.sin(frequency * dt) / frequency
        offset = self.value - target
        self.value = target + decay * (offset * cosine + (self.speed + decay_rate * offset) * sine_term)
        self.speed = decay * (self.speed * cosine - (decay_rate * self.speed + rate * rate * offset) * sine_term)
        if abs(self.value) > 1.0:
            self.value = math.copysign(1.0, self.value)
            if self.speed * self.value > 0.0:
                self.speed = 0.0


class Movement:
    def __init__(self):
        self.x = Axis(-0.14)
        self.y = Axis(-0.04)
        self.pupil = Axis(0.96)
        self.elapsed = 0.0
        self.gaze = (self.x.value, self.y.value)
        self.next_fixation = 1.1
        self.pointer = self.gaze
        self.last_move = -math.inf
        self.attention = 0.0
        self.closure = 0.0
        self.last_blink = -math.inf
        self.next_blink = random.uniform(2.4, 4.0)
        self.closing = 0.09
        self.hold = 0.03
        self.opening = 0.20
        self.depth = 1.0
        self.queued = False
        self.burst_at = -math.inf
        self.gain = 1.0

    def look(self, x, y):
        self.pointer = (max(-1.0, min(1.0, x)), max(-1.0, min(1.0, y)))
        self.last_move = self.elapsed

    def blink(self, manual=False):
        if self.elapsed - self.last_blink < self.closing + self.hold + self.opening:
            self.queued |= manual
            return
        self.queued = False
        self.last_blink = self.elapsed
        self.closing = random.uniform(0.075, 0.105)
        self.hold = random.uniform(0.021, 0.041)
        self.opening = random.uniform(0.155, 0.24)
        self.depth = 1.0 if manual or random.random() > 0.14 else random.uniform(0.76, 0.92)
        self.next_blink = self.elapsed + (
            random.uniform(0.54, 0.72) if random.random() < 0.11 else random.uniform(2.7, 6.6)
        )

    def burst(self, gain=1.0):
        self.burst_at = self.elapsed
        self.gain = gain

    @property
    def interference(self):
        age = self.elapsed - self.burst_at
        if age >= 0.85:
            return 0.0
        envelope = min(1.0, 0.72 + age * 6.0) * min(1.0, (0.85 - age) / 0.38)
        return self.gain * envelope * (0.86 + 0.14 * math.cos(age * 19.0))

    def update(self, dt):
        self.elapsed += dt
        t = self.elapsed

        if t >= self.next_fixation:
            if random.random() < 0.45:
                self.gaze = (
                    max(-0.8, min(0.8, self.gaze[0] + random.uniform(-0.08, 0.08))),
                    max(-0.65, min(0.65, self.gaze[1] + random.uniform(-0.055, 0.055))),
                )
            else:
                self.gaze = (
                    random.triangular(-0.92, 0.92, 0.0),
                    random.triangular(-0.57, 0.57, 0.0),
                )
            self.next_fixation = t + random.uniform(0.48, 2.65)

        if self.queued or t >= self.next_blink:
            self.blink(self.queued)

        tracking = (t - self.last_move) < 3.0
        self.attention += (float(tracking) - self.attention) * -math.expm1(-dt * (23.0 if tracking else 1.45))
        a = self.attention

        idle_x = self.gaze[0] + 0.009 * math.sin(t * 1.8) + 0.004 * math.sin(t * 4.7)
        idle_y = self.gaze[1] + 0.007 * math.sin(t * 1.17 + 2.1) + 0.003 * math.sin(t * 3.6)
        px, py = self.pointer

        if tracking:
            rest = 1.0 - math.exp(-6.0 * max(0.0, t - self.last_move - 0.14))
            dx = 0.0055 * math.sin(2.3 * t + 0.7) + 0.0025 * math.sin(5.1 * t)
            dy = 0.0048 * math.sin(1.7 * t + 1.9) + 0.0028 * math.sin(4.3 * t + 0.3)
            px += dx * rest * (1.0 - abs(px))
            py += dy * rest * (1.0 - abs(py))
            self.x.track(idle_x * (1.0 - a) + px * a, 24.0 + 6.0 * a, dt)
            self.y.track(idle_y * (1.0 - a) + py * a, 23.0 + 7.0 * a, dt)
        else:
            self.x.follow(idle_x * (1.0 - a) + px * a, 24.0 + 6.0 * a, dt)
            self.y.follow(idle_y * (1.0 - a) + py * a, 23.0 + 7.0 * a, dt)

        age = t - self.last_blink
        if age < self.closing:
            lid = age / self.closing
        else:
            lid = max(0.0, min(1.0, 1.0 - (age - self.closing - self.hold) / self.opening))
        rest_lid = 0.014 + 0.065 * max(0.0, self.y.value) + 0.009 * math.sin(t * 1.05)
        self.closure = rest_lid + (1.0 - rest_lid) * self.depth * lid * lid * (3.0 - 2.0 * lid)

        pulse = 0.045 * math.sin(1.22 * t) + 0.021 * math.sin(2.06 * t + 1.4)
        reflex = 0.09 * math.sin(math.pi * age / 1.1) if age < 1.1 else 0.0
        self.pupil.follow(0.96 - 0.10 * a + pulse - reflex, 5.4, dt)

        if math.hypot(self.x.speed, self.y.speed) > 2.8 and self.elapsed - self.burst_at > 1.9:
            self.burst(0.95)


# ---------------------------------------------------------------------------
# 3D Spherical Ink Eye Renderer with Crisp Almond Rim & Orbital Socket
# ---------------------------------------------------------------------------
def build_glyph_atlas():
    pygame.font.init()
    font = None
    for name in ("Consolas", "Cascadia Mono", "Courier New", "DejaVu Sans Mono"):
        matched = pygame.font.match_font(name)
        if matched:
            font = pygame.font.Font(matched, 10)
            font.set_bold(True)
            break
    if font is None:
        font = pygame.font.SysFont(None, 11, bold=True)

    atlas = {"crimson": [], "white": []}
    for key, palette in (("crimson", TONE_CRIMSON), ("white", TONE_WHITE)):
        for col in palette:
            row = []
            for ch in ASCII_RAMP:
                surf = pygame.Surface((CELL_W, CELL_H)).convert()
                surf.fill((0, 0, 0))
                if ch != " ":
                    glyph = font.render(ch, True, col)
                    gx = (CELL_W - glyph.get_width()) // 2
                    gy = (CELL_H - glyph.get_height()) // 2
                    surf.blit(glyph, (gx, gy))
                row.append(surf)
            atlas[key].append(row)
    return atlas


class CrimsonGlobeRenderer:
    def __init__(self, cols=GRID_COLS, rows=GRID_ROWS):
        self.cols = cols
        self.rows = rows
        self.rng = np.random.default_rng(2026)

        aspect = (cols * CELL_W) / (rows * CELL_H)
        xs = np.linspace(-aspect, aspect, cols, dtype=np.float32)
        ys = np.linspace(-1.0, 1.0, rows, dtype=np.float32)
        gx_raw, gy_raw = np.meshgrid(xs, ys)

        # Tilted almond orientation (~ -9 deg) matching reference camera angle
        tilt = -0.155
        ct, st = math.cos(tilt), math.sin(tilt)
        self.gx = gx_raw * ct - gy_raw * st
        self.gy = gx_raw * st + gy_raw * ct + 0.02

        # Spherical gaze coordinates for iris/pupil rotation
        self.eye_radius = 0.86
        self.nx = self.gx / self.eye_radius
        self.ny = (self.gy - 0.02) / self.eye_radius
        r2 = self.nx ** 2 + self.ny ** 2
        self.sphere_mask = r2 <= 1.0
        self.nz = np.sqrt(np.clip(1.0 - r2, 0.0, 1.0))

        # Elliptical sclera dome extending cleanly into the inner/outer eye corners
        sclera_r2 = (self.gx / 1.15) ** 2 + ((self.gy - 0.02) / 0.80) ** 2
        self.sclera_mask = sclera_r2 <= 1.0
        self.sclera_nz = np.sqrt(np.clip(1.0 - sclera_r2, 0.0, 1.0))

        self._build_procedural_textures()

        # Pointed anatomical almond eyelid arches converging cleanly at |x_eye| == 1
        x_eye = self.gx / 1.12
        self.x_eye = x_eye
        self.abs_x = np.abs(x_eye)
        u_clamped = np.clip(x_eye, -1.0, 1.0)
        span = np.clip(1.0 - u_clamped ** 2, 0.0, 1.0)
        arch_top = (span ** 0.82) * (1.0 - 0.14 * u_clamped)
        arch_bot = (span ** 0.90) * (1.0 + 0.10 * u_clamped)
        self.corner_y = np.float32(0.02)
        self.upper_rest = self.corner_y - 0.60 * arch_top
        self.lower_rest = self.corner_y + 0.54 * arch_bot

        # Dense shimmering matrix background & soft orbital vignette
        self.bg_noise = self.rng.random((rows, cols)).astype(np.float32)
        self.bg_phase = self.rng.uniform(0.0, 2.0 * np.pi, (rows, cols)).astype(np.float32)
        self.dither_grid = (((np.arange(rows)[:, None] + np.arange(cols)[None, :]) & 1) * 0.06 - 0.03).astype(np.float32)

        r_socket = np.hypot(self.gx * 0.82, (self.gy + 0.02) * 1.42)
        socket_shadow = 0.42 + 0.58 * (1.0 - np.exp(-((r_socket / 0.92) ** 2.4)))
        outer_glow = np.clip(0.46 + 0.68 * (np.hypot(gx_raw * 0.65, gy_raw) ** 1.05), 0.0, 1.18)
        self.bg_field = socket_shadow * outer_glow

    def _build_procedural_textures(self):
        tex_sz = 320
        yy, xx = np.mgrid[0:tex_sz, 0:tex_sz].astype(np.float32)
        u = (xx / (tex_sz - 1)) * 2.0 - 1.0
        v = (yy / (tex_sz - 1)) * 2.0 - 1.0
        rad = np.hypot(u, v)
        ang = np.arctan2(v, u)

        warp = 0.24 * np.sin(ang * 7.0 + rad * 5.0) + 0.14 * np.cos(ang * 13.0 - rad * 9.0)
        ang_w = ang + warp
        flame = (
            0.52 * np.sin(ang_w * 11.0 + rad * 4.5)
            + 0.36 * np.cos(ang_w * 23.0 - rad * 8.0)
            + 0.28 * np.sin(ang_w * 41.0 + np.cos(ang_w * 5.0) * 2.4)
            + 0.16 * np.cos(ang_w * 79.0 + rad * 16.0)
        )
        iris_white = np.clip(0.56 + flame * 0.78, 0.0, 1.0) ** 1.12
        limbal = np.clip((rad - 0.82) / 0.18, 0.0, 1.0)
        inner_flare = np.exp(-((rad - 0.32) / 0.16) ** 2) * 0.25
        iris_white = np.clip((iris_white + inner_flare) * (1.0 - 0.86 * (limbal ** 1.3)), 0.0, 1.0)

        v_warp = 0.22 * np.sin(rad * 14.0 + ang * 3.0) + 0.14 * np.cos(rad * 22.0 - ang * 5.0)
        v1 = np.abs(np.sin((ang + v_warp) * 9.0 + np.sin(rad * 12.0) * 0.8))
        v2 = np.abs(np.sin((ang - v_warp * 1.3) * 19.0 + rad * 6.0))
        vein_map = np.clip(np.exp(-(v1 / 0.11) ** 2) + np.exp(-(v2 / 0.09) ** 2) * 0.65, 0.0, 1.0)

        self.iris_tex = iris_white.astype(np.float32)
        self.vein_tex = vein_map.astype(np.float32)
        self.tex_sz = tex_sz

    def _sample_tex(self, tex, u, v):
        tx = np.clip(u * (self.tex_sz - 1), 0, self.tex_sz - 1.001)
        ty = np.clip(v * (self.tex_sz - 1), 0, self.tex_sz - 1.001)
        x0 = tx.astype(np.int32)
        y0 = ty.astype(np.int32)
        fx = tx - x0
        fy = ty - y0
        return (
            (tex[y0, x0] * (1 - fx) + tex[y0, x0 + 1] * fx) * (1 - fy)
            + (tex[y0 + 1, x0] * (1 - fx) + tex[y0 + 1, x0 + 1] * fx) * fy
        )

    def render(self, gaze_x, gaze_y, pupil_scale, closure, elapsed, interference=0.0):
        yaw = gaze_x * 0.64
        pitch = gaze_y * 0.44
        lid_open = max(0.02, 1.0 - closure)

        nx, ny, nz = self.nx, self.ny, self.nz
        cy, sy = math.cos(yaw), math.sin(yaw)
        cp, sp = math.cos(pitch), math.sin(pitch)

        rx = nx * cy - nz * sy
        rz1 = nx * sy + nz * cy
        ry = ny * cp + rz1 * sp
        rz = -ny * sp + rz1 * cp

        front_facing = self.sphere_mask & (rz > 0.0)
        rad = np.hypot(rx, ry)
        ang = np.arctan2(ry, rx)

        iris_radius = 0.59
        pupil_radius = 0.27 * pupil_scale

        in_iris = front_facing & (rad <= iris_radius) & (rad >= pupil_radius)
        in_pupil = front_facing & (rad < pupil_radius)
        in_sclera = self.sclera_mask & (~(in_iris | in_pupil))

        norm_iris_r = np.clip((rad - pupil_radius) / max(0.05, iris_radius - pupil_radius), 0.0, 1.0)
        rad_warped = np.clip(0.22 + norm_iris_r * 0.78, 0.0, 1.0)
        u_iris = 0.5 + np.cos(ang) * rad_warped * 0.49
        v_iris = 0.5 + np.sin(ang) * rad_warped * 0.49
        iris_white_val = self._sample_tex(self.iris_tex, u_iris, v_iris)

        # Sample sclera veins continuously across the full almond corners
        sc_x = np.where(front_facing, rx, self.gx / 1.15)
        sc_y = np.where(front_facing, ry, (self.gy - 0.02) / 0.80)
        rad_sc = np.hypot(sc_x, sc_y)
        ang_sc = np.arctan2(sc_y, sc_x)
        rad_sclera = np.clip((rad_sc - iris_radius) / 0.45, 0.0, 1.0)
        u_vein = 0.5 + np.cos(ang_sc) * (0.35 + rad_sclera * 0.62) * 0.49
        v_vein = 0.5 + np.sin(ang_sc) * (0.35 + rad_sclera * 0.62) * 0.49
        vein_val = self._sample_tex(self.vein_tex, u_vein, v_vein)
        veins = vein_val * (0.30 + 0.85 * np.clip((rad_sclera - 0.10) / 0.82, 0.0, 1.0))

        lx, ly, lz = -0.22, 0.30, 0.92
        snx = self.gx / 1.15
        sny = (self.gy - 0.02) / 0.80
        snz = self.sclera_nz
        diffuse = np.clip(snx * lx + sny * ly + snz * lz, 0.0, 1.0)
        sphere_shade = 0.34 + 0.66 * (diffuse ** 0.75)
        edge_vignette = np.clip(0.38 + 0.62 * (snz ** 0.52), 0.0, 1.0)

        spec_dist2 = (rx + 0.14) ** 2 + (ry + 0.12) ** 2
        specular = np.exp(-spec_dist2 / 0.0055) * front_facing

        # Pointed almond eyelids converging cleanly at meet_y
        meet_y = self.corner_y + 0.08 * (1.0 - np.clip(self.abs_x, 0.0, 1.0) ** 1.6) + 0.02 * gaze_y
        upper_y = self.upper_rest * lid_open + meet_y * (1.0 - lid_open)
        lower_y = self.lower_rest * lid_open + meet_y * (1.0 - lid_open)
        in_opening = (self.abs_x < 1.0) & (self.gy >= upper_y) & (self.gy <= lower_y)

        # Controlled upper-lid cast shadow + bright lower waterline so eye edge reads clearly
        lid_dist_top = np.clip((self.gy - upper_y) / 0.18, 0.0, 1.0)
        lid_dist_bot = np.clip((lower_y - self.gy) / 0.08, 0.0, 1.0)
        lid_shadow = np.minimum(0.32 + 0.68 * (lid_dist_top ** 0.82), 0.70 + 0.30 * (lid_dist_bot ** 0.55))

        # Exact distance outside the almond opening for crisp lash margin + eyelid crease rim
        d_out_y = np.maximum(upper_y - self.gy, self.gy - lower_y)
        d_out_y = np.maximum(d_out_y, 0.0)
        d_corner_x = np.maximum(self.abs_x - 1.0, 0.0) * 1.12
        d_corner_y = np.abs(self.gy - meet_y)
        d_lid = np.where(self.abs_x < 1.0, d_out_y, np.hypot(d_corner_x, d_corner_y))

        # Tight dark lash-line border + glowing crimson/bone eyelid fold around the eye
        lash_margin = 1.0 - 0.88 * np.exp(-((d_lid / 0.042) ** 1.8))
        lid_fold_glow = np.exp(-(((d_lid - 0.095) / 0.055) ** 2)) * np.clip(1.35 - self.abs_x * 0.45, 0.25, 1.0)
        socket_trough = 1.0 - 0.42 * np.exp(-(((d_lid - 0.22) / 0.14) ** 2))

        lum = np.zeros((self.rows, self.cols), dtype=np.float32)
        crimson_w = np.zeros((self.rows, self.cols), dtype=np.float32)

        # Sclera & inner/outer caruncle corners
        sclera_final = np.where(
            in_sclera & in_opening,
            np.clip(sphere_shade * edge_vignette * lid_shadow + self.dither_grid, 0.0, 1.0),
            0.0,
        )
        lum += sclera_final
        crimson_w = np.where(
            in_sclera & in_opening,
            np.clip(veins * 1.10 + (1.0 - lid_shadow) * 0.55 + (1.0 - edge_vignette) * 0.55, 0.0, 1.0),
            crimson_w,
        )

        # Iris
        is_iris_open = in_iris & in_opening
        iris_lum = (0.30 + 0.70 * iris_white_val) * (0.42 + 0.58 * lid_shadow)
        lum = np.where(is_iris_open, np.clip(iris_lum + self.dither_grid * 0.65, 0.0, 1.0), lum)
        crimson_w = np.where(is_iris_open, np.clip(1.24 - iris_white_val * 0.92, 0.08, 1.0), crimson_w)

        # Pupil
        is_pupil_open = in_pupil & in_opening
        lum = np.where(is_pupil_open, 0.0, lum)
        crimson_w = np.where(is_pupil_open, 0.0, crimson_w)

        # Specular catchlight
        spec_mask = in_opening & (specular > 0.08)
        lum = np.where(spec_mask, np.maximum(lum, specular * 0.95), lum)
        crimson_w = np.where(spec_mask, crimson_w * (1.0 - np.clip(specular * 1.6, 0.0, 1.0)), crimson_w)

        # Eyelid rim + dense matrix background
        outside = ~in_opening
        wave_a = 0.5 + 0.5 * np.sin(self.gy * 14.0 + self.gx * 3.5 + elapsed * 1.4)
        wave_b = 0.5 + 0.5 * np.cos(self.gx * 9.0 - self.gy * 7.0 - elapsed * 0.9)
        shimmer = 0.65 + 0.35 * np.sin(self.bg_phase + elapsed * 2.5)
        bg_texture = (0.38 + 0.44 * wave_a * wave_b + 0.30 * self.bg_noise) * shimmer
        bg_lum = (self.bg_field * socket_trough * bg_texture + lid_fold_glow * 0.52) * lash_margin

        lum = np.where(outside, bg_lum, lum)
        bg_crim = np.where(
            lid_fold_glow > 0.35,
            np.where(self.gy < self.corner_y, 0.76, 0.42),
            np.where((wave_a * wave_b + self.bg_noise * 0.4) > 0.68, 0.28, 0.86),
        )
        crimson_w = np.where(outside, bg_crim, crimson_w)

        # Horizontal CRT scanline smoothing
        lum = lum * 0.80 + np.roll(lum, 1, axis=1) * 0.10 + np.roll(lum, -1, axis=1) * 0.10

        # Velocity/manual glitch interference
        if interference > 0.01:
            row_jitter = np.sin(np.arange(self.rows) * 0.85 + elapsed * 48.0)
            for r_idx in range(self.rows):
                if abs(row_jitter[r_idx]) > 0.72:
                    shift = int(row_jitter[r_idx] * 8.0 * interference)
                    lum[r_idx] = np.roll(lum[r_idx], shift)
                    crimson_w[r_idx] = np.roll(crimson_w[r_idx], shift)

        return np.clip(lum, 0.0, 1.0), np.clip(crimson_w, 0.0, 1.0)


# ---------------------------------------------------------------------------
# Windowed Desktop Loop (60 FPS)
# ---------------------------------------------------------------------------
def create_display(fullscreen):
    if fullscreen:
        flags = pygame.FULLSCREEN | pygame.SCALED | pygame.DOUBLEBUF
        try:
            return pygame.display.set_mode((WIN_WIDTH, WIN_HEIGHT), flags)
        except pygame.error:
            return pygame.display.set_mode((WIN_WIDTH, WIN_HEIGHT), pygame.FULLSCREEN | pygame.DOUBLEBUF)
    flags = pygame.RESIZABLE | pygame.DOUBLEBUF
    return pygame.display.set_mode((WIN_WIDTH, WIN_HEIGHT), flags)


def play(wait):
    pygame.init()
    pygame.display.set_caption(TITLE)

    fullscreen = "--fullscreen" in sys.argv
    screen = create_display(fullscreen)
    desk_w, desk_h = get_desktop_size()

    atlas = build_glyph_atlas()
    globe = CrimsonGlobeRenderer(GRID_COLS, GRID_ROWS)
    motion = Movement()
    canvas_surf = pygame.Surface((WIN_WIDTH, WIN_HEIGHT)).convert()

    print(f"[ENGINE] {TITLE} :: 3D Spherical Ink ASCII ({GRID_COLS * GRID_ROWS:,} glyphs)")
    print(f"[SHADER] Almond Rim + Orbital Socket + 3-Tone Ramp | {TARGET_FPS:.1f} FPS | Cursor Hook: ON")
    print("Eye - Crimson   G: glitch   Space: pause   Click: blink   F11: fullscreen   Esc: close", flush=True)

    paused = False
    running = True
    last_global_mouse = get_global_cursor_pos()
    ramp_max = len(ASCII_RAMP) - 1
    tone_levels = len(TONE_CRIMSON) - 1

    previous = time.perf_counter()
    deadline = previous

    try:
        while running:
            for event in pygame.event.get():
                if event.type == pygame.QUIT:
                    running = False
                elif event.type == pygame.KEYDOWN:
                    if event.key in (pygame.K_ESCAPE, pygame.K_q):
                        running = False
                    elif event.key == pygame.K_SPACE:
                        paused = not paused
                    elif not paused and event.key == pygame.K_g:
                        motion.burst()
                    elif event.key in (pygame.K_f, pygame.K_F11):
                        fullscreen = not fullscreen
                        screen = create_display(fullscreen)
                elif not paused and event.type == pygame.MOUSEMOTION:
                    ww, wh = screen.get_size()
                    motion.look(2.0 * event.pos[0] / max(1, ww) - 1.0, 2.0 * event.pos[1] / max(1, wh) - 1.0)
                elif not paused and event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:
                    ww, wh = screen.get_size()
                    motion.look(2.0 * event.pos[0] / max(1, ww) - 1.0, 2.0 * event.pos[1] / max(1, wh) - 1.0)
                    motion.blink(manual=True)

            if not paused:
                g_mouse = get_global_cursor_pos()
                if g_mouse is not None and g_mouse != last_global_mouse:
                    last_global_mouse = g_mouse
                    motion.look(2.0 * g_mouse[0] / desk_w - 1.0, 2.0 * g_mouse[1] / desk_h - 1.0)

            now = time.perf_counter()
            if not paused:
                motion.update(min(now - previous, 0.075))
                lum, crimson_w = globe.render(
                    motion.x.value,
                    motion.y.value,
                    motion.pupil.value,
                    motion.closure,
                    motion.elapsed,
                    motion.interference,
                )

                char_idx = (lum * ramp_max).astype(np.int32)
                tone_idx = np.clip((lum * tone_levels).astype(np.int32), 0, tone_levels)
                is_crimson = crimson_w >= 0.48

                canvas_surf.fill((0, 0, 0))
                ys, xs = np.where(char_idx > 1)
                c_vals = char_idx[ys, xs].tolist()
                k_vals = tone_idx[ys, xs].tolist()
                cr_flags = is_crimson[ys, xs].tolist()
                px_list = (xs * CELL_W).tolist()
                py_list = (ys * CELL_H).tolist()

                atlas_cr = atlas["crimson"]
                atlas_wh = atlas["white"]
                blits = [
                    ((atlas_cr[k][c] if is_cr else atlas_wh[k][c]), (px, py))
                    for px, py, c, k, is_cr in zip(px_list, py_list, c_vals, k_vals, cr_flags)
                ]
                canvas_surf.blits(blits, doreturn=False)

                bloom = pygame.transform.smoothscale(canvas_surf, (260, 185))
                bloom.fill((145, 96, 96), special_flags=pygame.BLEND_RGB_MULT)
                canvas_surf.blit(
                    pygame.transform.smoothscale(bloom, (WIN_WIDTH, WIN_HEIGHT)),
                    (0, 0),
                    special_flags=pygame.BLEND_RGB_ADD,
                )

                win_w, win_h = screen.get_size()
                if (win_w, win_h) == (WIN_WIDTH, WIN_HEIGHT):
                    screen.blit(canvas_surf, (0, 0))
                else:
                    pygame.transform.smoothscale(canvas_surf, (win_w, win_h), screen)

                pygame.display.flip()

            previous = now
            deadline = max(deadline + FRAME_INTERVAL, time.perf_counter())
            remaining = deadline - time.perf_counter()
            if remaining > 0.0:
                wait(remaining)
    finally:
        pygame.quit()


def run():
    with frame_waiter() as wait:
        play(wait)


if __name__ == "__main__":
    run()
