> Crimson Eye - a real-time 3D spherical ASCII eye.
> 148x74 crimson-and-bone character grid.
> Spring-damped gaze tracking physics.
> Anatomical eyelid shading and blinking.
> CRT-style ASCII bloom effects.
> 60fps desktop app built with pygame-ce.
> Interactive React/TypeScript Canvas port.
> Windows cursor tracking and glitch effects.

# Eye - Crimson

Real-time **3D Spherical Ink ASCII Eye** rendered across a `148 × 74` (`10,952` glyphs) crimson-and-bone character grid with spring-damped gaze physics, anatomical eyelid shading, and CRT-style ASCII bloom.

Includes both:
- **`crimson_eye.py`** — Standalone 60 FPS desktop window (`1036 × 740`) built with `pygame-ce` and `numpy` (with global Windows cursor tracking).
- **Web Preview** — Matching interactive HTML5 Canvas port built with React, TypeScript, and Vite.

## Features

- **Tilted Almond Geometry**: Anatomical upper/lower eyelid curvature (`~ -9°` slant), full sclera corner coverage, tight dark lash margin, and defined orbital socket contour.
- **Procedural 3D Eyeball Shader**: Domain-warped radial flame iris texture, branching scleral vasculature, asymmetric cast lid shadow, and specular catchlight.
- **Spring-Damped Gaze Physics (`Axis` & `Movement`)**: Underdamped cursor tracking (~1.5% saccadic overshoot), fixational micro-drift, natural asymmetric blinks, post-blink pupil reflex, and velocity-triggered interference glitches.
- **Desktop Windowed Mode**: Launches cleanly as a `1036 × 740` resizable window (`--fullscreen` or `F11` optional).

## Running the Python Desktop App

> **Note for Python 3.13 / 3.14 on Windows:** Use `pygame-ce` (Community Edition) instead of legacy `pygame` for prebuilt wheels.

```bash
pip install -r requirements.txt
python crimson_eye.py
```

On Windows with the `py` launcher:

```powershell
py -m pip install -r requirements.txt
py crimson_eye.py
```

Optional fullscreen launch:

```bash
python crimson_eye.py --fullscreen
```

### Controls

| Input | Action |
| --- | --- |
| **Mouse Move** | Track cursor (global desktop tracking on Windows) |
| **Left Click** | Look at cursor and trigger manual blink |
| **`G`** | Trigger horizontal interference glitch burst |
| **`Space`** | Pause / resume simulation |
| **`F` / `F11`** | Toggle windowed / fullscreen mode |
| **`Esc` / `Q`** | Close application |

## Running the Web Preview

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```
