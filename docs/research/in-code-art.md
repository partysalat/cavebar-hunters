# In-code art: pixel sprites, normal maps and textures

Research for Linear JK-3. Question: how can all art for the slice be authored as data in source code or generated at runtime, with no external asset tools, and still look good?

## Answer

Write each sprite as a palette-indexed string grid in TypeScript. Decode the grids at load time into a `DataTexture` (or a canvas atlas). Build Hero and Dino variants from palette swaps and from shared body layers, not from new grids. Generate a normal map for each frame from the same grid: use a height value per palette index plus a bevel from the alpha mask. Show sprites on camera-facing `PlaneGeometry` meshes with `MeshStandardMaterial`, so that scene lights affect them. Make environment textures with seeded fBm and Voronoi noise. Quantize the noise to a small palette so that it matches the sprites. Add squash, stretch, bob, hurt flash and tail sway in code, not as frames.

Effort for the slice: about 60-70 hand-authored grids for four Heroes and about 20-30 grids for three Dinos. Without layers and procedural motion, the count is about 96 Hero frames and 27 Dino frames. Normal maps, palette variants and environment textures need generator code only, not per-asset work.

## 1. Pixel sprites as code

### Format

Store one string row per pixel row. Each character is a palette index. `.` is transparent.

```ts
// 1 char = 1 pixel. Palette indices are per sprite family.
export const heroHeadSide: SpriteGrid = {
  w: 12, h: 12,
  rows: [
    '....1111....',
    '...122221...',
    // ...
  ],
};
export const heroPalette = { '1': '#2b1d14', '2': '#c98f5b', /* ... */ };
```

