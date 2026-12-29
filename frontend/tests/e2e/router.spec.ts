import { expect, test } from "@playwright/test";
import path from "node:path";

const SAMPLE = path.resolve(__dirname, "../../public/samples/brake_caliper.jpg");

test("Smart Model Router: auto mode shows its measured policy and a routing trail", async ({ page }) => {
  await page.goto("/studio");
  await expect(page.getByTestId("mode-auto")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("router-detail")).toContainText("test split");
  await page.locator('input[type="file"]').first().setInputFiles(SAMPLE);
  await page.getByRole("button", { name: /Analyse component/ }).click();
  const trail = page.getByTestId("routing-trail");
  await expect(trail).toBeVisible({ timeout: 90_000 });
  await expect(trail).toContainText("EfficientNetB0");
  await expect(page.getByText(/Confidence is calibrated/)).toBeVisible();
});

test("Smart Model Router: manual mode shows the model cards", async ({ page }) => {
  await page.goto("/studio");
  await expect(page.getByRole("radiogroup", { name: "Model", exact: true })).toHaveCount(0);
  await page.getByTestId("mode-manual").click();
  await expect(page.getByRole("radiogroup", { name: "Model", exact: true })).toBeVisible();
});
