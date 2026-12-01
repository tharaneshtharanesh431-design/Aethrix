import * as React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const pushMock = vi.fn();
const replaceMock = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/login",
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
  useSearchParams: () => new URLSearchParams(),
}));

import { QueryProvider } from "@/providers/query-provider";

import { authApi, AuthApiError } from "@/lib/auth-api";

vi.spyOn(authApi, "startOAuthAuthorize").mockResolvedValue({
  configured: false,
  message: "OAuth provider is not yet configured in this environment.",
});
vi.spyOn(authApi, "getVerificationStatus").mockRejectedValue(
  new Error("No ticket")
);

import { AuthShell } from "@/components/argyron/auth/auth-shell";
import LoginPage from "@/app/(auth)/login/page";
import SignUpPage from "@/app/(auth)/signup/page";
import ForgotPasswordPage from "@/app/(auth)/forgot-password/page";
import ResetPasswordPage from "@/app/(auth)/reset-password/page";
import VerifyEmailPage from "@/app/(auth)/verify-email/page";
import VerifyMobilePage from "@/app/(auth)/verify-mobile/page";
import ResetPasswordSuccessPage from "@/app/(auth)/reset-password-success/page";
import AccountVerificationPage from "@/app/(auth)/account-verification/page";
import AccountLinkingPage from "@/app/(auth)/account-linking/page";
import AuthFailedPage from "@/app/(auth)/auth-failed/page";
import AccessDeniedPage from "@/app/(auth)/access-denied/page";
import SessionExpiredPage from "@/app/(auth)/session-expired/page";

