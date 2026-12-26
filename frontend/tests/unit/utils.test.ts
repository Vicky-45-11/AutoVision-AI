import { describe, expect, it } from "vitest";
import { compact, ms, pct } from "@/lib/utils";
import { checkFile } from "@/lib/image";

describe("formatters", () => {
  it("formats percentages", () => {
    expect(pct(0.9369)).toBe("93.7%");
    expect(pct(0.5, 0)).toBe("50%");
  });
  it("formats durations", () => {
    expect(ms(null)).toBe("—");
    expect(ms(4.321)).toBe("4.32 ms");
    expect(ms(228.4)).toBe("228 ms");
    expect(ms(1530)).toBe("1.53 s");
  });
  it("formats compact numbers", () => {
    expect(compact(3044402)).toBe("3M");
  });
});

describe("checkFile", () => {
  const file = (type: string, size = 10) => new File([new Uint8Array(size)], "x", { type });
  it("accepts supported images", () => {
    expect(checkFile(file("image/jpeg"))).toBeNull();
    expect(checkFile(file("image/webp"))).toBeNull();
  });
  it("rejects other types and large files", () => {
    expect(checkFile(file("image/gif"))).toMatch(/not a JPG/);
    expect(checkFile(file("image/png", 9_000_000))).toMatch(/larger than/);
  });
});
