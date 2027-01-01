import { describe, expect, it } from "vitest";
import { frameStats, guide, laplacianVariance, scaleFor, toGrey } from "@/lib/scanDirector";

describe("scan director", () => {
  it("flat grey frame is too flat and has no edges", () => {
    const w = 16, h = 16;
    const rgba = new Uint8ClampedArray(w * h * 4).fill(128);
    const s = frameStats(toGrey(rgba, w, h), w, h);
    expect(s.sharpness).toBeLessThan(1);
    const g = guide(s);
    expect(g.ready).toBe(false);
    expect(g.tips.join(" ")).toMatch(/Blurred/);
  });

  it("checkerboard has strong edges and ready mid-tone contrast", () => {
    const w = 32, h = 32;
    const grey = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) grey[y * w + x] = (x + y) % 2 ? 40 : 200;
    const s = frameStats(grey, w, h);
    expect(laplacianVariance(grey, w, h)).toBeGreaterThan(50);
    const g = guide(s);
    expect(g.ready).toBe(true);
    expect(g.tips[0]).toMatch(/Looks good/);
  });

  it("dark and bright frames get exposure tips", () => {
    expect(guide({ meanLuma: 10, contrast: 40, sharpness: 200 }).tips.join(" ")).toMatch(/Too dark/);
    expect(guide({ meanLuma: 240, contrast: 40, sharpness: 200 }).tips.join(" ")).toMatch(/Too bright/);
  });

  it("scales the long side to 512 px at most", () => {
    expect(scaleFor(1280, 960)).toEqual({ w: 512, h: 384 });
    expect(scaleFor(200, 100)).toEqual({ w: 200, h: 100 });
  });
});
