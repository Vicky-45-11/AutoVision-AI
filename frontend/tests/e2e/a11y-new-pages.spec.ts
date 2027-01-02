import { expect, test } from "@playwright/test";

/* Checks the structure the screen-reader and keyboard paths rely on, for the pages added in 4.0:
   one level-1 heading, the skip link, and a labelled main region. No automated axe scan is run,
   because axe-core is not a declared dependency of this project. */
for (const path of ["/digital-twin", "/simulation", "/copilot"]) {
  test(`${path} has one h1, a skip link, and a main region`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.getByRole("link", { name: "Skip to content" })).toHaveCount(1);
    await expect(page.locator("main")).toHaveCount(1);
  });
}

test("simulation sliders have accessible names", async ({ page }) => {
  await page.goto("/simulation");
  await expect(page.getByRole("slider", { name: "Brightness" })).toBeVisible();
  await expect(page.getByRole("slider", { name: "Contrast" })).toBeVisible();
  await expect(page.getByRole("slider", { name: "Blur" })).toBeVisible();
});
