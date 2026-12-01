"use client";

import * as React from "react";
import type { MeResponse } from "@/lib/auth-api";

export interface AuthenticatedSessionContextValue {
  sessionData: MeResponse;
  signingOut: boolean;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthenticatedSessionContext =
  React.createContext<AuthenticatedSessionContextValue | null>(null);

export function AuthenticatedSessionProvider({
  value,
  children,
}: {
  value: AuthenticatedSessionContextValue;
  children: React.ReactNode;
}) {
  return (
    <AuthenticatedSessionContext.Provider value={value}>
      {children}
    </AuthenticatedSessionContext.Provider>
  );
}

export function useAuthenticatedSession(): AuthenticatedSessionContextValue {
  const ctx = React.useContext(AuthenticatedSessionContext);
  if (!ctx) {
    throw new Error(
      "useAuthenticatedSession must be used inside AuthenticatedSessionProvider."
    );
  }
  return ctx;
}
