import { expect, test } from "@playwright/test";
import path from "node:path";

const ALTERNATOR = path.resolve(__dirname, "../../public/samples/alternator.jpg");
const CALIPER = path.resolve(__dirname, "../../public/samples/brake_caliper.jpg");

test("Multi-view consensus: views of different parts are not combined into one answer", async ({ page }) => {
  await page.goto("/consensus");
  await expect(page.getByRole("heading", { name: "Multi-view consensus" })).toBeVisible();
  await expect(page.getByTestId("consensus-run")).toBeDisabled();
  await page.getByTestId("consensus-input").setInputFiles([ALTERNATOR, CALIPER]);
  await page.getByTestId("consensus-run").click();
  const result = page.getByTestId("consensus-result");
  await expect(result).toBeVisible({ timeout: 90_000 });
  await expect(page.getByTestId("consensus-withheld")).toContainText("No single answer");
  await expect(page.getByTestId("consensus-answer")).toHaveCount(0);
  await expect(page.getByTestId("consensus-view-0")).toBeVisible();
  await expect(page.getByTestId("consensus-view-1")).toBeVisible();
});

test("Multi-view consensus: views of the same part give one combined answer", async ({ page }) => {
  await page.goto("/consensus");
  await page.getByTestId("consensus-input").setInputFiles([ALTERNATOR, ALTERNATOR]);
  await page.getByTestId("consensus-run").click();
  await expect(page.getByTestId("consensus-result")).toBeVisible({ timeout: 90_000 });
  await expect(page.getByTestId("consensus-answer")).toContainText("Alternator");
  await expect(page.getByTestId("consensus-withheld")).toHaveCount(0);
});
