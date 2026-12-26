import { expect, test } from "@playwright/test";

for (const route of ["/", "/studio", "/robustness", "/challenge", "/models", "/explorer", "/batch", "/history", "/dashboard", "/teach"]) {
  test(`no horizontal overflow on ${route}`, async ({ page }) => {
    await page.goto(route);
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
}

test("mobile menu navigates", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile only");
  await page.goto("/");
  await page.getByRole("button", { name: "Toggle menu" }).click();
  await page.getByRole("navigation", { name: "Mobile" }).getByRole("link", { name: "Vision Studio" }).click();
  await expect(page).toHaveURL(/\/studio/);
});
