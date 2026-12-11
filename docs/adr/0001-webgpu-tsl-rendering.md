---
status: accepted
---

# Render with WebGPURenderer and TSL post-processing, not pmndrs postprocessing

The HD-2D look needs depth of field, bloom, vignette and color grading. We render with `WebGPURenderer`, which falls back to WebGL2, and build post-processing with the TSL `RenderPipeline` nodes that ship inside `three` (`pass()`, `dof()`, `bloom()`). The reason is that we want to update `three` freely. Post-processing that lives inside `three` cannot block an update.

## Considered Options

- **pmndrs `postprocessing` on `WebGLRenderer`.** The research recommended it. It is fast and mature, because it merges effects into few passes. It caps the `three` version (6.39.6 allows `< 0.188`). Each cap usually lifts within days of a `three` release, but the dependency still controls when we can update. It is the fallback if TSL blocks the look.
- **The `EffectComposer` from `three/addons` on `WebGLRenderer`.** It is always in sync with `three`. It is slower, because each effect is a separate full-screen pass, and it keeps us on the older renderer path.

## Consequences

- Custom shaders, such as the lit, normal-mapped pixel planes for sprites, are written in TSL, not GLSL. TSL has less documentation and fewer examples. A move back to `WebGLRenderer` means a rewrite of those shaders.
- The diorama prototype ([JK-5](https://linear.app/justkile/issue/JK-5/hd-2d-look-diorama-with-one-hero-made-in-code), branch `prototype/hd2d-diorama`) confirmed that lit, normal-mapped pixel sprites work in TSL, and that the WebGL2 fallback renders the same look for the two variants checked. The chosen camera was not checked on WebGL2. Sprite shadows need a shadow proxy that faces the sun.

Sources: [JK-2 research](https://github.com/partysalat/cavebar-hunters/blob/research/hd2d-rendering/docs/research/hd2d-rendering.md), decision on [JK-2](https://linear.app/justkile/issue/JK-2/hd-2d-rendering-techniques-in-threejs).
