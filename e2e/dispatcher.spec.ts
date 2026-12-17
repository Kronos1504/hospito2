import { test, expect } from "@playwright/test";

/**
 * End-to-end: the dispatcher's critical path.
 *
 * Requires the dev server running and the demo dispatcher password set:
 *   DEMO_PASSWORD=... npx playwright test
 */

const DISPATCHER = process.env.DEMO_EMAIL ?? "dispatcher@goldenhour.demo";
const PASSWORD = process.env.DEMO_PASSWORD;

test.describe("dispatcher workflow", () => {
  test.skip(!PASSWORD, "DEMO_PASSWORD not set");

  test("signs in and lands on the command center", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Work email").fill(DISPATCHER);
    await page.getByLabel("Password").fill(PASSWORD!);
    await page.getByRole("button", { name: "Sign in" }).click();

    await page.waitForURL(/\/dashboard/, { timeout: 20_000 });
    await expect(page.getByRole("heading", { name: /Mumbai, right now/i })).toBeVisible();
    // KPIs are real numbers or an explicit dash, never a fabricated percentage.
    await expect(page.getByText("Active emergencies")).toBeVisible();
  });

  test("creates a cardiac case and sees capability-based ranking", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Work email").fill(DISPATCHER);
    await page.getByLabel("Password").fill(PASSWORD!);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/dashboard/);

    await page.goto("/emergencies/new");
    await page.getByRole("button", { name: "Load demo scenario" }).click();
    await page.getByRole("checkbox", { name: /I confirm these requirements/i }).check();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: /Create emergency and match hospitals/i }).click();

    await page.waitForURL(/\/emergencies\/[0-9a-f-]+/, { timeout: 30_000 });

    // The nearest hospital must be shown as ineligible, not recommended.
    await expect(page.getByText(/Ineligible/i).first()).toBeVisible({ timeout: 20_000 });
    // And at least one eligible candidate must be offered.
    await expect(page.getByRole("button", { name: "Approve" }).first()).toBeVisible();
  });

  test("rejects unauthenticated access to the app", async ({ page }) => {
    await page.context().clearCookies();
    await page.goto("/dashboard");
    await page.waitForURL(/\/login/);
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  });

  test("family tracking rejects an invalid token", async ({ page }) => {
    await page.goto("/track/not-a-real-token");
    await expect(page.getByText(/not available/i)).toBeVisible();
  });
});
