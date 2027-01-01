import { expect, test } from "@playwright/test";

test("simulation lab measures the sample and says no model ran", async ({ page }) => {
  await page.goto("/simulation");
  await expect(page.getByTestId("sim-measures")).toContainText("Mean brightness");
  await expect(page.getByTestId("sim-measures")).toContainText("No model is run");
  await expect(page.getByTestId("sim-canvas")).toBeVisible();
  const before = await page.getByTestId("sim-measures").innerText();
  await page.getByLabel("Blur").fill("6");
  await expect.poll(async () => page.getByTestId("sim-measures").innerText()).not.toBe(before);
});
