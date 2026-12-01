import * as React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import HomePage from "@/app/page";

vi.mock("next/dynamic", () => ({
  default: () => {
    const MockDynamic = () => (
      <div data-testid="mock-3d-twin">Mocked 3D Twin Canvas</div>
    );
    return MockDynamic;
  },
}));

vi.mock("@/components/argyron/echarts-box", () => ({
  EChartsBox: ({ ariaLabel }: { ariaLabel: string }) => (
    <div data-testid="mock-echarts-box" role="img" aria-label={ariaLabel} />
  ),
}));

if (typeof window !== "undefined") {
  if (!window.IntersectionObserver) {
    window.IntersectionObserver = class IntersectionObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
      readonly root = null;
      readonly rootMargin = "";
      readonly thresholds = [];
    } as unknown as typeof IntersectionObserver;
  }

  if (!window.matchMedia) {
    window.matchMedia = (query: string) =>
      ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList;
  }
}

describe("ARGYRON Landing Page & Arrival Experience", () => {
  it("plays initial white arrival exclusively first, then opens landing content on completion", async () => {
    window.history.replaceState(null, "", "/");
    render(<HomePage />);

    expect(screen.getByLabelText("ARGYRON Introduction Sequence")).toBeInTheDocument();
    expect(screen.getByText("Beyond what is visible")).toBeInTheDocument();
    expect(screen.queryByText("Beyond what is known")).not.toBeInTheDocument();
    expect(screen.queryByText("Beyond monitoring")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Skip/i }));

    await waitFor(
      () => {
        expect(
          screen.queryByLabelText("ARGYRON Introduction Sequence")
        ).not.toBeInTheDocument();
      },
      { timeout: 6000 }
    );
  }, 30000);

  it("renders brand identity, hero headline, and all five intelligence domains", () => {
    window.history.replaceState(null, "", "/?intro=0");
    render(<HomePage />);

    expect(screen.getAllByText("ARGYRON").length).toBeGreaterThan(0);
    expect(
      screen.getByText((_content, element) =>
        element?.tagName === "H1" &&
        element.textContent?.includes("Tomorrow is Already") === true &&
        element.textContent?.includes("in Your Telemetry") === true
      )
    ).toBeInTheDocument();

    expect(screen.getByText(/01 · FinOps Intelligence/i)).toBeInTheDocument();
    expect(screen.getByText(/02 · Cloud Security Intelligence/i)).toBeInTheDocument();
    expect(screen.getByText(/03 · SRE & Reliability Intelligence/i)).toBeInTheDocument();
    expect(screen.getByText(/04 · Infrastructure Digital Twin/i)).toBeInTheDocument();
    expect(screen.getByText(/05 · AI Operations Intelligence/i)).toBeInTheDocument();
    expect(screen.getByText("© 2026 ARGYRON. All rights reserved.")).toBeInTheDocument();
  }, 15000);

  it("supports interactive state switches across all five intelligence domains", async () => {
    window.history.replaceState(null, "", "/?intro=0");
    render(<HomePage />);

    fireEvent.click(screen.getByRole("button", { name: "prod-core" }));
    fireEvent.click(screen.getByRole("button", { name: /Forecast & Anomaly/i }));
    expect(screen.getByText(/Anomaly Indicator · us-east-1/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Simulate Dependency Drift/i }));
    expect(screen.getByText(/Tail Variance Elevated/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^2D$/i }));
    expect(
      await screen.findByText(
        "AWS Organization Boundary (2 Active Regions)",
        {},
        { timeout: 6000 }
      )
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "INV-198" }));
    expect(screen.getByText(/CORRELATION CORE · INV-198/i)).toBeInTheDocument();
  }, 15000);

  it("wires Sign In to /login, Get Started to /signup, and opens legal modals", () => {
    window.history.replaceState(null, "", "/?intro=0");
    render(<HomePage />);

    const getStartedLinks = screen.getAllByRole("link", {
      name: /Get Started/i,
    });
    expect(getStartedLinks.length).toBeGreaterThan(0);
    expect(getStartedLinks[0]).toHaveAttribute("href", "/signup");

    const signInLinks = screen.getAllByRole("link", { name: /^Sign In$/i });
    expect(signInLinks.length).toBeGreaterThan(0);
    expect(signInLinks[0]).toHaveAttribute("href", "/login");

    fireEvent.click(screen.getByRole("button", { name: "Privacy Policy" }));
    expect(screen.getByText("Privacy Policy Overview")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Close modal/i }));

    fireEvent.click(screen.getByRole("button", { name: "Terms of Service" }));
    expect(screen.getByText("Terms of Service Overview")).toBeInTheDocument();
  }, 15000);
});
