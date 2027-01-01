import { expect, test } from "@playwright/test";

test("home sections reveal as you scroll, and show at once for reduced motion", async ({ page }) => {
  await page.goto("/");
  const heading = page.locator("#models h2, section h2").first();
  await heading.scrollIntoViewIfNeeded();
  await expect.poll(async () => heading.evaluate((el) => getComputedStyle(el).opacity), { timeout: 10000 }).toBe("1");
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("headings are visible without scrolling", async ({ page }) => {
    await page.goto("/");
    const heading = page.locator("section h2").first();
    await expect(heading).toBeVisible();
    expect(await heading.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  });
});
