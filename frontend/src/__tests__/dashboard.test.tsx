import * as React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const pushMock = vi.fn();
const replaceMock = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/dynamic", () => ({
  default: () => {
    const MockDynamic = () => (
      <div data-testid="mock-3d-twin">Mocked 3D Twin Canvas</div>
    );
    return MockDynamic;
  },
}));

vi.mock("@xyflow/react", () => ({
  ReactFlow: ({
    children,
    nodes,
  }: {
    children?: React.ReactNode;
    nodes?: Array<{ id: string; data?: { spec?: { label?: string } } }>;
  }) => (
    <div data-testid="mock-react-flow">
      {nodes?.map((n) => (
        <span key={n.id}>{n.data?.spec?.label}</span>
      ))}
      {children}
    </div>
  ),
  Background: () => <div />,
  Controls: () => <div />,
  MiniMap: () => <div />,
  Handle: () => <div />,
  Position: { Top: "top", Bottom: "bottom" },
  MarkerType: { ArrowClosed: "arrowclosed" },
}));

vi.mock("@/components/argyron/echarts-box", () => ({
  EChartsBox: ({ ariaLabel }: { ariaLabel: string }) => (
    <div data-testid="mock-echarts-box" role="img" aria-label={ariaLabel} />
  ),
}));

if (typeof window !== "undefined") {
  if (!window.ResizeObserver) {
    window.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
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

import { QueryProvider } from "@/providers/query-provider";
import { DashboardAuthGuard } from "@/components/auth/dashboard-auth-guard";
import { DashboardShell } from "@/components/navigation/dashboard-shell";
import DashboardOverviewPage from "@/app/dashboard/page";
import { authApi, AuthApiError, type MeResponse } from "@/lib/auth-api";

const SAMPLE_ME: MeResponse = {
  user: {
    id: "user-123",
    username: "ops.lead",
    email: "ops@argyron.ai",
    mobile_number: "+14155550199",
    status: "ACTIVE",
    email_verified: true,
    mobile_verified: true,
    created_at: "2026-11-29T10:00:00Z",
  },
  session: {
    session_id: "sess-123",
    remember_me: true,
    expires_at: "2026-12-29T10:00:00Z",
    last_seen_at: "2026-11-29T10:30:00Z",
  },
};

describe("ARGYRON Authenticated Dashboard", () => {
  beforeEach(() => {
    pushMock.mockReset();
    replaceMock.mockReset();
    vi.restoreAllMocks();
  });

  it("redirects unauthenticated visitors on /dashboard to /login and blocks dashboard content", async () => {
    vi.spyOn(authApi, "me").mockRejectedValueOnce(
      new AuthApiError(401, "AUTHENTICATION_REQUIRED", "Sign in required.")
    );

    render(
      <QueryProvider>
        <DashboardAuthGuard>
          <div>Protected Dashboard Secret Content</div>
        </DashboardAuthGuard>
      </QueryProvider>
    );

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/login?next=%2Fdashboard");
    });
    expect(
      screen.queryByText("Protected Dashboard Secret Content")
    ).not.toBeInTheDocument();
  });

  it("renders Cloud Intelligence Overview with honest AWS disconnected state, all visualizations, and working sign out", async () => {
    vi.spyOn(authApi, "me").mockResolvedValue(SAMPLE_ME);
    const logoutSpy = vi
      .spyOn(authApi, "logout")
      .mockResolvedValue({ logged_out: true, message: "Signed out." });

    render(
      <QueryProvider>
        <DashboardAuthGuard>
          <DashboardShell>
            <DashboardOverviewPage />
          </DashboardShell>
        </DashboardAuthGuard>
      </QueryProvider>
    );

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Cloud Intelligence Overview" })
      ).toBeInTheDocument();
    });

    // Honest disconnected AWS state assertions
    expect(
      screen.getAllByText(/AWS CONNECTION STATUS: NOT CONNECTED/i).length
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("—").length).toBeGreaterThan(5);
    expect(screen.getAllByText(/No telemetry available\./i).length).toBeGreaterThan(
      0
    );

    // All 5 intelligence domain summary cards & core panels
    expect(screen.getAllByText("FinOps Intelligence").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Cloud Security").length).toBeGreaterThan(0);
    expect(screen.getAllByText("SRE & Reliability").length).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Infrastructure Digital Twin").length
    ).toBeGreaterThan(0);
    expect(
      screen.getByText("AI Operations Intelligence")
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", { name: "Unified Infrastructure Graph" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Financial Telemetry Lens" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: /Security Posture & Blast-Radius Explorer/i,
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: /Dependency & Telemetry Propagation/i,
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "Intelligence Activity Timeline",
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "AI Investigator Insights" })
    ).toBeInTheDocument();

    // Verify Sign Out menu action invokes authApi.logout and redirects to /login
    fireEvent.click(screen.getByRole("button", { name: /Open user profile menu/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Sign Out$/i }));

    await waitFor(() => {
      expect(logoutSpy).toHaveBeenCalledTimes(1);
      expect(replaceMock).toHaveBeenCalledWith("/login");
    });
  });

  it("shows recoverable session unavailability panel instead of looping to /login on non-auth backend errors", async () => {
    vi.spyOn(authApi, "me").mockRejectedValueOnce(
      new AuthApiError(
        503,
        "BACKEND_UNAVAILABLE",
        "Unable to reach the ARGYRON authentication backend."
      )
    );

    render(
      <QueryProvider>
        <DashboardAuthGuard>
          <div>Protected Dashboard Secret Content</div>
        </DashboardAuthGuard>
      </QueryProvider>
    );

    expect(
      await screen.findByRole("heading", {
        name: "Unable to Open ARGYRON Workspace",
      })
    ).toBeInTheDocument();
    expect(replaceMock).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /Retry Session Check/i })).toBeInTheDocument();
    expect(
      screen.queryByText("Protected Dashboard Secret Content")
    ).not.toBeInTheDocument();
  });
});
