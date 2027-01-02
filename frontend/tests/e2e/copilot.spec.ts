import { expect, test } from "@playwright/test";

test("copilot says plainly that it is unavailable and answers nothing", async ({ page }) => {
  await page.goto("/copilot");
  await expect(page.getByTestId("copilot-unavailable")).toContainText("unavailable in this deployment");
  await expect(page.getByTestId("copilot-unavailable")).toContainText("does not answer questions");
});
