import { expect, test } from "@playwright/test";

test("light theme turns on, survives a reload, and turns off again", async ({ page }) => {
  await page.goto("/models");
  const html = page.locator("html");
  await expect(html).not.toHaveAttribute("data-theme", "light");
  await page.getByTestId("theme-light-toggle").click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(page.getByTestId("theme-light-toggle")).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.getByTestId("theme-light-toggle").click();
  await expect(html).not.toHaveAttribute("data-theme", "light");
});
