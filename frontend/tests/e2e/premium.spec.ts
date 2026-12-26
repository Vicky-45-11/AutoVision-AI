import { expect, test } from "@playwright/test";
import path from "node:path";

const SAMPLE = path.resolve(__dirname, "../../public/samples/brake_caliper.jpg");

test("night drive theme switches and survives a reload", async ({ page }) => {
  await page.goto("/models");
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", "night");
  await page.getByTestId("theme-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
  await page.getByTestId("theme-toggle").click();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", "night");
});

test("sound is off by default and the toggle remembers it", async ({ page }) => {
  await page.goto("/");
  const t = page.getByTestId("sound-toggle");
  await expect(t).toHaveAttribute("aria-pressed", "false");
  await t.click();
  await expect(t).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.getByTestId("sound-toggle")).toHaveAttribute("aria-pressed", "true");
});

test("rolling numbers land on the real value", async ({ page }) => {
  await page.goto("/");
  const best = page.locator('[aria-label="96.1%"]').first();
  await expect(best).toHaveAttribute("data-roll", "done");
});

test("showroom opens after a scan with real facts and closes on Escape", async ({ page }) => {
  await page.goto("/studio");
  await page.locator('input[type="file"]').first().setInputFiles(SAMPLE);
  await page.getByRole("button", { name: /Analyse component/ }).click();
  await page.getByTestId("open-showroom").click();
  const sr = page.getByTestId("showroom");
  await expect(sr).toContainText("Brake Caliper");
  await expect(sr).toContainText(/Test record/);
  await page.keyboard.press("Escape");
  await expect(sr).toBeHidden();
});

test("explorer has the exploded engine with its part list", async ({ page }) => {
  await page.goto("/explorer");
  const ee = page.getByTestId("exploded-engine");
  await expect(ee).toContainText("Exploded engine");
  await expect(ee.getByRole("button", { name: "Crankshaft" })).toBeVisible();
  await page.getByLabel("Explode").fill("100");
  await expect(ee).toContainText("100%");
});
