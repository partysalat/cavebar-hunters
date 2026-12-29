// PROTOTYPE - throwaway. Two helpers that env.ts needs, copied from the diorama prototype (JK-5).
import * as THREE from 'three/webgpu';

export function heightToNormal(H: Float32Array, w: number, h: number, depth: number, out: Uint8Array, wrap = false) {
  const at = (x: number, y: number) => {
    if (wrap) return H[((y + h) % h) * w + ((x + w) % w)];
    return H[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const nx = -(at(x + 1, y) - at(x - 1, y)) * 0.5 * depth;
      const ny = -(at(x, y - 1) - at(x, y + 1)) * 0.5 * depth;
      const l = Math.hypot(nx, ny, 1);
      const i = ((h - 1 - y) * w + x) * 4;
      out[i] = Math.round(((nx / l) * 0.5 + 0.5) * 255);
      out[i + 1] = Math.round(((ny / l) * 0.5 + 0.5) * 255);
      out[i + 2] = Math.round(((1 / l) * 0.5 + 0.5) * 255);
      out[i + 3] = 255;
    }
}

export function pixelTexture(data: Uint8Array, w: number, h: number, srgb: boolean) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}
