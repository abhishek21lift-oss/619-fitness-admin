import { expect, test } from "@playwright/test";

const email = process.env.E2E_EMAIL ?? "admin@ydl.local";
const password = process.env.E2E_PASSWORD ?? "admin123";

test("staff can sign in, create a member and find them", async ({ page }) => {
  const run = Date.now().toString().slice(-10);
  const firstName = "E2E";
  const lastName = `Member ${run}`;
  const phone = `9${run.slice(1)}`;

  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  const signIn = page.getByRole("button", { name: "Sign in" });
  await expect(signIn).toBeEnabled();
  await signIn.click();
  await page.waitForURL("**/dashboard");

  await page.goto("/members");
  await expect(page.getByRole("heading", { name: "Members" })).toBeVisible();

  await page.goto("/members/new");
  await page.locator("#firstName").fill(firstName);
  await page.locator("#lastName").fill(lastName);
  await page.locator("#phone").fill(phone);
  await page.getByRole("button", { name: "Create member" }).click();

  await page.waitForURL(/\/members\/\d+/);
  await expect(page.getByText(`${firstName} ${lastName}`).first()).toBeVisible();

  await page.goto("/members");
  await page.getByLabel("Search members").fill(phone);
  await expect(page.getByText(`${firstName} ${lastName}`).first()).toBeVisible();
});
