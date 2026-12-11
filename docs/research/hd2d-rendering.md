# HD-2D rendering techniques in three.js

Research for Linear ticket JK-2. Date: 2026-12-11.

## Question

Which techniques give the HD-2D look (Octopath Traveler, Triangle Strategy) in three.js? What does each technique cost on a desktop browser?

## Short answer

Use pixel-art characters as lit, textured planes in a 3D scene. Use a perspective camera with a narrow field of view and a fixed downward angle. Light the scene with one shadow-casting directional light and several point lights without shadows. Add depth of field (or tilt-shift), bloom, vignette, color grading and tone mapping in two merged post-processing passes. Use `WebGLRenderer` with the pmndrs `postprocessing` library (6.x). Keep `WebGPURenderer` plus TSL as the later option.

## What HD-2D is

Square Enix's producer for the Dragon Quest III HD-2D Remake gives these statements ([PlayStation Blog, 2024](https://blog.playstation.com/2024/11/08/dragon-quest-iii-hd-2d-remake-interview-how-the-classic-rpg-was-revamped-for-its-ps5-debut/)):

- "The only common thread between all HD-2D titles is that they place pixelated characters in a 3D world."
- "In HD-2D, depth of field is extremely important." Yuji Horii said "the blur was far too intense", so the team reduced it.
- "Octopath Traveler incorporates pixels in the background as well, but Dragon Quest III does not." Pixel size and character proportions change from title to title.

