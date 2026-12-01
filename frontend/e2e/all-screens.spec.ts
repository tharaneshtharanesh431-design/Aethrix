import { test, expect } from "@playwright/test";
import path from "node:path";

const BASE_URL = (process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000").trim();
const SCREENSHOT_DIR = (process.env.SCREENSHOT_DIR || "").trim();

async function capture(page: import("@playwright/test").Page, filename: string) {
  if (!SCREENSHOT_DIR) return;
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, filename),
    caret: "initial",
  });
}

test.use({
  channel: "chrome",
  viewport: { width: 1440, height: 900 },
});

test.describe("ARGYRON Complete Application All-Screens E2E Suite", () => {
  test("verifies auth diagnostics, pricing-to-checkout flow, billing transactions, governance, RBAC, all telemetry modules, settings, and mobile responsiveness", async ({
    page,
  }) => {
    test.setTimeout(240000);

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const failedUrls: string[] = [];
    let allowUnauthMeProbe = true;
    let allowExpected501Pay = false;

    page.on("console", (msg) => {
      if (msg.type() !== "error") return;
      const locUrl = msg.location()?.url ?? "";
      const text = msg.text();
      if (
        allowUnauthMeProbe &&
        locUrl.includes("/api/v1/auth/me") &&
        text.includes("401")
      ) {
        return;
      }
      if (
        allowExpected501Pay &&
        (locUrl.includes("/api/v1/billing/invoices/") || text.includes("501"))
      ) {
        return;
      }
      consoleErrors.push(`${text} [${locUrl || "unknown"}]`);
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("response", (res) => {
      if (res.status() < 400) return;
      const url = res.url();
      if (allowUnauthMeProbe && res.status() === 401 && url.includes("/api/v1/auth/me")) {
        return;
      }
      if (
        allowExpected501Pay &&
        res.status() === 501 &&
        url.includes("/api/v1/billing/invoices/") &&
        url.endsWith("/pay")
      ) {
        return;
      }
      failedUrls.push(`${res.status()} ${url}`);
    });

    // 1. Auth Diagnostic & Account Linking Routes
    await page.goto(
      `${BASE_URL}/auth-failed?mode=oauth&code=OIDC_TOKEN_EXCHANGE_FAILED&message=${encodeURIComponent(
        "OIDC state verification rejected."
      )}`,
      { waitUntil: "load" }
    );
    await expect(
      page.getByRole("heading", { name: /^Authentication Failed$/i })
    ).toBeVisible({ timeout: 10000 });
    await expect(page.getByText("OIDC_TOKEN_EXCHANGE_FAILED")).toBeVisible();
    await capture(page, "auth-diagnostics-desktop.png");

    await page.goto(`${BASE_URL}/access-denied?scope=billing%3Aadmin&role=VIEWER`, {
      waitUntil: "load",
    });
    await expect(
      page.getByRole("heading", { name: /^Access Denied$/i })
    ).toBeVisible();
    await expect(page.getByText(/billing:admin/)).toBeVisible();

    await page.goto(`${BASE_URL}/account-linking`, { waitUntil: "load" });
    await expect(
      page.getByRole("button", { name: /Confirm & Link Google Workspace/i })
    ).toBeVisible();
    await page.getByRole("button", { name: /GitHub Enterprise/i }).click();
    await expect(
      page.getByRole("button", { name: /Confirm & Link GitHub Enterprise/i })
    ).toBeVisible();
    await capture(page, "account-linking-desktop.png");

    // 2. Unauthenticated /pricing gate (never invents fake prices)
    await page.goto(`${BASE_URL}/pricing`, { waitUntil: "load" });
    await expect(
      page.getByText(/Sign In Required to Load Tenant Plans/i)
    ).toBeVisible({ timeout: 10000 });
    await capture(page, "pricing-gate-desktop.png");

    // Register & activate a real operator in PostgreSQL
    const suffix = `${Date.now()}`;
    const username = `all.op.${suffix.slice(-6)}`;
    const email = `allscreens.${suffix}@argyron.ai`;
    const mobile = `+1415${suffix.slice(-7)}`;
    const password = "All!Argyron#2026";

    const regResp = await page.request.post(`${BASE_URL}/api/v1/auth/register`, {
      data: {
        username,
        email,
        mobile_number: mobile,
        password,
        confirm_password: password,
        accept_terms: true,
        accept_privacy: true,
      },
    });
    expect(regResp.status()).toBe(201);
    const regJson = await regResp.json();
    const emailCode = regJson.email_delivery.development_preview_code as string;
    const smsOtp = regJson.mobile_delivery.development_preview_code as string;
    expect(
      (
        await page.request.post(`${BASE_URL}/api/v1/auth/verify-email`, {
          data: { email, code: emailCode },
        })
      ).status()
    ).toBe(200);
    expect(
      (
        await page.request.post(`${BASE_URL}/api/v1/auth/verify-mobile`, {
          data: { mobile_number: mobile, otp: smsOtp },
        })
      ).status()
    ).toBe(200);

    // Click Sign In to View Pricing -> Login -> lands on /dashboard -> navigate to /pricing via Profile Menu
    await page.getByRole("button", { name: /Sign In to View Pricing/i }).click();
    await expect(page).toHaveURL(/\/login\?next=%2Fpricing/, { timeout: 10000 });
    allowUnauthMeProbe = false;

    await page.getByLabel("Email Address or Mobile Number").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: /^Sign In$/i }).click();

    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });
    await page.getByRole("button", { name: /Open user profile menu/i }).click();
    await page.getByRole("link", { name: /Plans & Billing/i }).click();
    await expect(page).toHaveURL(/\/pricing$/, { timeout: 15000 });
    await expect(
      page.getByRole("heading", { name: /Pricing & Subscription Plans/i })
    ).toBeVisible({ timeout: 15000 });
    await expect(
      page.getByRole("heading", { name: "Enterprise Intelligence" })
    ).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Gateway:\s*Not Configured/i)).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Review Current Plan/i })
    ).toBeVisible();
    await capture(page, "pricing-authenticated-desktop.png");

    // 3. Checkout Flow: Pricing -> Checkout Summary -> Payment Method -> Processing (501) -> Failed -> Success Pending -> Transactions
    await page.getByRole("button", { name: /Select Enterprise Intelligence/i }).click();
    await expect(page).toHaveURL(/\/checkout\?plan=enterprise/, { timeout: 10000 });
    await expect(
      page.getByRole("heading", { name: /Checkout & Subscription Summary/i })
    ).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Provider quote required/i)).toBeVisible();
    await capture(page, "checkout-summary-desktop.png");

    await page
      .getByRole("button", { name: /Confirm Order & Payment Method/i })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: /Confirm & Continue/i }).click();

    await expect(page).toHaveURL(/\/checkout\/payment-method\?plan=enterprise/, {
      timeout: 15000,
    });
    await expect(
      page.getByRole("heading", { name: /Payment Method Configuration/i })
    ).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/No Live Payment Methods Available/i)).toBeVisible();
    // Ensure zero raw card PAN/CVV fields are ever rendered
    expect(
      await page.locator('input[name*="card" i], input[placeholder*="4242"]').count()
    ).toBe(0);
    await capture(page, "checkout-payment-method-desktop.png");

    const pmUrl = new URL(page.url());
    const invoiceId = pmUrl.searchParams.get("invoice_id") || "";
    expect(invoiceId).toBeTruthy();

    allowExpected501Pay = true;
    await page
      .getByRole("button", { name: /Verify Gateway & Initiate Payment/i })
      .click();

    await expect(page).toHaveURL(/\/checkout\/failed/, { timeout: 15000 });
    allowExpected501Pay = false;
    await expect(
      page.getByRole("heading", { name: /Payment Not Processed/i })
    ).toBeVisible();
    await expect(page.getByText("PAYMENT_PROVIDER_NOT_CONFIGURED")).toBeVisible();
    await capture(page, "checkout-failed-desktop.png");

    // Verify /checkout/success never fabricates PAID confirmation when unverified
    await page.goto(
      `${BASE_URL}/checkout/success?invoice_id=${encodeURIComponent(invoiceId)}`,
      { waitUntil: "load" }
    );
    await expect(
      page.getByRole("heading", { name: /No Server Payment Confirmation Recorded/i })
    ).toBeVisible({ timeout: 10000 });
    await capture(page, "checkout-success-pending-desktop.png");

    // Navigate to Billing Transactions & inspect invoice modal
    await page.getByText(/Inspect Invoice Ledger/i).click();
    await expect(page).toHaveURL(/\/dashboard\/billing\/transactions/, {
      timeout: 10000,
    });
    await expect(
      page.getByRole("heading", { name: /Transaction & Invoice History/i })
    ).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/ARGYRON-\d+/i).first()).toBeVisible({
      timeout: 10000,
    });
    await page.getByText(/ARGYRON-\d+/i).first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: /Close modal/i }).click();
    await expect(page.getByRole("dialog")).toBeHidden({ timeout: 5000 });
    await capture(page, "billing-transactions-desktop.png");

    // 4. Organization Multi-Org & Governance Policy + Team RBAC
    await page.goto(`${BASE_URL}/dashboard/organization`, { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { name: /Organization & Tenant Governance/i })
    ).toBeVisible({ timeout: 10000 });
    await page.getByRole("button", { name: /Save Governance Settings/i }).click();
    await expect(
      page.getByText(/Organization governance settings updated cleanly/i)
    ).toBeVisible({ timeout: 10000 });
    await capture(page, "organization-desktop.png");

    await page.goto(`${BASE_URL}/dashboard/team`, { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { name: /Team Management & RBAC/i })
    ).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(username).first()).toBeVisible({ timeout: 10000 });
    await page
      .getByPlaceholder("Invite teammate by enterprise email...")
      .fill(`invitee.${suffix}@argyron.ai`);
    await page.getByRole("button", { name: /Send Invite/i }).click();
    await expect(page.getByText(`invitee.${suffix}@argyron.ai`)).toBeVisible({
      timeout: 10000,
    });
    await capture(page, "team-desktop.png");

    // 5. Integrations, Inventory, Events Audit Log & Intelligence Tabs
    await page.goto(`${BASE_URL}/dashboard/integrations`, { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { name: /Cloud & Telemetry Integrations/i })
    ).toBeVisible({ timeout: 10000 });
    await capture(page, "integrations-desktop.png");

    await page.goto(`${BASE_URL}/dashboard/inventory`, { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { name: /Resource Inventory/i })
    ).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Discovered Assets:\s*—/i)).toBeVisible();

    await page.goto(`${BASE_URL}/dashboard/events`, { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { name: /Activity & Events/i })
    ).toBeVisible({ timeout: 10000 });
    await expect(
      page.getByRole("heading", { name: /Immutable Organization Audit Ledger/i })
    ).toBeVisible({ timeout: 10000 });
    await capture(page, "events-audit-desktop.png");

    await page.goto(`${BASE_URL}/dashboard/finops`, { waitUntil: "load" });
    await page.getByRole("tab", { name: /Budgets & Allocation/i }).click();

    await page.goto(`${BASE_URL}/dashboard/security`, { waitUntil: "load" });
    await page.getByRole("tab", { name: /Blast-Radius Explorer/i }).click();

    await page.goto(`${BASE_URL}/dashboard/reliability`, { waitUntil: "load" });
    await page.getByRole("tab", { name: /Service Health & Alarms/i }).click();
    await page.getByRole("tab", { name: /Metrics Explorer/i }).click();

    await page.goto(`${BASE_URL}/dashboard/digital-twin`, { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { name: /Infrastructure Digital Twin/i })
    ).toBeVisible({ timeout: 10000 });

    await page.goto(`${BASE_URL}/dashboard/investigator`, { waitUntil: "load" });
    await page.getByRole("tab", { name: /Evidence Explorer/i }).click();

    // 6. Settings All 5 Tabs
    await page.goto(`${BASE_URL}/dashboard/settings`, { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { name: /Account & Workspace Settings/i })
    ).toBeVisible({ timeout: 10000 });
    await page.getByRole("button", { name: "Account Settings", exact: true }).click();
    await page.getByRole("button", { name: "Security Settings", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: /Rotate Argon2id Account Password/i })
    ).toBeVisible();
    await capture(page, "settings-security-desktop.png");
    await page.getByRole("button", { name: "Preferences", exact: true }).click();
    await page
      .getByRole("main")
      .getByRole("button", { name: "Notifications", exact: true })
      .click();

    // 7. Global Search Modal
    await page.getByRole("button", { name: /Global workspace search/i }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");

    // 8. Mobile Responsive Layout Verification (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    for (const mobileRoute of [
      {
        url: "/pricing",
        heading: /Pricing & Subscription Plans/i,
        shot: "pricing-mobile.png",
      },
      {
        url: "/checkout?plan=enterprise",
        heading: /Checkout & Subscription Summary/i,
        shot: "",
      },
      {
        url: "/dashboard/billing/transactions",
        heading: /Transaction & Invoice History/i,
        shot: "",
      },
      {
        url: "/dashboard/settings",
        heading: /Account & Workspace Settings/i,
        shot: "settings-mobile.png",
      },
    ]) {
      await page.goto(`${BASE_URL}${mobileRoute.url}`, { waitUntil: "load" });
      await expect(
        page.getByRole("heading", { name: mobileRoute.heading })
      ).toBeVisible({ timeout: 15000 });
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(hasOverflow, `Horizontal overflow on mobile route ${mobileRoute.url}`).toBe(
        false
      );
      if (mobileRoute.shot) {
        await capture(page, mobileRoute.shot);
      }
    }

    expect(failedUrls).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
