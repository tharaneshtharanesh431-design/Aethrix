import { test, expect } from "@playwright/test";
import path from "node:path";

const BASE_URL = (process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000").trim();
const SCREENSHOT_DIR = (process.env.SCREENSHOT_DIR || "").trim();

test.use({
  channel: "chrome",
  viewport: { width: 1440, height: 900 },
});

test.describe("ARGYRON Public Landing Page & Arrival Sequence", () => {
  test("plays cloudscape sequential arrival animation and verifies all landing sections on desktop and mobile", async ({
    page,
  }) => {
    test.setTimeout(60000);
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("pageerror", (err) => {
      pageErrors.push(err.message);
    });

    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });

    // 1. Verify cloudscape-background sequential arrival animation with white typography
    const arrivalOverlay = page.getByLabel("ARGYRON Introduction Sequence");
    await expect(arrivalOverlay).toBeVisible();

    const bgImage = arrivalOverlay.locator('img[src*="arrival-bg.jpg"]');
    await expect(bgImage).toBeAttached();
    await expect
      .poll(() =>
        bgImage.evaluate(
          (img: HTMLImageElement) => img.complete && img.naturalWidth > 0
        )
      )
      .toBe(true);

    const seq1 = arrivalOverlay.getByText("Beyond what is visible");
    await expect(seq1).toBeVisible({ timeout: 3500 });
    await expect
      .poll(async () =>
        parseFloat(await seq1.evaluate((el) => getComputedStyle(el).opacity))
      )
      .toBeGreaterThan(0.92);
    const fontColor = await seq1.evaluate((el) => getComputedStyle(el).color);
    expect(fontColor).toBe("rgb(255, 255, 255)");
    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "arrival-seq1.png"),
      });
    }
    await expect(arrivalOverlay.getByText("Beyond what is known")).toHaveCount(0);
    await expect(arrivalOverlay.getByText("Beyond monitoring")).toHaveCount(0);

    await expect(arrivalOverlay.getByText("Beyond what is known")).toBeVisible({
      timeout: 5500,
    });
    await expect(arrivalOverlay.getByText("Beyond what is visible")).toHaveCount(0);

    await expect(arrivalOverlay.getByText("Beyond monitoring")).toBeVisible({
      timeout: 5500,
    });
    await expect(arrivalOverlay.getByText("Beyond what is known")).toHaveCount(0);

    await expect(arrivalOverlay.getByText("Try", { exact: true })).toBeVisible({
      timeout: 5500,
    });
    await expect(arrivalOverlay.getByText("ARGYRON", { exact: true })).toBeVisible({
      timeout: 5500,
    });
    const tagline = arrivalOverlay.getByText("Intelligence Beyond The Visible");
    await expect(tagline).toBeVisible({ timeout: 5500 });
    await expect
      .poll(async () =>
        parseFloat(await tagline.evaluate((el) => getComputedStyle(el).opacity))
      )
      .toBeGreaterThan(0.9);
    await page.waitForTimeout(250);

    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "arrival-brand.png"),
      });
    }

    // Wait for seamless transition into dark landing page and opening Hero reveal
    await expect(arrivalOverlay).toBeHidden({ timeout: 6500 });
    await page.waitForTimeout(900);

    // 2. Verify Hero, Brand, Typography, and No Legacy Name
    await expect(page.locator("h1")).toContainText("Tomorrow is Already");
    await expect(page.locator("h1")).toContainText("in Your Telemetry");

    const bodyText = await page.evaluate(() => document.body.innerText);
    expect(bodyText).toContain("ARGYRON");
    expect(bodyText.toUpperCase()).not.toContain("AXIOMA");
    expect(bodyText).toContain("© 2026 ARGYRON. All rights reserved.");

    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(desktopOverflow).toBe(false);

    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "desktop-hero.png"),
      });
    }

    // 3. Navbar Platform & Intelligence dropdowns
    await page.getByRole("button", { name: "Platform" }).first().click();
    await expect(page.getByText("ARGYRON Platform").first()).toBeVisible();
    await page.getByRole("button", { name: "Intelligence" }).first().click();
    await expect(page.getByText("Five Intelligence Domains").first()).toBeVisible();
    await page.getByRole("button", { name: /FinOps Intelligence/i }).first().click();
    await page.waitForTimeout(600);

    // 4. FinOps ECharts & Account Scope
    const finopsSection = page.locator("#finops");
    await finopsSection.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await page.waitForTimeout(800);
    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "desktop-finops-sankey.png"),
      });
    }
    await finopsSection.getByRole("button", { name: "Forecast & Anomaly" }).click();
    await finopsSection.getByRole("button", { name: "prod-core", exact: true }).click();
    await page.waitForTimeout(800);
    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "desktop-finops.png"),
      });
    }

    // 5. Security Posture & Blast-Radius Explorer
    const securitySection = page.locator("#security");
    await securitySection.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await page.waitForTimeout(600);
    await securitySection.getByRole("button", { name: "Guarded", exact: true }).click();
    await securitySection.getByRole("button", { name: "All", exact: true }).click();
    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "desktop-security.png"),
      });
    }

    // 6. SRE Observability & ECharts Latency
    const sreSection = page.locator("#sre");
    await sreSection.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await sreSection.getByRole("button", { name: "Simulate Dependency Drift" }).click();
    await page.waitForTimeout(750);
    await expect(sreSection.getByText("Tail Variance Elevated")).toBeVisible();
    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "desktop-sre.png"),
      });
    }

    // 7. Infrastructure Digital Twin (3D Camera Presets + 2D Toggle)
    const twinSection = page.locator("#digital-twin");
    await twinSection.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await page.waitForTimeout(900);
    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "desktop-twin.png"),
      });
    }
    await twinSection.getByRole("button", { name: "2D", exact: true }).click();
    await expect(
      twinSection.getByText("AWS Organization Boundary (2 Active Regions)")
    ).toBeVisible();
    await twinSection.getByRole("button", { name: "3D", exact: true }).click();

    // 8. AI Operations Investigator (4-Stage + History Switch)
    const aiSection = page.locator("#ai-ops");
    await aiSection.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await aiSection.getByRole("button", { name: "INV-198" }).click();
    await aiSection.getByRole("button", { name: /03\. Root-Cause Hypothesis/i }).click();
    await page.waitForTimeout(600);
    await expect(aiSection.getByText(/CORRELATION CORE · INV-198/i)).toBeVisible();
    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "desktop-aiops.png"),
      });
    }

    // 9. Footer Legal Modal, Mobile Viewport, and Auth Routing
    const footer = page.locator("footer");
    await footer.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "desktop-footer.png"),
      });
    }

    await footer.getByRole("button", { name: "Privacy Policy" }).click();
    await expect(page.getByText("Privacy Policy Overview")).toBeVisible();
    await page.getByRole("button", { name: "Close modal" }).click();

    // 10. Mobile Viewport Verification (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(600);

    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(mobileOverflow).toBe(false);

    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "mobile-hero.png"),
      });
    }

    await page.getByRole("button", { name: "Open navigation menu" }).click();
    await expect(page.getByRole("button", { name: "Close navigation menu" })).toBeVisible();

    // Verify Landing Sign In -> /login and Get Started -> /signup navigation
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("link", { name: "Sign In" }).first().click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(
      page.getByRole("heading", { name: "Sign In to ARGYRON" })
    ).toBeVisible();

    await page.goBack();
    await page.getByRole("link", { name: "Get Started" }).first().click();
    await expect(page).toHaveURL(/\/signup$/);
    await expect(
      page.getByRole("heading", { name: "Create Your ARGYRON Account" })
    ).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
