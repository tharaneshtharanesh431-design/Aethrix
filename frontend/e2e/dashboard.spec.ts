import { test, expect } from "@playwright/test";
import path from "node:path";

const BASE_URL = (process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000").trim();
const SCREENSHOT_DIR = (process.env.SCREENSHOT_DIR || "").trim();

const SIDEBAR_MODULES: Array<{ label: string; path: string; heading: RegExp }> = [
  { label: "FinOps Intelligence", path: "/dashboard/finops", heading: /FinOps Intelligence/i },
  { label: "Cloud Security", path: "/dashboard/security", heading: /Cloud Security Intelligence/i },
  { label: "SRE & Reliability", path: "/dashboard/reliability", heading: /SRE & Reliability Intelligence/i },
  { label: "Infrastructure Digital Twin", path: "/dashboard/digital-twin", heading: /Infrastructure Digital Twin/i },
  { label: "AI Investigator", path: "/dashboard/investigator", heading: /AI Operations Investigator/i },
  { label: "Integrations", path: "/dashboard/integrations", heading: /Cloud & Telemetry Integrations/i },
  { label: "Resource Inventory", path: "/dashboard/inventory", heading: /Resource Inventory/i },
  { label: "Activity & Events", path: "/dashboard/events", heading: /Activity & Events/i },
  { label: "Organization", path: "/dashboard/organization", heading: /Organization & Tenant Governance/i },
  { label: "Team Management", path: "/dashboard/team", heading: /Team Management/i },
  { label: "Billing & Subscription", path: "/dashboard/billing", heading: /Billing & Subscription/i },
  { label: "Settings", path: "/dashboard/settings", heading: /Account & Workspace Settings/i },
  { label: "Overview", path: "/dashboard", heading: /Cloud Intelligence Overview/i },
];

test.use({
  channel: "chrome",
  viewport: { width: 1440, height: 900 },
});

test.describe("ARGYRON Authenticated Dashboard Suite", () => {
  test("rejects unauthenticated users on /dashboard and executes complete authenticated dashboard navigation & visualization walkthrough", async ({
    page,
  }) => {
    test.setTimeout(120000);

    // 1. Unauthenticated /dashboard access must redirect cleanly to /login
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: "load" });
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/, { timeout: 15000 });
    await expect(page.getByRole("heading", { name: "Sign In to ARGYRON" })).toBeVisible();

    // Register & activate a real user in PostgreSQL via API proxy so console/network monitor stays strictly clean from here on
    const suffix = `${Date.now()}`;
    const username = `dash.op.${suffix.slice(-6)}`;
    const email = `dash.${suffix}@argyron.ai`;
    const mobile = `+1415${suffix.slice(-7)}`;
    const password = "Dash!Argyron#2026";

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
    expect(emailCode).toBeTruthy();
    expect(smsOtp).toBeTruthy();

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

    // Track browser console, page errors, and failed requests during authenticated dashboard usage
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

    // 2. Log in directly from the redirected /login?next=%2Fdashboard URL -> lands on /dashboard
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/);
    await page.getByLabel("Email Address or Mobile Number").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: /^Sign In$/i }).click();

    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });
    await expect(
      page.getByRole("heading", { name: "Cloud Intelligence Overview" })
    ).toBeVisible({ timeout: 15000 });

    // 3. Authenticated /login and /signup redirect appropriately to /dashboard
    await page.goto(`${BASE_URL}/login`, { waitUntil: "load" });
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 10000 });
    await page.goto(`${BASE_URL}/signup`, { waitUntil: "load" });
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 10000 });

    // 4. Refresh persistence & honest disconnected AWS state checks
    await page.reload({ waitUntil: "load" });
    await expect(
      page.getByRole("heading", { name: "Cloud Intelligence Overview" })
    ).toBeVisible({ timeout: 10000 });
    await expect(
      page.getByText(/AWS CONNECTION STATUS: NOT CONNECTED/i).first()
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Unified Infrastructure Graph" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Financial Telemetry Lens" })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Security Posture & Blast-Radius Explorer/i })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Dependency & Telemetry Propagation/i })
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Intelligence Activity Timeline" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "AI Investigator Insights" })).toBeVisible();

    // Interactive checks on overview panels
    await page.getByRole("button", { name: /Propagation Path Model/i }).click();
    await page.getByRole("button", { name: /IAM Principal/i }).click();
    await page.getByRole("button", { name: /Connect AWS Account/i }).first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: /Close modal/i }).click();
    await expect(page.getByRole("dialog")).toBeHidden({ timeout: 5000 });
    await page.evaluate(() => window.scrollTo(0, 0));

    const overflowDesktop = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflowDesktop).toBe(false);

    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "dashboard-overview-desktop.png"),
      });
    }

    // 5. Verify all 13 sidebar navigation routes resolve with zero errors
    const sidebarNav = page.getByRole("navigation", {
      name: "ARGYRON Dashboard Navigation",
    });
    for (const item of SIDEBAR_MODULES) {
      await sidebarNav.getByRole("link", { name: item.label, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`${item.path}$`), { timeout: 15000 });
      await expect(page.getByRole("heading", { name: item.heading })).toBeVisible({
        timeout: 10000,
      });
    }

    // 5b. Live Backend UI Integration Checks (Organizations, Billing, Investigator & AWS STS Challenge)
    await sidebarNav.getByRole("link", { name: "Organization", exact: true }).click();
    await expect(
      page.getByRole("main").getByText("Primary Organization Workspace").first()
    ).toBeVisible({ timeout: 10000 });
    await page.getByPlaceholder("New workspace name...").fill("Staging Cloud");
    await page.getByRole("button", { name: "Add Workspace" }).click();
    await expect(
      page.getByRole("main").getByText("Staging Cloud").first()
    ).toBeVisible({ timeout: 10000 });

    await sidebarNav.getByRole("link", { name: "Billing & Subscription", exact: true }).click();
    await expect(page.getByRole("main").getByText("Starter Workspace").first()).toBeVisible();
    await expect(page.getByRole("main").getByText("Not Configured")).toBeVisible();

    await sidebarNav.getByRole("link", { name: "AI Investigator", exact: true }).click();
    await expect(
      page.getByRole("main").getByText(/GEMINI_API_KEY is not configured/i).first()
    ).toBeVisible({ timeout: 10000 });

    await sidebarNav.getByRole("link", { name: "Overview", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Cloud Intelligence Overview" })).toBeVisible();
    await page.getByRole("button", { name: /Connect AWS Account/i }).first().click();
    await expect(page.getByText(/Step 1 .* Generate STS External ID Challenge/i)).toBeVisible();
    await page.getByPlaceholder("123456789012").fill("123456789012");
    await page.getByRole("button", { name: "Generate External ID" }).click();
    await expect(page.getByText(/Step 2 .* Create Read-Only IAM Role/i)).toBeVisible({ timeout: 10000 });
    await page.getByRole("button", { name: /Close modal/i }).click();
    await expect(page.getByRole("dialog")).toBeHidden({ timeout: 5000 });

    // 6. Responsive Mobile Check (390x844) + Mobile Drawer
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: "load" });
    await expect(
      page.getByRole("heading", { name: "Cloud Intelligence Overview" })
    ).toBeVisible({ timeout: 10000 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      )
    ).toBe(false);

    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "dashboard-overview-mobile.png"),
      });
    }

    // Open mobile sidebar drawer and close cleanly
    await page.getByRole("button", { name: "Open navigation menu" }).click();
    await expect(page.getByRole("button", { name: "Close navigation menu" })).toBeVisible();
    await page.getByRole("button", { name: "Close navigation menu" }).click();

    // Check zero unexpected browser errors prior to final sign-out rejection check
    expect(failedUrls).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);

    // 7. Sign Out from Topbar -> redirects to /login and re-visiting /dashboard rejects
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("button", { name: /Open user profile menu/i }).click();
    await page.getByRole("button", { name: /^Sign Out$/i }).click();
    await expect(page).toHaveURL(/\/login$/, { timeout: 10000 });

    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: "load" });
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/, { timeout: 10000 });
  });
});
