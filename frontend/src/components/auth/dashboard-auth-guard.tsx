"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { ArgyronLogoIcon } from "@/components/argyron/brand-mark";
import {
  authApi,
  AuthApiError,
  isUnauthenticatedSessionError,
} from "@/lib/auth-api";
import { Button, buttonVariants } from "@/components/ui/button";
import { AuthenticatedSessionProvider } from "@/lib/auth/session-context";
import { cn } from "@/lib/utils";
import { useDashboardStore } from "@/stores/dashboard-store";

export function DashboardAuthGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const resetOverlays = useDashboardStore((s) => s.resetOverlays);
  const [signingOut, setSigningOut] = React.useState(false);

  const {
    data: sessionData,
    error: sessionError,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => authApi.me(),
    retry: false,
    staleTime: 20_000,
  });

  const isAuthRejected =
    isError && isUnauthenticatedSessionError(sessionError);

  React.useEffect(() => {
    if (isAuthRejected && !signingOut) {
      const target = pathname && pathname.startsWith("/dashboard")
        ? `/login?next=${encodeURIComponent(pathname)}`
        : "/login";
      router.replace(target);
    }
  }, [isAuthRejected, pathname, router, signingOut]);

  const signOut = React.useCallback(async () => {
    setSigningOut(true);
    try {
      await authApi.logout();
    } catch {
      // Clear local session state and redirect even if token already expired
    } finally {
      resetOverlays();
      queryClient.removeQueries({ queryKey: ["auth", "me"] });
      router.replace("/login");
    }
  }, [queryClient, resetOverlays, router]);

  const refreshSession = React.useCallback(async () => {
    await refetch();
  }, [refetch]);

  if (isLoading || (!sessionData && !isError)) {
    return (
      <div className="relative flex min-h-screen items-center justify-center bg-[#030612] px-6 text-[#f8fafc]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_50%_35%,rgba(94,151,255,0.14),transparent_70%)]"
        />
        <div className="argyron-glass-panel relative z-10 flex w-full max-w-sm flex-col items-center rounded-2xl p-8 text-center">
          <ArgyronLogoIcon className="h-10 w-10" />
          <div className="mt-4 inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#8db2ee]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#00D9FF]" />
            <span>Session Verification</span>
          </div>
          <h1 className="mt-2 font-display text-lg font-semibold text-white">
            Opening ARGYRON Workspace
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[#95a6c4]">
            Validating encrypted session boundary and workspace entitlements.
          </p>
          <div className="mt-5 flex items-center gap-2 text-xs text-[#a9cbff]">
            <Loader2 className="h-4 w-4 animate-spin text-[#00D9FF]" />
            <span>Verifying active credentials...</span>
          </div>
        </div>
      </div>
    );
  }

  if (!sessionData && isError && !isAuthRejected) {
    const errorMessage =
      sessionError instanceof AuthApiError
        ? sessionError.message
        : "Unable to verify active session with the ARGYRON authentication service.";
    return (
      <div className="relative flex min-h-screen items-center justify-center bg-[#030612] px-6 text-[#f8fafc]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_50%_35%,rgba(94,151,255,0.14),transparent_70%)]"
        />
        <div className="argyron-glass-panel relative z-10 flex w-full max-w-md flex-col items-center rounded-2xl p-8 text-center">
          <ArgyronLogoIcon className="h-10 w-10" />
          <div className="mt-4 inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#fbbf24]">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>Session Verification Unavailable</span>
          </div>
          <h1 className="mt-2 font-display text-lg font-semibold text-white">
            Unable to Open ARGYRON Workspace
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#95a6c4]">
            {errorMessage}
          </p>
          <div className="mt-6 flex w-full flex-col gap-2.5 sm:flex-row">
            <Button
              type="button"
              variant="default"
              className="flex-1 rounded-xl"
              onClick={() => void refetch()}
            >
              <RefreshCw className="h-4 w-4" />
              <span>Retry Session Check</span>
            </Button>
            <Link
              href={
                pathname && pathname.startsWith("/dashboard")
                  ? `/login?next=${encodeURIComponent(pathname)}`
                  : "/login"
              }
              className={cn(
                buttonVariants({ variant: "secondary" }),
                "flex-1 rounded-xl"
              )}
            >
              Return to Sign In
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (isAuthRejected || !sessionData) {
    return null;
  }

  return (
    <AuthenticatedSessionProvider
      value={{
        sessionData,
        signingOut,
        signOut,
        refreshSession,
      }}
    >
      {children}
    </AuthenticatedSessionProvider>
  );
}