The Octopath Traveler II developers say the characters are 2D pixel art that look like "flat sheets of paper", and the backgrounds are almost all 3D. They name dynamic day and night lighting as a key visual feature ([Unreal Engine interview](https://www.unrealengine.com/developer-interviews/octopath-traveler-ii-builds-a-bigger-bolder-world-in-its-stunning-hd-2d-style)). Note: this page blocks automated fetches. These points come from the search index summary of the page, not from a direct read.

Thus the required parts are: pixel sprites, a 3D world, depth of field, and dynamic light. Bloom, vignette and color grading are style choices on top.

## 1. Pixel sprites in a 3D scene

### Billboards vs. fixed-angle planes

| Option | How | Lit? | Casts shadow? | Cost |
|-|-|-|-|-|
| `THREE.Sprite` + `SpriteMaterial` | Plane that always faces the camera | No. `SpriteMaterial` has no light inputs | No. The docs say `castShadow` "will have no effect" | Lowest |
| `Mesh` + `PlaneGeometry` + lit material, rotated only around Y to face the camera yaw | Cylindrical billboard, one line of code per frame | Yes (`MeshLambertMaterial` or `MeshStandardMaterial`) | Yes, with `map` + `alphaTest > 0` | Low |
| `Mesh` plane at a fixed angle (no rotation) | Works when the camera never rotates | Yes | Yes | Lowest of the lit options |

Sources: [Sprite docs](https://threejs.org/docs/#api/en/objects/Sprite). The shadow mask comes from `WebGLShadowMap.getDepthMaterial()`. It copies `map`, `alphaMap` and `alphaTest` into the depth material. It does not copy `opacity` or `transparent`. Thus a transparent plane without `alphaTest` casts a full rectangle shadow ([WebGLShadowMap.js](https://github.com/mrdoob/three.js/blob/dev/src/renderers/webgl/WebGLShadowMap.js)).

Recommendation: use a `Mesh` plane with a lit material, `alphaTest: 0.5`, `transparent: false`, and Y-axis rotation toward the camera. `THREE.Sprite` cannot receive light or cast shadows, so it does not give the HD-2D look.

### Pixel-perfect scaling

- Set `texture.magFilter = NearestFilter`, `texture.minFilter = NearestFilter`, and `generateMipmaps = false` on sprite textures. Set `colorSpace = SRGBColorSpace` on color textures. Normal maps must keep `NoColorSpace` ([MeshLambertMaterial.normalMap](https://threejs.org/docs/#api/en/materials/MeshLambertMaterial.normalMap)).
- Use one fixed world size per texel (for example 1 texel = 1/16 world unit). With a perspective camera, on-screen texel size changes with distance. A narrow field of view reduces that change. Exact pixel-perfect output needs an orthographic camera or a low-resolution render target (see below). This is a design inference, not a quote from a source.
- Snap sprite positions to the texel grid on the sprite plane to stop "pixel swim" when sprites move.

### Camera angle and projection

- HD-2D uses a perspective camera, because depth of field and the diorama look need depth. An orthographic camera gives a flat, isometric look and makes depth blur less convincing. This is a design inference.
- Start with a `PerspectiveCamera` with a 20 to 35 degree vertical FOV, a 30 to 45 degree pitch, and a fixed yaw that follows the party. Tune by eye.
- Cost: none. Camera choice has no measurable render cost.

## 2. Lighting on sprites

### Normal-mapped sprites

- `MeshLambertMaterial` and `MeshStandardMaterial` both accept `normalMap` ([docs](https://threejs.org/docs/#api/en/materials/MeshLambertMaterial.normalMap)). Use Lambert for sprites: it is cheaper than the physically based material, and pixel art does not need roughness or metalness.
- The project authors all art as data in source code. Thus generate the normal map in code. Two options: derive it from a per-sprite height map with a Sobel filter, or store a hand-authored normal per palette index. Both produce a `DataTexture`.
- Cost: one extra texture fetch per fragment. Negligible on desktop.
- Without normal maps, a flat sprite plane gets one normal, so a torch lights the whole sprite evenly. This still looks acceptable. Normal maps are a quality step, not a requirement.

### Dynamic point lights (torches, fire)

- Use `PointLight` for each torch. Animate `intensity` (and a small position jitter) for flicker. Give fire an emissive material so bloom picks it up.
- `WebGLRenderer` is a forward renderer: every lit fragment loops over every light in the shader. Cost grows with (lit pixels) x (lights). Keep visible point lights to a small number (target 8 or fewer) and cull far ones. This is an inference from the forward-rendering design; measure it.
- Changing the number of lights in the scene changes the shader program, so materials recompile. Add all lights at load time and turn them off with `intensity = 0`, not `visible = false` or `scene.remove()`. This is a known three.js behavior; verify in a prototype.

### Shadows cast by sprites

- One shadow-casting `DirectionalLight` (sun or moon) costs one extra depth pass of the scene per frame.
- A shadow-casting `PointLight` costs six depth passes, one per cube face. The three.js manual says: "PointLight shadows are much slower since the entire scene must be drawn 6 times" ([shadows manual](https://threejs.org/manual/#en/shadows); [WebGLShadowMap.js](https://github.com/mrdoob/three.js/blob/dev/src/renderers/webgl/WebGLShadowMap.js)).
- A `SpotLight` shadow costs one depth pass. Use it for a single important torch that must cast shadows.
- Y-rotated sprite planes become thin when the light is at 90 degrees to the plane. The shadow then becomes a line. A common fix is a separate shadow proxy plane that faces the light, set to `castShadow` only and `colorWrite: false`. This is an inference; test it.

## 3. Post-processing

| Effect | `postprocessing` (pmndrs) | three.js addons (`EffectComposer`) | Cost |
|-|-|-|-|
| Depth of field | `DepthOfFieldEffect(camera, { focusDistance, focusRange, bokehScale, resolutionScale = 0.5 })` | `BokehPass(scene, camera, { focus, aperture, maxblur })` | Highest of the set. Needs depth, a circle-of-confusion pass and a blur at half resolution |
| Tilt-shift | `TiltShiftEffect({ offset, rotation, focusArea, feather, kernelSize, resolutionScale = 0.5 })`, Kawase blur | `HorizontalTiltShiftShader` + `VerticalTiltShiftShader`, two 9-sample Gaussian passes | Low. Screen-space only, no depth read |
| Bloom | `BloomEffect({ luminanceThreshold, intensity, mipmapBlur = true, levels = 8 })` | `UnrealBloomPass(resolution, strength, radius, threshold)` | Medium. Mipmap blur chain |
| Vignette | `VignetteEffect({ offset, darkness })` | `ShaderPass(VignetteShader)` | Near zero |
| Color grading | `LUT3DEffect(lut)`, also `HueSaturationEffect`, `BrightnessContrastEffect` | `LUTPass({ lut, intensity })` | Near zero. One 3D texture fetch |
| Tone mapping | `ToneMappingEffect({ mode })`, default AgX | `OutputPass` uses `renderer.toneMapping` | Near zero |
| Pixelation | `PixelationEffect` | `RenderPixelatedPass(pixelSize, scene, camera)` | Cheaper than full resolution: the scene renders at low resolution |

Sources: [postprocessing API docs](https://pmndrs.github.io/postprocessing/public/docs/), [TiltShiftEffect.js](https://pmndrs.github.io/postprocessing/public/docs/file/src/effects/TiltShiftEffect.js.html), [DepthOfFieldEffect.js](https://github.com/pmndrs/postprocessing/blob/main/src/effects/DepthOfFieldEffect.js), [BloomEffect.js](https://github.com/pmndrs/postprocessing/blob/main/src/effects/BloomEffect.js), [three.js BokehPass](https://threejs.org/docs/#examples/en/postprocessing/BokehPass), [UnrealBloomPass](https://threejs.org/docs/#examples/en/postprocessing/UnrealBloomPass), [HorizontalTiltShiftShader](https://threejs.org/docs/#examples/en/shaders/HorizontalTiltShiftShader), [LUTPass](https://threejs.org/docs/#examples/en/postprocessing/LUTPass), [RenderPixelatedPass](https://threejs.org/docs/#examples/en/postprocessing/RenderPixelatedPass).

### Depth of field vs. tilt-shift

- Tilt-shift blurs by screen row. It is cheap and gives the "miniature" look from a fixed camera angle. It blurs a character that walks to the top or bottom of the screen, even when the character is in focus.
- Depth of field blurs by distance from a focus plane. It follows the real scene, so a focused character stays sharp anywhere on the screen. Square Enix calls depth of field "extremely important" to HD-2D and warns about too much blur.
- Recommendation: use `DepthOfFieldEffect` with the focus distance set to the party each frame. Keep `TiltShiftEffect` as the low-cost fallback setting.

### Low-resolution render target with upscale

- Method: render the scene into a small `WebGLRenderTarget` (for example 480x270 or 640x360), then draw it to the canvas with `NearestFilter` at an integer scale. `RenderPixelatedPass` does this inside `EffectComposer` and also draws outlines from depth and normal edges.
- Gain: exact pixel-perfect output and a lower fill-rate cost.
- Loss: the 3D world becomes pixelated too. Octopath does this; Dragon Quest III HD-2D does not. Depth of field and bloom at low resolution look blocky. Text and UI must render at full resolution on a separate layer.
- Recommendation: render at native resolution first. Treat the low-resolution mode as a style decision for the art direction, not as a performance requirement.

## 4. Which modules fit

### Option A: `WebGLRenderer` + pmndrs `postprocessing` 6.x (recommended)

- `EffectPass` merges many effects into one shader. This "minimizes the amount of render operations" compared to a pass chain. All passes draw one full-screen triangle, not a quad ([postprocessing manual](https://github.com/pmndrs/postprocessing/blob/main/manual/content/_index.en.md)).
- Some effects cannot share a pass. "Convolution" effects (effects that read neighbor texels of the input) and "UV transform" effects need separate `EffectPass` instances. `EffectPass` warns on bad combinations ([Effect Merging wiki](https://github.com/pmndrs/postprocessing/wiki/Effect-Merging)).
- Turning an effect on or off inside an `EffectPass` recompiles the shader and freezes the frame. Build one `EffectPass` per settings preset ahead of time and toggle the passes with `setEnabled()` ([wiki](https://github.com/pmndrs/postprocessing/wiki/Enabling-and-Disabling-Effects)).
- Use `frameBufferType: HalfFloatType` on desktop to stop banding in dark scenes. Keep `renderer.toneMapping = NoToneMapping` and add `ToneMappingEffect` at the end ([README](https://github.com/pmndrs/postprocessing/blob/main/README.md)). Dark caves with torches are exactly the case where 8-bit buffers band.
- Set `antialias: false` on the renderer. Canvas MSAA has no effect in a post-processing chain. Use the composer `multisampling` option instead ([Antialiasing wiki](https://github.com/pmndrs/postprocessing/wiki/Antialiasing)). Pixel art may not need MSAA at all.
- Versions on npm today: `three` 0.187.0, `postprocessing` 6.39.6. The `postprocessing` peer range is `three >= 0.168.0 < 0.188.0` (checked with `npm view`).

### Option B: three.js built-in `EffectComposer` addons

- Each pass is a separate full-screen draw. There is no shader merging. It has the same effects as option A, but more draws and a weaker tilt-shift (fixed 9-sample Gaussian).
- Use it only if `postprocessing` falls behind a needed `three` version.

### Option C: `WebGPURenderer` + TSL `RenderPipeline`

- `RenderPipeline` replaces `EffectComposer`. Effects are TSL nodes (`pass()`, `dof()`, `bloom()`, `pixelationPass()`) and the renderer combines passes automatically ([WebGPU post-processing manual](https://threejs.org/manual/#en/webgpu-postprocessing)).
- It falls back to a WebGL 2 backend when WebGPU is missing ([WebGPURenderer docs](https://threejs.org/docs/#api/en/renderers/webgpu/WebGPURenderer)).
- The three.js manual says the renderer "is still in an experimental state". `EffectComposer`, `ShaderMaterial` and `onBeforeCompile()` do not work with it ([migration notes](https://threejs.org/manual/#en/webgpurenderer)). The pmndrs `postprocessing` 6.x library is WebGL only; version 7 is in beta (`7.0.0-beta.16`).
- Choose this option only if the project decides to bet on WebGPU now. A later move from A to C means a rewrite of all custom shaders and the post chain in TSL.

## Recommended render pipeline

```mermaid
flowchart LR
  A[Scene: 3D world meshes<br/>+ sprite planes<br/>Lambert, NearestFilter, alphaTest] --> B[Shadow pass<br/>1 DirectionalLight]
  B --> C[RenderPass<br/>HalfFloat buffer]
  C --> D[EffectPass 1<br/>DepthOfFieldEffect<br/>focus = party]
  D --> E[EffectPass 2<br/>Bloom + Vignette<br/>+ LUT3D + ToneMapping]
  E --> F[Canvas]
```

1. `WebGLRenderer({ antialias: false, powerPreference: "high-performance" })`, `toneMapping = NoToneMapping`, shadows on.
2. `PerspectiveCamera`, 20 to 35 degree FOV, fixed pitch, follows the party.
3. World: procedural meshes with `MeshLambertMaterial` (or `MeshStandardMaterial` where needed), textures generated as `DataTexture` from source data.
4. Characters: `Mesh(PlaneGeometry)` + `MeshLambertMaterial`, `NearestFilter`, `alphaTest: 0.5`, optional generated `normalMap`, Y-axis billboard, `castShadow = true`.
5. Lights: one `DirectionalLight` with shadows, one `HemisphereLight` or `AmbientLight`, a fixed pool of `PointLight`s without shadows for torches. Animate intensity for flicker.
6. `EffectComposer(renderer, { frameBufferType: HalfFloatType })` → `RenderPass` → `EffectPass(DepthOfFieldEffect)` → `EffectPass(BloomEffect, VignetteEffect, LUT3DEffect, ToneMappingEffect)`.
7. Quality presets: prebuild a second `EffectPass 1` with `TiltShiftEffect` and toggle with `setEnabled()`.

## Cost summary (desktop, per frame)

| Item | Extra GPU work |
|-|-|
| Sprite planes (lit, alpha-tested) | Same as any small mesh. Hundreds are fine; use `InstancedMesh` past that |
| Normal map on sprites | One texture fetch per fragment |
| Each point light, no shadow | Per-fragment light loop iteration on every lit pixel |
| Directional or spot shadow | One extra depth pass of the scene |
| Point light shadow | Six extra depth passes of the scene |
| Depth of field | Depth read + CoC pass + half-resolution blur |
| Tilt-shift | Half-resolution Kawase blur, no depth |
| Bloom | Mipmap down/up-sample chain |
| Vignette, LUT, tone mapping | Merged into one shader, near zero |
| Low-resolution render target | Saves fill rate; one upscale draw |

These are relative costs from the sources above. There are no measured frame times in this document. A prototype must measure them.

## Open risks

1. **Version lock.** `postprocessing` 6.x supports `three` below 0.188.0 only. A new `three` release can block upgrades until `postprocessing` catches up. Pin `three` to `0.187.x`.
2. **WebGL vs. WebGPU choice.** The three.js team moves new work to `WebGPURenderer` and TSL. Option A is stable today but can become a migration cost later. Decide this early, before custom shaders exist.
3. **Sprite shadows at grazing angles.** Y-rotated planes give thin or missing shadows when the light is near the plane. A shadow proxy may be needed. Not tested.
4. **Light count.** Forward rendering cost grows with lights x lit pixels. Shader recompiles happen when the light count changes. A torch-heavy cave can hit both. Not measured.
5. **Depth of field vs. sprites.** DoF reads the depth buffer. Alpha-tested sprites write depth, so they blur correctly. Semi-transparent effects (smoke, glow) do not write depth and can blur wrong. Not tested.
6. **Pixel swim and texel size.** A perspective camera changes on-screen texel size with distance. Sprites at different depths have different pixel sizes. This may look wrong to players who expect crisp pixel art. The low-resolution render target fixes it but pixelates the world.
7. **Unverified HD-2D details.** The Unreal Engine developer pages block automated reads. Statements about Octopath's exact effect stack (bloom, vignette, tilt-shift) come from secondary summaries only. The pipeline above does not depend on them.

## Sources

- three.js docs and manual (via Context7, `/mrdoob/three.js`): Sprite, MeshLambertMaterial, BokehPass, UnrealBloomPass, OutputPass, LUTPass, RenderPixelatedPass, Horizontal/VerticalTiltShiftShader, WebGPURenderer, WebGPU post-processing, shadows manual.
- three.js source: [src/renderers/webgl/WebGLShadowMap.js](https://github.com/mrdoob/three.js/blob/dev/src/renderers/webgl/WebGLShadowMap.js).
- pmndrs postprocessing (via Context7, `/pmndrs/postprocessing` and `/websites/pmndrs_github_io_postprocessing_public`): README, manual, wiki pages, effect sources.
- npm registry: `npm view three version`, `npm view postprocessing version peerDependencies dist-tags` (2026-12-11).
- [PlayStation Blog: Dragon Quest III HD-2D Remake interview (2024)](https://blog.playstation.com/2024/11/08/dragon-quest-iii-hd-2d-remake-interview-how-the-classic-rpg-was-revamped-for-its-ps5-debut/).
- [Unreal Engine: Octopath Traveler II developer interview](https://www.unrealengine.com/developer-interviews/octopath-traveler-ii-builds-a-bigger-bolder-world-in-its-stunning-hd-2d-style) (read through search summary only).
