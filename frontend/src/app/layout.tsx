import type { Metadata } from "next";
import { QueryProvider } from "@/providers/query-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "ARGYRON — Intelligence Beyond The Visible",
  description:
    "AI-powered Cloud Intelligence Platform unifying FinOps, Cloud Security, SRE & Reliability, Infrastructure Digital Twin, and AI Operations into one evidence-backed view.",
  icons: {
    icon: "/icon.svg",
    shortcut: "/icon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark scroll-smooth">
      <body className="min-h-screen bg-[#030612] text-[#f8fafc] antialiased selection:bg-[#5e97ff]/30 selection:text-white">
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
