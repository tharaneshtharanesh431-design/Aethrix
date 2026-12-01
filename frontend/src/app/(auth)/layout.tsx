import * as React from "react";
import { AuthShell } from "@/components/argyron/auth/auth-shell";

export default function AuthGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AuthShell>{children}</AuthShell>;
}