This is the model that fantasy consoles use. PICO-8 has a "fixed 16 colour palette", and its sprite sheet "can be thought of as a 128x128 pixel image" ([PICO-8 manual](https://www.lexaloffle.com/dl/docs/pico-8_manual.html)). A small fixed palette per family keeps the art consistent. It also makes palette swaps and per-index normal data possible (see section 3).

Keep grids in plain `.ts` files. Git diffs then show pixel changes row by row, and Vite hot reload shows a change at once.

### Build textures at runtime

Two paths are available in three.js. Both are verified against the three.js source through Context7.

| Path | How | Notes |
|-|-|-|
| `DataTexture` | Decode grid to a `Uint8Array` RGBA buffer. Pass it to `new DataTexture(data, w, h)`. | Defaults are `magFilter`/`minFilter` = `NearestFilter`, `generateMipmaps = false`, `flipY = false` ([DataTexture docs](https://github.com/mrdoob/three.js/blob/dev/docs/pages/DataTexture.html)). No canvas is necessary. |
| `CanvasTexture` | Write pixels with `putImageData`, compose layers with `drawImage`, then wrap the canvas. | Defaults are `LinearFilter` and `LinearMipmapLinearFilter` ([CanvasTexture docs](https://github.com/mrdoob/three.js/blob/dev/docs/pages/CanvasTexture.html)). Set both filters to `NearestFilter` and `generateMipmaps = false`. Set `needsUpdate = true` after each redraw. |

For color maps, set `texture.colorSpace = SRGBColorSpace`. The `map` slot "represents color data" and "Most `map` textures set `texture.colorSpace = SRGBColorSpace`" ([MeshStandardMaterial source](https://github.com/mrdoob/three.js/blob/dev/src/materials/MeshStandardMaterial.js)). If you scale a canvas with `drawImage`, set `imageSmoothingEnabled = false`. MDN says it is "useful for games and other apps that use pixel art" ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/imageSmoothingEnabled)).

Recommendation: pack all frames of one character into one atlas per palette variant. Select the frame with `texture.offset` and `texture.repeat`. three.js applies these values as a UV transform in the shader ([WebGLMaterials.js](https://github.com/mrdoob/three.js/blob/dev/src/renderers/webgl/WebGLMaterials.js)). A canvas atlas is easier to debug, because you can dump it to a PNG in dev mode.

### Lit sprites in three.js

`SpriteMaterial` has `map`, `alphaMap` and `color`, but it has no `normalMap` and no light properties ([SpriteMaterial docs](https://github.com/mrdoob/three.js/blob/dev/docs/pages/SpriteMaterial.html)). For HD-2D lighting, use a `Mesh` with `PlaneGeometry` and `MeshStandardMaterial` (`roughness: 1`, `metalness: 0`). Turn the mesh to face the camera each frame.

Set `alphaTest` (for example 0.5) and not `transparent`. The shadow map pass copies `map` and `alphaTest` into its depth material. It uses the cutout only when `alphaTest > 0` ([WebGLShadowMap.js](https://github.com/mrdoob/three.js/blob/dev/src/renderers/webgl/WebGLShadowMap.js), lines 447-496). With this setting, sprites cast shadows with their correct shape.

### Palette swaps

| Method | How | Use |
|-|-|-|
| CPU swap | Decode the same grid with a second palette to get a second texture. | Recommended for the slice. A 24x32 frame is 3 KB of RGBA, so one atlas per variant costs very little. |
| GPU swap | Store the palette index in the R channel. Look up the color in a 1D palette `DataTexture` in a patched shader. | Use only if variants change at runtime (flash, poison tint). It needs `onBeforeCompile` or TSL work. |

PICO-8 uses the same idea in `pal()`: "an orange flower sprite can be drawn as a red flower by setting the 9th palette value to 8" ([PICO-8 manual](https://www.lexaloffle.com/dl/docs/pico-8_manual.html)).

### Procedural sprite generation

Dave Bollinger's "pixel spaceships" algorithm makes sprites from a 2D mask. "The values in the mask are then randomized and mirrored" ([pixel-sprite-generator](https://github.com/zfedoran/pixel-sprite-generator)). This algorithm is good for small props (rocks, bones, mushrooms, gems). It is not good for Heroes or Dinos, because they need a designed silhouette and a personality.

## 2. Animation frames

### Cost per frame

Each frame of a 24x32 Hero is a grid of 768 characters. The first key pose costs the most. An in-between that changes the legs or arms is mostly a copy with 5-10 rows changed. A full frame for a 48x40 Dino is about 2.5 times the size of a Hero frame.

Typing grids by hand without visual feedback is the largest risk to quality. Two mitigations keep the "art is code" rule:

1. A dev-only Vite page that shows each grid at 8x zoom with its palette and its generated normal map. It reloads when the `.ts` file changes.
2. Optional: a small click-to-paint editor on that page that writes the grid back as a TypeScript string. This is project source code, not an external tool. The team must decide if this is acceptable (see open questions).

### Tricks to reduce frame count

| Trick | What it removes | Source or precedent |
|-|-|-|
| Layering (paper doll) | Draw one base body animation. Draw per-Hero head, outfit and weapon layers on top, with a per-frame pixel offset table. Compose the layers into the atlas at load time with `drawImage`. | Standard sprite composition. Dead Cells reused armor and monster parts, which saved "hundred of hours of work" ([Dead Cells deep dive](https://www.gamedeveloper.com/production/art-design-deep-dive-using-a-3d-pipeline-for-2d-animation-in-i-dead-cells-i-)). |
| Mirroring | Side-left equals side-right with `scale.x = -1`. | Celeste flips the sprite with `Sprite.Scale.X *= (int)Facing` ([Celeste Player.cs](https://github.com/NoelFB/Celeste/blob/master/Source/Player/Player.cs), line 553). |
| Procedural squash and stretch | Jump, land and hit frames. Scale the mesh, then ease it back to 1. | Celeste sets `Sprite.Scale = new Vector2(.6f, 1.4f)` on a jump and eases back with `Calc.Approach(Sprite.Scale.X, 1f, 1.75f * Engine.DeltaTime)` ([Player.cs](https://github.com/NoelFB/Celeste/blob/master/Source/Player/Player.cs), lines 1165-1166, 1688). |
| Procedural motion | Idle bob (1 px vertical offset), breath, hurt flash (palette swap to white), KO tilt, Dino tail sway (shift each pixel column by a sine offset). | No new grids. |
| Skeletal pixel parts | Separate grids for head, torso, limbs, tail, moved by offsets. | Avoid free rotation. Nearest-neighbor rotation breaks pixel art. RotSprite exists to reduce those artifacts ([Wikipedia: Pixel-art scaling algorithms](https://en.wikipedia.org/wiki/Pixel-art_scaling_algorithms)). Use offsets only, or pre-bake a few 90/45 degree poses. |
| 3D to pixel (fallback for Dinos) | Build a low-poly Dino from three.js primitives in code. Render it into a small render target with nearest filtering. | Dead Cells renders 3D models "without antialiasing" at about 50 px high with cel shading. It exports a normal map with each frame ([Dead Cells deep dive](https://www.gamedeveloper.com/production/art-design-deep-dive-using-a-3d-pipeline-for-2d-animation-in-i-dead-cells-i-)). It also reports unsolved flicker pixels. |

## 3. Normal maps from pixel data

Laigter is an open-source "automatic normal map generator for sprites" (GPL-3.0) ([Laigter](https://github.com/azagaya/laigter)). Its source shows the method ([image_processor.cpp](https://github.com/azagaya/laigter/blob/master/src/image_processor.cpp)):

1. **Bevel:** threshold the alpha channel, then run a distance transform. Scale by a bevel distance, clamp, then shape with `sqrt(1 - (d - 1)^2)` to get a soft round edge (`calculate_distance`, `modify_distance`).
2. **Emboss:** use the grayscale image as height (`calculate_normal(m_gray * 10.0, ...)`).
3. For each height field: blur, take central differences `dx = h(x+1) - h(x-1)` and `dy = h(y+1) - h(y-1)`, then set the normal to `(-dx * depth, dy * depth, 1)` (`calculate_normal`).
4. Add the bevel and emboss normals, normalize, and encode as `255 * (n * 0.5 + 0.5)`. Transparent pixels get the flat normal `(127.5, 127.5, 255)`.

### Recommended variant for indexed sprites

Use the same steps, with one change: take the height from a per-palette-index table, not from luminance. Luminance includes the painted shading, so luminance emboss creates noise on pixel art. An index table gives clean control. For example: outline = 0, skin = 0.6, hair = 0.8, metal = 0.7 with low roughness. The same table can also drive a roughness map.

- Run the generator at load time on the same `Uint8Array` that makes the color texture. The slice has about 150k sprite pixels in total, so the cost is small.
- Store the result in a `DataTexture` with the default `NoColorSpace`. The `normalMap` slot "represents non-color data" ([MeshStandardMaterial source](https://github.com/mrdoob/three.js/blob/dev/src/materials/MeshStandardMaterial.js)).
- three.js uses the right-handed (green up) convention. Negate `normalScale.y` if the generator writes green down (same source).
- Keep the strength low. Strong normals on 1-pixel features look like "pillow shading". This is a design judgement, not a sourced fact. Tune it in the dev page.

HD-2D note: Square Enix and Acquire describe the look as 2D pixel characters in a mostly 3D world, with strong light and shadow. They say the flat "sheet of paper" characters were hard to blend into the 3D backgrounds ([search summary of interviews](https://www.siliconera.com/project-octopath-traveler-developers-answer-project-started-troubles-developing-hd-2d/)). The Unreal Engine interview pages returned HTTP 403. I could not confirm whether Octopath uses normal maps on character sprites.

## 4. Environment textures and tiles

- **Noise:** use `simplex-noise` (`createNoise2D(alea(seed))`) for deterministic output with a seed ([simplex-noise.js](https://github.com/jwagner/simplex-noise.js)). A 30-line value-noise function is a dependency-free alternative.
- **fBm:** add octaves at double frequency and lower amplitude: `t += pow(f, -H) * noise(f * x)` with `f = 2^i` ([Inigo Quilez, fBm](https://iquilezles.org/articles/fbm/)).
- **Voronoi:** cell patterns make "reptile skin" or "dry ground tiles". Use F2-F1 or the exact border distance for cracks and stone joints ([Inigo Quilez, Voronoi edges](https://iquilezles.org/articles/voronoilines/)).
- **Pixel look:** generate at low resolution (for example 32x32 or 64x64 texels per tile), then quantize to a 4-6 color ramp from the scene palette. Use `NearestFilter`. Add ordered (Bayer) dither between ramp steps if banding shows. Quantization makes procedural textures match hand-drawn sprites.
- **Tiling:** sample 4D noise on two circles (a torus) to get a seamless tile. Or generate the tile and blend its edges.

| Material | Recipe |
|-|-|
| Rock | Voronoi cells for stones. Dark ramp step at F2-F1 edges. fBm for surface. Height from cell distance for the normal map. |
| Grass | High-frequency fBm on 2-3 greens. Sparse single-pixel highlight blades from a hash. Billboard tufts from small grids. |
| Wood | Rings from `sin((y + fbm * k) * freq)` stretched along one axis. Quantize to 3 browns. Plank seams every N texels. |
| Dirt and cave floor | Low-frequency fBm for patches. Pebbles from a sparse Voronoi threshold. |

Feed the same height into the Section 3 normal generator, so that environment tiles and sprites react to light in the same way.

Optional: three.js has `RenderPixelatedPass(pixelSize, scene, camera, { normalEdgeStrength, depthEdgeStrength })`, which renders the whole scene pixelated ([RenderPixelatedPass.js](https://github.com/mrdoob/three.js/blob/dev/examples/jsm/postprocessing/RenderPixelatedPass.js)). HD-2D renders the 3D world at full resolution with pixel-style textures, so this pass is not the main path.

## 5. Examples and their tooling

| Project | What it does in code | Tooling |
|-|-|-|
| PICO-8 | 16-color palette, sprite sheet as data, `pal()` swaps | Built-in editors in the console ([manual](https://www.lexaloffle.com/dl/docs/pico-8_manual.html)) |
| Pixel spaceships / pixel-sprite-generator | Mirrored random masks make sprites | JavaScript library ([repo](https://github.com/zfedoran/pixel-sprite-generator)) |
| Farbrausch (.kkrieger, demos) | Procedural textures from operator graphs | werkkzeug tool. OpenKTG is "a simple but relatively powerful and orthogonal subset of texture generation functions" ([fr_public](https://github.com/farbrausch/fr_public)) |
| Dead Cells | 3D models rendered to pixel frames, plus normal maps | 3DS Max and a homebrew renderer ([deep dive](https://www.gamedeveloper.com/production/art-design-deep-dive-using-a-3d-pipeline-for-2d-animation-in-i-dead-cells-i-)) |
| Celeste | Squash, stretch and flip in code | Code values in `Player.cs` ([source](https://github.com/NoelFB/Celeste/blob/master/Source/Player/Player.cs)) |
| Laigter | Normal, specular, occlusion and parallax maps from sprites | Desktop app. Its algorithm is portable to TypeScript ([repo](https://github.com/azagaya/laigter)) |

## 6. Content effort estimate

Assumptions: Hero frame 24x32 px. Dino frame 48x40 px. Three facings for Heroes (down, up, side), with the other side mirrored. Battle poses face the side only. Three Dino species. The combat design can change these numbers.

### Heroes (4)

| Set | Frames per Hero |
|-|-|
| Exploration: idle 2 + walk 4, in 3 facings | 18 |
| Battle: ready 1, attack 3, hurt 1, KO 1 | 6 |
| Total | 24 |

| Approach | Hand-authored grids |
|-|-|
| Naive: full frames per Hero | 96 full frames |
| Layered: shared base body (about 24 frames), plus per Hero 3 heads, 3 outfit overlays and 3-4 weapon or arm grids | about 60-65 grids. Most overlays are 8-16 px. |
| Layered + procedural hurt, KO and idle bob | about 55-60 grids |

### Dinos (3 species)

| Set | Frames per species |
|-|-|
| Idle 2, move 4, attack 3 (side only, mirrored) | 9 |
| Hurt, tail sway, breath | Procedural, 0 |

| Approach | Hand-authored grids |
|-|-|
| Full frames | 27 frames at about 2.5 times the size of a Hero frame |
| Parts (body, head, 2-3 leg poses, tail) | about 6-9 grids per species, about 20-27 total |
| Variants (elite, colour morphs) | 0 grids. Palette swap only. |

### Shared code

| Item | Size |
|-|-|
| Grid decoder, atlas builder, palette swap | about 150 lines |
| Normal map generator (Laigter method, index heights) | about 100 lines |
| Texture generators: rock, grass, wood, dirt, plus quantize and dither | about 60 lines each |
| Props (rocks, bones, plants, torch) | 6-10 small grids, or Bollinger generator for rocks and bones |
| Dev preview page (grid zoom, palette, normal preview) | about 200 lines. It is necessary for acceptable quality. |

The main cost is the 60-90 hand-authored grids, not the code. The first Hero key poses fix the style for everything else, so draw them first.

## Open questions

- Is a dev-only in-repo paint page acceptable under the "no external asset tools" rule? It changes the authoring cost more than any other decision.
- Sprite size and camera distance: 24x32 is an assumption. A larger size raises the cost per grid roughly with the pixel count.
- Animation set depends on the combat and exploration design. Recalculate section 6 when that is fixed.
- Are Dinos better as hand grids or as code-built low-poly models rendered to pixels? Prototype one Dino both ways before you commit.
