# PROTOTYPE - throwaway: Hero skeleton (JK-20)

This prototype answers one question. Can the Heroes share one skeleton, show any weapon, and still look like good pixel art?

It is not production code. Do not build on it. Keep only the decisions.

## Result

- Variant A, at 96 px, with the sprite facing the camera. One sprite pixel is 2x2 screen pixels at 1080p.
- Build "Strong", the same for all four Heroes.
- Front and back are drawn. Left and right are mirrored.
- One attack per hold (one hand, two hands, bow). A weapon needs no new body art.

The ticket JK-20 has the full decision.

## Run

```sh
npm install
npm run dev
```

## Variants (`?variant=`)

- **A "Re-drawn rig" (chosen, at 96 px)**: the rig moves the shapes. Each frame is then drawn new on the pixel grid, at 12 frames per second.
- **B "Smooth puppet"**: each body part is drawn once. The part then moves and rotates as an image, at the full frame rate.
- **C "Key poses"**: the same as A, but only the key poses exist. There are no frames in between.

The panel changes the animation, view, build (how muscular the Heroes are), Hero height in pixels, camera, sprite lean and weapon of each Hero. All values are in the URL.

## What is in it

- `src/rig.ts`: the skeleton, two-bone IK, and the rasterizer. It turns vector shapes into shaded, outlined pixels at any resolution. It does not import three.js.
- `src/heroes.ts`: Borr, Ulf, Tikk, Orm and five weapons as data. A weapon does not know which Hero holds it.
- `src/anims.ts`: idle, walk and one attack per hold (one hand, two hands, bow) as key poses.
- `src/sprite.ts`: the three variants.
- `src/main.ts`: the scene, in the look from the diorama prototype (JK-5).
- `tools/check.ts <build>`: draws every Hero, weapon, view and animation. It fails if a sprite touches the frame edge.
- `tools/sheet.ts`: writes a PNG contact sheet without a browser.
