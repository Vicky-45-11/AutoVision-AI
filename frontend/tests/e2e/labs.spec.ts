import { expect, test } from "@playwright/test";
import path from "node:path";

const SAMPLE = path.resolve(__dirname, "../../public/samples/brake_caliper.jpg");

test("studio shows visually similar training images after a prediction", async ({ page }) => {
  await page.goto("/studio");
  await page.locator('input[type="file"]').first().setInputFiles(SAMPLE);
  await page.getByRole("button", { name: /Analyse component/ }).click();
  await expect(page.getByText("Top 5 predictions")).toBeVisible();
  await expect(page.getByText(/training images closest to yours/)).toBeVisible();
  await expect(page.getByText(/are labelled Brake Caliper/)).toBeVisible();
});

test("robustness lab classifies every corrupted version and shows the benchmark", async ({ page }) => {
  await page.goto("/robustness");
  await page.getByRole("button", { name: /Use sample: Brake Caliper/ }).click();
  await page.getByRole("button", { name: /Run stress test/ }).click();
  await expect(page.getByTestId("variant")).toHaveCount(10);
  await expect(page.getByText("Clean prediction")).toBeVisible();
  await expect(page.getByText(/Test-split benchmark · accuracy at severity/)).toBeVisible();
});

test("studio hands its image to the robustness lab", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: /Load sample: Spark Plug/ }).click();
  await page.getByRole("button", { name: /Analyse component/ }).click();
  await expect(page.getByText("Top 5 predictions")).toBeVisible();
  await page.getByRole("button", { name: /Stress-test this image/ }).click();
  await expect(page).toHaveURL(/\/robustness$/);
  await expect(page.getByRole("img", { name: "Image under test" })).toBeVisible();
});

test("human vs AI round: answer, reveal and score", async ({ page }) => {
  await page.goto("/challenge");
  await expect(page.getByRole("img", { name: "Which part is this?" })).toBeVisible();
  await page.keyboard.press("1");
  await expect(page.getByRole("status").filter({ hasText: /picked/ })).toBeVisible();
  await expect(page.getByText(/\/1 · /).first()).toBeVisible();
  await page.getByRole("button", { name: /Next round/ }).click();
  await expect(page.getByText(/Round 2/)).toBeVisible();
});

test("command palette finds a component and opens it in the explorer", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Control+k");
  const box = page.getByRole("combobox", { name: "Search" });
  await expect(box).toBeVisible();
  await box.fill("alternator");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/explorer\?c=alternator/);
});

test("ensemble is selectable and reported with its own metrics", async ({ page }) => {
  await page.goto("/models");
  await expect(page.getByRole("cell", { name: /Ensemble \(/ })).toBeVisible();
});