describe("ARGYRON Complete Authentication Interface", () => {
  beforeEach(() => {
    pushMock.mockReset();
    replaceMock.mockReset();
    window.sessionStorage.clear();
  });

  it("renders two-column brand experience with all five domains and Auth Flows directory", async () => {
    render(
      <QueryProvider>
        <AuthShell>
          <LoginPage />
        </AuthShell>
      </QueryProvider>
    );

    expect(screen.getAllByText("ARGYRON").length).toBeGreaterThan(0);
    expect(
      screen.getAllByText(/Intelligence Beyond The Visible/i).length
    ).toBeGreaterThan(0);
    expect(
      screen.getByText("Your Personal Cloud Intelligence Fabric")
    ).toBeInTheDocument();
    expect(screen.getByText(/Tomorrow is/i)).toBeInTheDocument();
    expect(
      screen.getByRole("img", {
        name: /ARGYRON five cloud intelligence domains telemetry visualization/i,
      })
    ).toBeInTheDocument();

    expect(
      screen.getAllByRole("link", { name: /Platform Home/i })[0]
    ).toHaveAttribute("href", "/");

    fireEvent.click(screen.getByRole("button", { name: /^FinOps$/i }));
    expect(
      await screen.findByText(
        /Attributes cross-AZ transfer and compute spend/i,
        {},
        { timeout: 6000 }
      )
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Auth Flows \(12\)/i }));
    expect(screen.getByRole("link", { name: "Session Expired" })).toHaveAttribute(
      "href",
      "/session-expired"
    );
  }, 20000);

  it("renders Login with official provider logos, password toggle, validation, and AWS SSO status", async () => {
    render(
      <QueryProvider>
        <LoginPage />
      </QueryProvider>
    );

    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue with GitHub" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue with Microsoft" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue with AWS SSO" })).toBeInTheDocument();

    expect(screen.getByRole("link", { name: "Forgot Password?" })).toHaveAttribute(
      "href",
      "/forgot-password"
    );
    expect(screen.getByRole("link", { name: "Create Account" })).toHaveAttribute(
      "href",
      "/signup"
    );

    const passwordInput = screen.getByLabelText("Password") as HTMLInputElement;
    expect(passwordInput.type).toBe("password");
    fireEvent.click(screen.getByRole("button", { name: /Show password/i }));
    expect(passwordInput.type).toBe("text");

    fireEvent.click(screen.getByRole("button", { name: "Continue with AWS SSO" }));
    expect(screen.getByLabelText("AWS SSO Organization Portal")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText(/AWS.*Not Configured/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /^Sign In$/i }));
    expect(
      screen.getByText("Enter your work email address or mobile number.")
    ).toBeInTheDocument();
  }, 15000);

  it("renders Sign Up with password strength meter, match indicator, legal modal, and provider options", () => {
    render(
      <QueryProvider>
        <SignUpPage />
      </QueryProvider>
    );

    expect(screen.getByRole("button", { name: "Sign up with Google" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign up with GitHub" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign up with Microsoft" })).toBeInTheDocument();

    const passwordField = screen.getByLabelText("Password");
    const confirmField = screen.getByLabelText("Confirm Password");

    fireEvent.change(passwordField, { target: { value: "Telemetry@2026" } });
    expect(screen.getByText("Enterprise Ready")).toBeInTheDocument();

    fireEvent.change(confirmField, { target: { value: "Mismatch123" } });
    expect(screen.getByText("Passwords do not match.")).toBeInTheDocument();

    fireEvent.change(confirmField, { target: { value: "Telemetry@2026" } });
    expect(screen.getByText("Passwords match")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Privacy Policy" }));
    expect(screen.getByText("ARGYRON Privacy Policy")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Close modal/i }));

    expect(screen.getByRole("link", { name: "Sign In" })).toHaveAttribute(
      "href",
      "/login"
    );
  }, 15000);

  it("renders and operates all 10 additional authentication views", async () => {
    const { rerender } = render(<ForgotPasswordPage />);
    expect(screen.getByRole("heading", { name: "Forgot Password" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Mobile SMS OTP/i }));
    expect(screen.getByLabelText("Verified Mobile Number")).toBeInTheDocument();

    rerender(<ResetPasswordPage />);
    expect(screen.getByRole("heading", { name: "Reset Password" })).toBeInTheDocument();
    expect(screen.getByLabelText("Verification Token or Recovery Code")).toBeInTheDocument();

    rerender(<VerifyEmailPage />);
    expect(screen.getByRole("heading", { name: "Email Verification" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Resend Verification/i })).toBeInTheDocument();

    rerender(<VerifyMobilePage />);
    expect(screen.getByRole("heading", { name: "Mobile OTP Verification" })).toBeInTheDocument();
    const firstOtp = screen.getByLabelText("Verification digit 1") as HTMLInputElement;
    fireEvent.paste(firstOtp, {
      clipboardData: { getData: () => "492817" },
    });
    expect((screen.getByLabelText("Verification digit 6") as HTMLInputElement).value).toBe("7");

    rerender(<ResetPasswordSuccessPage />);
    expect(
      screen.getByRole("heading", { name: "Password Reset Successful" })
    ).toBeInTheDocument();

    rerender(<AccountVerificationPage />);
    expect(
      screen.getByRole("heading", { name: "Account Verification" })
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/Enterprise Email Confirmation/i)
    ).toBeInTheDocument();

    rerender(<AccountLinkingPage />);
    expect(
      screen.getByRole("heading", { name: "Link External Identity" })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /GitHub Enterprise/i }));
    expect(
      screen.getByRole("button", { name: /Confirm & Link GitHub Enterprise/i })
    ).toBeInTheDocument();

    rerender(<AuthFailedPage />);
    expect(
      screen.getByRole("heading", { name: "Authentication Failed" })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "SSO Handshake" }));
    expect(screen.getByText("OIDC_CALLBACK_REJECTED")).toBeInTheDocument();

    rerender(<AccessDeniedPage />);
    expect(screen.getByRole("heading", { name: "Access Denied" })).toBeInTheDocument();
    expect(screen.getByText("POLICY_BOUNDARY_RESTRICTED")).toBeInTheDocument();

    rerender(<SessionExpiredPage />);
    expect(screen.getByRole("heading", { name: "Session Expired" })).toBeInTheDocument();
    expect(screen.getByText("SESSION_TTL_ELAPSED")).toBeInTheDocument();
  });

  it("verifies cookie-backed /api/v1/auth/me after login before redirecting and surfaces cookie failures", async () => {
    const sampleUser = {
      id: "user-1",
      username: "ops.lead",
      email: "ops@argyron.ai",
      mobile_number: "+14155550199",
      status: "ACTIVE",
      email_verified: true,
      mobile_verified: true,
      created_at: "2026-11-30T05:00:00Z",
    };
    const sampleSession = {
      session_id: "sess-1",
      remember_me: true,
      expires_at: "2026-12-30T05:00:00Z",
      last_seen_at: "2026-11-30T05:00:00Z",
    };

    const loginSpy = vi.spyOn(authApi, "login").mockResolvedValue({
      authenticated: true,
      user: sampleUser,
      session: sampleSession,
      csrf_token: "csrf-123",
      message: "Authenticated session established.",
    });
    const meSpy = vi
      .spyOn(authApi, "me")
      .mockRejectedValueOnce(
        new AuthApiError(401, "AUTHENTICATION_REQUIRED", "Authentication required.")
      )
      .mockResolvedValueOnce({
        user: sampleUser,
        session: sampleSession,
      });

    try {
      render(
        <QueryProvider>
          <LoginPage />
        </QueryProvider>
      );

      fireEvent.change(screen.getByLabelText("Email Address or Mobile Number"), {
        target: { value: "ops@argyron.ai" },
      });
      fireEvent.change(screen.getByLabelText("Password"), {
        target: { value: "Enterprise#2026" },
      });
      fireEvent.click(screen.getByRole("button", { name: /^Sign In$/i }));

      expect(
        await screen.findByText("Session Cookie Verification Failed")
      ).toBeInTheDocument();
      expect(replaceMock).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole("button", { name: /^Sign In$/i }));
      await waitFor(() => {
        expect(meSpy).toHaveBeenCalledTimes(2);
        expect(replaceMock).toHaveBeenCalledWith("/dashboard");
      });
    } finally {
      loginSpy.mockRestore();
      meSpy.mockRestore();
    }
  });
});
