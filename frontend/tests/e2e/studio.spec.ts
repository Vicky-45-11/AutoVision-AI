import { expect, test } from "@playwright/test";
import path from "node:path";

const SAMPLE = path.resolve(__dirname, "../../public/samples/alternator.jpg");

test("upload a real component photo and get a classification with Grad-CAM", async ({ page }) => {
  await page.goto("/studio");
  await page.locator('input[type="file"]').first().setInputFiles(SAMPLE);
  await page.getByRole("button", { name: /Analyse component/ }).click();

  await expect(page.getByText("Top 5 predictions")).toBeVisible();
  await expect(page.getByText("Confidence", { exact: true })).toBeVisible();
  // real stage timings reported by the server
  await expect(page.locator("ol").getByText(/^total /)).toBeVisible();
  // Grad-CAM viewer with all views
  await expect(page.getByRole("tab", { name: "Before / after" })).toBeVisible();
  await page.getByRole("tab", { name: "Side by side" }).click();
  await expect(page.getByRole("img", { name: "Heatmap" })).toBeVisible();
  // component reference panel
  await expect(page.getByText("Common failure symptoms")).toBeVisible();
});

test("explaining a different class requests a new Grad-CAM map", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: /Load sample: Brake Caliper/ }).click();
  await page.getByRole("button", { name: /Analyse component/ }).click();
  await expect(page.getByText("Explain class")).toBeVisible();
  const second = page.locator('button[aria-pressed="false"]', { hasText: "%" }).first();
  const label = (await second.textContent())!.replace(/\d+%$/, "").trim();
  const resp = page.waitForResponse((r) => r.url().endsWith("/api/gradcam") && r.status() === 200);
  await second.click();
  await resp;
  await expect(page.getByText(new RegExp(`model's score for “${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}”`))).toBeVisible();
});

test("invalid upload is rejected by the server with a clear message", async ({ page }) => {
  await page.goto("/studio");
  // bypass the browser-side type check by sending a broken JPEG
  await page.locator('input[type="file"]').first().setInputFiles({ name: "broken.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not really a jpeg") });
  await page.getByRole("button", { name: /Analyse component/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: /could not/i })).toContainText(/could not (be decoded|read)/i);
});
