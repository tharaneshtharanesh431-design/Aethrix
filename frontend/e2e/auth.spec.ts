import { test, expect } from "@playwright/test";
import path from "node:path";

const BASE_URL = (process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000").trim();
const SCREENSHOT_DIR = (process.env.SCREENSHOT_DIR || "").trim();

const ALL_AUTH_ROUTES: Array<{ route: string; heading: string }> = [
  { route: "/login", heading: "Sign In to ARGYRON" },
  { route: "/signup", heading: "Create Your ARGYRON Account" },
  { route: "/forgot-password", heading: "Forgot Password" },
  { route: "/reset-password", heading: "Reset Password" },
  { route: "/verify-email", heading: "Email Verification" },
  { route: "/verify-mobile", heading: "Mobile OTP Verification" },
  { route: "/reset-password-success", heading: "Password Reset Successful" },
  { route: "/account-verification", heading: "Account Verification" },
  { route: "/account-linking", heading: "Link External Identity" },
  { route: "/auth-failed", heading: "Authentication Failed" },
  { route: "/access-denied", heading: "Access Denied" },
  { route: "/session-expired", heading: "Session Expired" },
];

test.use({
  channel: "chrome",
  viewport: { width: 1440, height: 900 },
});

test.describe("ARGYRON Authentication Suite", () => {
  test("verifies all 12 auth pages, navigation paths, badge copy, and responsive layouts", async ({
    page,
  }) => {
    test.setTimeout(90000);
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const failedUrls: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(
          `${msg.text()} [${msg.location()?.url ?? "unknown"}]`
        );
      }
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("response", (res) => {
      if (res.status() >= 400) {
        failedUrls.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.emulateMedia({ reducedMotion: "no-preference" });

    // 1. Direct URL load & browser refresh on /login
    await page.goto(`${BASE_URL}/login`, { waitUntil: "load" });
    await page.reload({ waitUntil: "load" });
    await expect(page.getByRole("heading", { name: "Sign In to ARGYRON" })).toBeVisible();
    await expect(
      page.getByText("Your Personal Cloud Intelligence Fabric")
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Tomorrow is Already/i })
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue with GitHub" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue with Microsoft" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue with AWS SSO" })).toBeVisible();

    const overflowDesktop = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflowDesktop).toBe(false);

    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "auth-login-desktop.png"),
        caret: "initial",
      });
    }

    // 2. Login -> Create Account -> /signup + refresh + exact badge check
    await page.getByRole("link", { name: "Create Account" }).click();
    await expect(page).toHaveURL(/\/signup$/, { timeout: 10000 });
    await expect(
      page.getByRole("heading", { name: "Create Your ARGYRON Account" })
    ).toBeVisible({ timeout: 10000 });
    await expect(
      page.getByText("Your Personal Cloud Intelligence Fabric")
    ).toBeVisible();
    await page.reload({ waitUntil: "load" });
    await expect(
      page.getByRole("heading", { name: "Create Your ARGYRON Account" })
    ).toBeVisible();

    await page.getByLabel("Password", { exact: true }).fill("Enterprise#2026");
    await expect(page.getByText("Enterprise Ready")).toBeVisible();
    await page
      .getByLabel("Confirm Password", { exact: true })
      .fill("Enterprise#2026");
    await expect(page.getByText("Passwords match")).toBeVisible();
    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "auth-signup-desktop.png"),
        caret: "initial",
      });
    }

    // 3. Sign Up -> Sign In -> /login, and Back / Forward navigation
    await page.getByRole("link", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/login$/, { timeout: 10000 });
    await page.goBack();
    await expect(page).toHaveURL(/\/signup$/, { timeout: 10000 });
    await page.goForward();
    await expect(page).toHaveURL(/\/login$/, { timeout: 10000 });

    // 4. Forgot Password link & Platform Home -> /
    await page.getByRole("link", { name: "Forgot Password?" }).click();
    await expect(page).toHaveURL(/\/forgot-password$/, { timeout: 10000 });
    await expect(page.getByRole("heading", { name: "Forgot Password" })).toBeVisible();

    await page
      .locator("aside")
      .getByRole("link", { name: /Platform Home/i })
      .click();
    await expect(page).toHaveURL(`${BASE_URL}/`, { timeout: 10000 });
    await expect(page.locator("h1")).toContainText("Tomorrow is Already");

    // 5. Visit and verify all remaining routes + desktop overflow
    for (const item of ALL_AUTH_ROUTES.slice(3)) {
      await page.goto(`${BASE_URL}${item.route}`, {
        waitUntil: "domcontentloaded",
      });
      await expect(
        page.getByRole("heading", { name: item.heading })
      ).toBeVisible();
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(hasOverflow).toBe(false);
    }

    // 6. Mobile Viewport Check (390x844) across Login & Sign Up
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE_URL}/login`, { waitUntil: "load" });
    await expect(page.getByRole("heading", { name: "Sign In to ARGYRON" })).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      )
    ).toBe(false);
    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "auth-login-mobile.png"),
        caret: "initial",
      });
    }

    await page.goto(`${BASE_URL}/signup`, { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { name: "Create Your ARGYRON Account" })
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      )
    ).toBe(false);
    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "auth-signup-mobile.png"),
        caret: "initial",
      });
    }

    expect(failedUrls).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("executes real full-stack Sign Up, Email & Mobile Verification, Login, Session Check, Logout, and Password Reset", async ({
    page,
  }) => {
    test.setTimeout(90000);
    const suffix = `${Date.now()}`;
    const username = `e2e.op.${suffix.slice(-6)}`;
    const email = `e2e.${suffix}@argyron.ai`;
    const mobile = `+1415${suffix.slice(-7)}`;
    const initialPassword = "E2E!Argyron#2026";
    const rotatedPassword = "E2E!Rotated#2027";

    // 1. Open landing page -> Get Started -> /signup and register in PENDING_VERIFICATION state
    await page.goto(`${BASE_URL}/?intro=0`, { waitUntil: "load" });
    await page.locator("header").getByRole("link", { name: "Get Started" }).click();
    await expect(page).toHaveURL(/\/signup$/, { timeout: 10000 });

    await page.getByLabel("Username").fill(username);
    await page.getByLabel("Email Address").fill(email);
    await page.getByLabel("Mobile Number").fill(mobile);
    await page.getByLabel("Password", { exact: true }).fill(initialPassword);
    await page.getByLabel("Confirm Password", { exact: true }).fill(initialPassword);
    await page.getByRole("checkbox").check({ force: true });
    await page.getByRole("button", { name: "Create Account" }).click();

    // 2. Email Verification using live AUTH_DEV_MODE dev code
    await expect(page).toHaveURL(/\/verify-email\?ticket=/, { timeout: 15000 });
    const emailBanner = page.getByText(/Verification code:/i);
    await expect(emailBanner).toBeVisible({ timeout: 10000 });
    const emailCodeMatch = (await emailBanner.textContent())?.match(/(\d{6})/);
    expect(emailCodeMatch?.[1]).toBeTruthy();
    const emailCode = emailCodeMatch![1];

    const firstEmailDigit = page.getByLabel("Verification digit 1");
    await firstEmailDigit.fill(emailCode[0]);
    for (let i = 1; i < 6; i++) {
      await page.getByLabel(`Verification digit ${i + 1}`).fill(emailCode[i]);
    }
    await page.getByRole("button", { name: "Verify Email Address" }).click();
    await expect(page.getByText("Email Address Verified")).toBeVisible({ timeout: 10000 });

    // Verify duplicate email conflict is surfaced cleanly in UI (no 500 error)
    await page.goto(`${BASE_URL}/signup`, { waitUntil: "load" });
    await page.getByLabel("Username").fill(`${username}.dup`);
    await page.getByLabel("Email Address").fill(email);
    await page.getByLabel("Mobile Number").fill(`+14159${suffix.slice(-6)}`);
    await page.getByLabel("Password", { exact: true }).fill(initialPassword);
    await page.getByLabel("Confirm Password", { exact: true }).fill(initialPassword);
    await page.getByRole("checkbox").check({ force: true });
    await page.getByRole("button", { name: "Create Account" }).click();
    await expect(
      page.getByText(/An ARGYRON account with this email address already exists\./i).first()
    ).toBeVisible({ timeout: 10000 });

    // 3. Unverified account is still blocked on Login before Mobile OTP finishes
    await page.goto(`${BASE_URL}/login`, { waitUntil: "load" });
    await page.getByLabel("Email Address or Mobile Number").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(initialPassword);
    await page.getByRole("button", { name: /^Sign In$/i }).click();
    await expect(page).toHaveURL(/\/verify-mobile\?ticket=/, { timeout: 10000 });

    // 4. Mobile OTP Verification activates account
    const mobileBanner = page.getByText(/Mobile OTP:/i);
    await expect(mobileBanner).toBeVisible({ timeout: 10000 });
    const mobileOtpMatch = (await mobileBanner.textContent())?.match(/(\d{6})/);
    expect(mobileOtpMatch?.[1]).toBeTruthy();
    const mobileOtp = mobileOtpMatch![1];

    for (let i = 0; i < 6; i++) {
      await page.getByLabel(`Verification digit ${i + 1}`).fill(mobileOtp[i]);
    }
    await page.getByRole("button", { name: "Verify Mobile OTP" }).click();
    await expect(page.getByText("Account Activated", { exact: true })).toBeVisible({
      timeout: 10000,
    });

    // 5. Login establishes persisted HttpOnly session and redirects to /dashboard
    await page.getByRole("link", { name: /Continue to Sign In/i }).click();
    await expect(page).toHaveURL(/\/login$/, { timeout: 10000 });
    await page.getByLabel("Email Address or Mobile Number").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(initialPassword);
    await page.getByRole("button", { name: /^Sign In$/i }).click();

    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });
    await expect(
      page.getByRole("heading", { name: "Cloud Intelligence Overview" })
    ).toBeVisible({ timeout: 10000 });
    await page.reload({ waitUntil: "load" });
    await expect(
      page.getByRole("heading", { name: "Cloud Intelligence Overview" })
    ).toBeVisible({ timeout: 10000 });

    // 6. Logout from dashboard revokes session and redirects to /login
    await page.getByRole("button", { name: /Open user profile menu/i }).click();
    await page.getByRole("button", { name: /^Sign Out$/i }).click();
    await expect(page).toHaveURL(/\/login$/, { timeout: 10000 });
    await expect(page.getByRole("heading", { name: "Sign In to ARGYRON" })).toBeVisible({
      timeout: 10000,
    });

    // 7. Forgot Password -> Reset Password -> Sign In redirects to /dashboard with new password
    await page.getByRole("link", { name: "Forgot Password?" }).click();
    await expect(page).toHaveURL(/\/forgot-password$/, { timeout: 10000 });
    await page.getByLabel("Registered Work Email").fill(email);
    await page.getByRole("button", { name: "Send Recovery Instructions" }).click();
    await expect(page.getByText("Recovery Request Processed")).toBeVisible({ timeout: 10000 });
    await page.getByRole("link", { name: /Continue to Reset Password/i }).click();

    await expect(page).toHaveURL(/\/reset-password$/, { timeout: 10000 });
    await page.getByLabel("New Password", { exact: true }).fill(rotatedPassword);
    await page.getByLabel("Confirm New Password", { exact: true }).fill(rotatedPassword);
    await page.getByRole("button", { name: "Update Password" }).click();

    await expect(page).toHaveURL(/\/reset-password-success/, { timeout: 10000 });
    await expect(
      page.getByRole("heading", { name: "Password Reset Successful" })
    ).toBeVisible();

    await page.getByRole("link", { name: "Return to Sign In" }).click();
    await page.getByLabel("Email Address or Mobile Number").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(rotatedPassword);
    await page.getByRole("button", { name: /^Sign In$/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });
    await expect(
      page.getByRole("heading", { name: "Cloud Intelligence Overview" })
    ).toBeVisible({ timeout: 10000 });
    await page.getByRole("button", { name: /Open user profile menu/i }).click();
    await page.getByRole("button", { name: /^Sign Out$/i }).click();
    await expect(page).toHaveURL(/\/login$/, { timeout: 10000 });
    await expect(page.getByRole("heading", { name: "Sign In to ARGYRON" })).toBeVisible();
  });
});
