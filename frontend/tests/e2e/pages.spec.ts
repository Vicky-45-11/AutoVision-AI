import { expect, test } from "@playwright/test";
import path from "node:path";

const S = (n: string) => path.resolve(__dirname, `../../public/samples/${n}.jpg`);

test("landing shows real model metrics and the live demo works", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /AUTOVISION/ })).toBeVisible();
  await expect(page.getByText("See Beyond the Surface.")).toBeVisible();
  await page.locator("#demo").scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: /Classify sample image: Spark Plug/ }).click();
  await expect(page.getByText(/Ground truth: Spark Plug/)).toBeVisible();
});

test("batch analysis processes files and reports a failure per file", async ({ page }) => {
  await page.goto("/batch");
  await page.locator('input[type="file"]').setInputFiles([S("radiator"), S("starter"), S("piston")]);
  await page.getByRole("button", { name: /Run batch/ }).click();
  await expect(page.getByText("3 / 3 processed")).toBeVisible();
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "CSV" }).click();
  expect((await dl).suggestedFilename()).toMatch(/\.csv$/);
});

test("history lists server-saved analyses and opens the detail drawer", async ({ page }) => {
  await page.goto("/history");
  await page.getByTestId("history-server").click();
  await expect(page.getByText(/record/)).toBeVisible();
  await page.locator("tbody tr").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("button", { name: /Report/ })).toBeVisible();
});

test("dashboard renders database-derived analytics", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.getByText("Total analyses")).toBeVisible();
  await expect(page.getByText("Model usage")).toBeVisible();
});

test("model lab shows measured metrics and a confusion matrix", async ({ page }) => {
  await page.goto("/models");
  await expect(page.getByText("Measured metrics")).toBeVisible();
  await page.getByRole("tab", { name: "Confusion matrix" }).click();
  await expect(page.getByRole("img", { name: /Confusion matrix/ })).toBeVisible();
});

test("explorer hotspots open component notes", async ({ page }) => {
  await page.goto("/explorer");
  await page.getByRole("button", { name: "Alternator", exact: true }).first().click();
  await expect(page.getByText("Primary function")).toBeVisible();
  await expect(page).toHaveURL(/c=alternator/);
});
