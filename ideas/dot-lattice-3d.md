# Dot Lattice 3D

Future shader/preset idea based on visual reference (infinity mirror LED installation).

## Visual Description

A uniform grid of bright point-lights viewed through a 3D perspective projection on a black background. The dots form an infinite-feeling lattice that recedes into depth. Individual dots **twinkle** — their brightness oscillates over time following wave interference patterns. The constructive and destructive interference nodes form emergent geometric shapes (circles, diamonds, radial mandalas), similar to **Cymatics** — the visible patterns produced by vibrating surfaces.

## Breakdown

### 1. 3D Dot Grid (generator)

- Regular 2D grid of dots, but with a **perspective tilt** applied to the UV space so it reads as a receding 3D plane or volume.
- Each dot is a small bright circle (smoothstep falloff from cell center).
- Dot **size and brightness decrease with distance** from the virtual camera / center, simulating depth attenuation.
- Grid spacing is uniform before projection — the perspective warp handles the foreshortening.

### 2. Perspective Projection

Two possible approaches:

- **Raymarching:** Cast rays into a 3D scene with a repeating dot lattice (using `mod` on 3D coordinates). More expensive but enables true volumetric depth and rotation.
- **UV perspective warp:** Cheaper — apply a perspective divide to 2D grid UVs. Something like dividing by a linear depth term: `uv_proj = uv / (1.0 + depth * uv.y)`. Simpler but limited to a single plane.

Raymarching is the better fit since the reference shows dots at multiple depth layers (not just a single tilted plane).

### 3. Cymatic Twinkling (key feature)

The geometric shapes visible in the reference are **not** wireframe SDFs — they are **emergent interference patterns** from overlapping wave functions modulating each dot's brightness. Like Cymatics, where vibration frequency determines the nodal pattern on a surface.

**Approach — standing wave interference:**

- For each dot at grid position `(gx, gy)`, compute its brightness as the sum of multiple circular/planar wave functions:
  ```glsl
  float wave1 = sin(length(gridPos - center1) * freq1 - t * speed1);
  float wave2 = sin(length(gridPos - center2) * freq2 - t * speed2);
  float wave3 = sin(dot(gridPos, dir3) * freq3 - t * speed3);  // planar wave
  float interference = (wave1 + wave2 + wave3) / 3.0;
  ```
- Where waves constructively interfere (`interference > threshold`), dots are bright. Where they cancel, dots go dark.
- The **nodal lines** (where interference ~ 0) form the geometric Cymatic shapes — circles, diamonds, radial spokes, hexagonal patterns.
- Different **frequency ratios** between the wave sources produce different pattern families:
  - Equal frequencies from 2 point sources → concentric interference rings
  - Radial + planar waves → diamond/square lattice patterns
  - 3+ sources at harmonic ratios → complex mandala geometries
- Slowly **drifting wave centers** and **evolving frequencies** make the patterns morph and breathe over time.

**Per-dot phase offset for twinkle:**

- Add a small random phase offset per dot (via hash of grid cell index) so individual dots don't all pulse in perfect sync — gives a natural, shimmering quality on top of the macro pattern.
  ```glsl
  float phase = hash(gridIndex) * 6.28;
  float twinkle = 0.8 + 0.2 * sin(t * twinkleSpeed + phase);
  dotBrightness *= twinkle * interference;
  ```

### 4. Depth Falloff

- Exponential or inverse-square brightness falloff with distance from camera.
- Creates the natural fade where distant dots become dim specks.
- Combined with a strong radial **vignette** that fades edges to black.

### 5. Color

- Primary: monochrome white/cool-white dots on black.
- Accent: sparse warm/red dots scattered randomly (hash function flags ~1% of dots as red).
- Subtle dark teal/cyan ambient tint in the background (not pure black — more like `#0a1a1a`).

## Suggested Parameters

| Parameter       | Type  | Default | Range     | Description                                        |
|-----------------|-------|---------|-----------|-----------------------------------------------------|
| gridDensity     | float | 20.0    | 5-50      | Number of dots per unit                             |
| perspective     | float | 0.5     | 0-1       | Strength of perspective tilt                        |
| dotSize         | float | 0.03    | 0.01-0.1  | Base dot radius                                     |
| depthLayers     | int   | 8       | 1-16      | Number of depth layers (if marching)                |
| waveCount       | int   | 3       | 2-5       | Number of interfering wave sources                  |
| waveFreq        | float | 8.0     | 2-30      | Base frequency of interference waves                |
| waveSpeed       | float | 0.3     | 0-2       | Speed of wave propagation                           |
| morphSpeed      | float | 0.05    | 0-0.5     | How fast wave centers drift (pattern morphing)      |
| twinkleSpeed    | float | 2.0     | 0-8       | Per-dot random shimmer speed                        |
| twinkleAmount   | float | 0.2     | 0-0.5     | Strength of per-dot random phase variation          |
| threshold       | float | 0.0     | -0.5-0.5  | Interference cutoff (higher = sparser bright dots)  |
| accentAmount    | float | 0.01    | 0-0.05    | Probability of accent-colored dots                  |
| accentColor     | color | #ff2020 | -         | Color for accent dots                               |
| falloff         | float | 1.5     | 0.5-4     | Depth brightness falloff exponent                   |

## Implementation Notes

- This would be a **generator** effect block (category: `generator`).
- Requires `hash` utility (already available) for dot randomization, accent selection, and per-dot phase.
- Raymarching loop should be kept short (8-12 steps max) for performance on integrated GPUs.
- The Cymatic interference is the core visual identity — without it, it's just a static dot grid.
- Wave source positions can orbit slowly using `sin(t * morphSpeed)` / `cos(t * morphSpeed)` to evolve the pattern.
- Good candidate for combining with existing post effects: `vignette`, `film-grain`, `chromatic-aberration`.

## Preset Idea

```
name: "Lattice"
effects: [dot-lattice-3d, vignette, film-grain]
colors: ['#0a0a0f', '#e0e8ff']
```

## Reference

Source image: infinity mirror LED installation, CleanShot 2026-02-27.
Key quality: dots twinkle in standing wave interference patterns, forming emergent geometric/Cymatic shapes that morph over time.
