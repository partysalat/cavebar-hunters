# PROTOTYPE - throwaway: HD-2D diorama (JK-5)

This prototype answers one question. Does `WebGPURenderer` + TSL give an HD-2D look that we like, with all art made in code?

It is not production code. Do not build on it. Keep only the decisions.

## Run

```sh
npm install
npm run dev
```

Open the URL that Vite prints (default `http://localhost:5173/`).

## Controls

- `?variant=A|B|C` selects the look. The pill bar at the bottom shows the variant and the backend.
- `Q` / `E` or the pill arrows cycle the variants. The URL updates.
- `WASD` or the arrow keys move the Hero. The arrow keys move the Hero, so the variant keys are `Q` / `E`.
- `?backend=webgl` forces the WebGL2 backend (`new WebGPURenderer({ forceWebGL: true })`).
- The tweak panel (top right) shows the numbers: camera pitch, FOV, view height, DoF, bloom, sprite texel size, normal-map strength, sprite lean, shadow proxy, grading, light intensities and the pixelation target height. "log values to console" prints all values as JSON.

## Variants

- **A "Octopath"**: 25° FOV, 30° pitch, strong depth of field and bloom, warm vignette. Full-resolution 3D with pixel sprites.
- **B "Pixel diorama"**: the whole frame renders at about 180 lines and is scaled up with nearest filtering. Light DoF, light bloom.
- **C "Tactics"**: 55° pitch, 15° FOV, cool grade, little DoF, crisp. Sprites lean back by half the pitch.

## What is in it

- `src/art.ts`: Hero (24x32, 2 idle + 4 walk frames from paper-doll layers), flame, fern, skull, bone and grass tuft as palette-indexed character grids. Normal maps come from the same grids: per-palette height plus an alpha bevel (Laigter method).
- `src/env.ts`: floor and rock textures from seeded value noise, fBm and Voronoi, quantized to small palettes with Bayer dither. Height from the same noise gives the normal maps.
- `src/main.ts`: scene, lights, sprite node material, TSL post chain, UI.

Sprite material: `MeshLambertNodeMaterial`, `colorNode = texture(atlas, frameUV)`, `normalNode = normalMap(texture(normalAtlas, frameUV), scale)`, `alphaTest = 0.5`. A float uniform selects the frame in the UV. The planes turn on the Y axis toward the camera and cast shadows.

Post chain: `pass()` → `dof()` + `bloom()` → exposure, saturation, tint, contrast, vignette in TSL → `RenderPipeline` output (ACES tone mapping, sRGB).

## Where TSL and WebGPU fought back

- The class is `THREE.RenderPipeline` in 0.187. `PostProcessing` still exists as the older name.
- `@types/three` types `DepthOfFieldNode` as a plain `Node`, with no swizzles. `dofNode.rgb` fails in `tsc`. Workaround: cast to `Node<'vec4'>`. Strict TSL types also refuse a plain `Node` where a `Node<'float'>` is expected.
- `PCFSoftShadowMap` is removed in `WebGPURenderer`. It falls back to `PCFShadowMap` with a console warning. The prototype uses `PCFShadowMap`.
- `THREE.Clock` is deprecated. Use `THREE.Timer`. Do not pass the `setAnimationLoop` time to `timer.update()`. On the WebGL backend the first delta came out negative. The frame index then went to `undefined`, and the GLSL builder failed with `Uniform "null" not implemented`. The WebGPU backend did not show this error.
- Sprite shadows: the shadow pass takes `colorNode.a` and `alphaTest` from the node material, so a custom frame UV gives the correct cutout shape. No extra work was needed. The prototype sets `shadowSide = DoubleSide`, because the shadow pass draws the back side of a `FrontSide` material (not tested without it).
- The shadow of a camera-facing plane goes thin when the sun is to the side. The "shadow proxy faces sun" toggle adds a second plane with the same material and frame uniform, `colorWrite = false`, `depthWrite = false`, turned toward the sun. The Hero must then stop receiving shadows, or the proxy shadows the Hero.
- No tangents are needed for the normal maps. TSL builds the tangent frame from screen-space derivatives when the geometry has no `tangent` attribute.
- Variant B lowers the renderer pixel ratio (integer scale) and sets `image-rendering: pixelated` on the canvas. DoF and bloom then also run at low resolution. A pure-TSL path (`pass().setResolutionScale()` with a nearest-filtered output) is possible but needs filter changes on the pass render target.

## Checked

- `npx tsc --noEmit` and `npm run build` pass.
- The page renders on the WebGPU backend and on the forced WebGL2 backend (Orca embedded browser, Chromium). All three variants render. Walk and `Q` / `E` work.
