import { describe, expect, it } from "vitest";
import { handOff, takeHandOff } from "@/lib/handoff";

describe("image hand-off between pages", () => {
  it("delivers the image once and then forgets it", () => {
    const blob = new Blob(["x"], { type: "image/jpeg" });
    handOff(blob, "part.jpg");
    expect(takeHandOff()).toEqual({ blob, name: "part.jpg" });
    expect(takeHandOff()).toBeNull();
  });
});
