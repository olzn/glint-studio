# Particle Fields / Particle Systems

GPU particle system as a generator effect. Stateless (no framebuffer feedback) — particle positions derived from hash + time so every frame is self-contained within the current WebGL 1.0 single-pass architecture.

## Possible directions

- **Fireflies / starfield:** Hash-seeded positions with sine-based drift, brightness twinkle, depth layers for parallax
- **Flow field:** Particles advected by a noise-based velocity field, trail fade via analytical falloff
- **Gravity wells:** Multiple attractor points, particles orbit/spiral with hash-based phase offsets
- **Rain / snow:** Downward drift with wind oscillation, depth-of-field blur for near/far particles
- **Explosion / burst:** Radial emission from center, particles slow over time, looping via modular time

## Constraints

- No framebuffer feedback (single-pass only)
- All particle state must be derivable from `hash(particleId)` + `t`
- Loop count must be compile-time constant (WebGL 1.0 / GLSL ES 1.0)
- Keep iteration count reasonable for performance (64-256 particles typical)

## Notes

- The existing `particles` effect (`src/effects/generators/particles.ts`) is a basic implementation — review it as a starting point and consider replacing or extending it
- Could pair well with Dot Lattice 3D for layered depth, or with post effects like Film Grain and Vignette
