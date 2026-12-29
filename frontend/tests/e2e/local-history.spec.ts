import { expect, test } from "@playwright/test";
import path from "node:path";

const SAMPLE = path.resolve(__dirname, "../../public/samples/brake_caliper.jpg");

test("a Studio analysis is kept in this browser's history, survives a reload and can be deleted", async ({ page }) => {
  await page.goto("/history");
  await expect(page.getByTestId("history-browser")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("No analyses saved yet")).toBeVisible();

  await page.goto("/studio");
  await page.locator('input[type="file"]').first().setInputFiles(SAMPLE);
  await page.getByRole("button", { name: /Analyse component/ }).click();
  await expect(page.getByTestId("routing-trail")).toBeVisible({ timeout: 90_000 });
  const label = (await page.locator("p.display.av-platinum").first().innerText()).trim();

  await page.goto("/history");
  await expect(page.getByText("1 record")).toBeVisible();
  await expect(page.locator("tbody tr").first()).toContainText(label);
  await page.reload();
  await expect(page.getByText("1 record")).toBeVisible();
  await page.locator("tbody tr").first().click();
  await expect(page.getByRole("dialog")).toContainText(label);
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("No analyses saved yet")).toBeVisible();
});
