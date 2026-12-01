"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ChevronDown,
  Compass,
  Cpu,
  DollarSign,
  Layers,
  Menu,
  Network,
  ShieldCheck,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/argyron/brand-mark";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type ModalType = "get-started" | "sign-in" | "privacy" | "terms" | null;

const PLATFORM_ITEMS = [
  {
    id: "platform",
    label: "Unified Cloud Intelligence",
    desc: "Normalized telemetry and dependency graph across five domains",
    icon: Compass,
  },
  {
    id: "digital-twin",
    label: "2D & 3D Infrastructure Twin",
    desc: "AWS organization, region, VPC, and health overlay modeling",
    icon: Network,
  },
  {
    id: "resources",
    label: "Architecture & Governance",
    desc: "Read-only ingestion with human-reviewed AI recommendations",
    icon: ShieldCheck,
  },
];

const INTELLIGENCE_ITEMS = [
  {
    id: "finops",
    label: "FinOps Intelligence",
    desc: "Cost visibility, allocation, forecasting & optimization",
    icon: DollarSign,
  },
  {
    id: "security",
    label: "Cloud Security Intelligence",
    desc: "Posture visibility, findings & blast-radius evidence",
    icon: ShieldCheck,
  },
  {
    id: "sre",
    label: "SRE & Reliability Intelligence",
    desc: "Service health, telemetry traces & root-cause clarity",
    icon: Activity,
  },
  {
    id: "digital-twin",
    label: "Infrastructure Digital Twin",
    desc: "AWS discovery, 2D/3D topology & health overlays",
    icon: Layers,
  },
  {
    id: "ai-ops",
    label: "AI Operations Intelligence",
    desc: "Cross-domain investigator & human-reviewed guidance",
    icon: Cpu,
  },
];

export function Navbar() {
  const [scrolled, setScrolled] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [openMenu, setOpenMenu] = React.useState<"platform" | "intelligence" | null>(
    null
  );
  const navRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  React.useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenMenu(null);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const navigateToSection = (sectionId: string) => {
    setMobileOpen(false);
    setOpenMenu(null);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-40 transition-all duration-300",
        scrolled
          ? "border-b border-[#84b3ff]/16 bg-[#030612]/82 backdrop-blur-xl shadow-[0_12px_36px_-18px_rgba(0,0,0,0.92)]"
          : "border-b border-transparent bg-transparent"
      )}
    >
      <div
        ref={navRef}
        className="mx-auto flex h-[74px] max-w-[1240px] items-center justify-between px-5 sm:px-8"
      >
        {/* Left: Genuine ARGYRON Brand Mark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7cb3ff]/60 rounded-md transition-opacity hover:opacity-90"
          aria-label="ARGYRON Home"
        >
          <BrandMark size="md" />
        </a>

        {/* Center Navigation */}
        <nav
          className="hidden items-center gap-6 lg:gap-8 md:flex"
          aria-label="Primary Navigation"
        >
          {/* Platform Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setOpenMenu((prev) => (prev === "platform" ? null : "platform"))
              }
              aria-expanded={openMenu === "platform"}
              className="group inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[13.5px] font-medium text-[#b9c8e2] transition-colors hover:text-white cursor-pointer"
            >
              <span>Platform</span>
              <ChevronDown
                className={cn(
                  "h-3.5 w-3.5 text-[#87a2cf] transition-transform duration-200",
                  openMenu === "platform" && "rotate-180 text-white"
                )}
              />
            </button>

            <AnimatePresence>
              {openMenu === "platform" ? (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.98 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="argyron-glass-panel absolute left-1/2 top-full mt-3 w-[330px] -translate-x-1/2 rounded-xl p-2"
                >
                  <div className="px-3 py-1.5 text-[10.5px] font-mono uppercase tracking-[0.14em] text-[#7ea3dc]">
                    ARGYRON Platform
                  </div>
                  <div className="mt-1 space-y-0.5">
                    {PLATFORM_ITEMS.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => navigateToSection(item.id)}
                          className="flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-[#111f42]/80 cursor-pointer group"
                        >
                          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#7faeff]/20 bg-[#0a1533] text-[#9ec4ff] group-hover:border-[#8cb9ff]/40 group-hover:text-white">
                            <Icon className="h-3.5 w-3.5" />
                          </div>
                          <div>
                            <div className="text-[13px] font-medium text-white">
                              {item.label}
                            </div>
                            <div className="mt-0.5 text-[11.5px] leading-snug text-[#8da1c4]">
                              {item.desc}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={() => navigateToSection("solutions")}
            className="rounded-lg px-2 py-1.5 text-[13.5px] font-medium text-[#b9c8e2] transition-colors hover:text-white cursor-pointer"
          >
            Solutions
          </button>

          {/* Intelligence Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setOpenMenu((prev) =>
                  prev === "intelligence" ? null : "intelligence"
                )
              }
              aria-expanded={openMenu === "intelligence"}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[13.5px] font-medium text-[#b9c8e2] transition-colors hover:text-white cursor-pointer"
            >
              <span>Intelligence</span>
              <ChevronDown
                className={cn(
                  "h-3.5 w-3.5 text-[#87a2cf] transition-transform duration-200",
                  openMenu === "intelligence" && "rotate-180 text-white"
                )}
              />
            </button>

            <AnimatePresence>
              {openMenu === "intelligence" ? (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.98 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="argyron-glass-panel absolute left-1/2 top-full mt-3 w-[350px] -translate-x-1/2 rounded-xl p-2"
                >
                  <div className="px-3 py-1.5 text-[10.5px] font-mono uppercase tracking-[0.14em] text-[#7ea3dc]">
                    Five Intelligence Domains
                  </div>
                  <div className="mt-1 space-y-0.5">
                    {INTELLIGENCE_ITEMS.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => navigateToSection(item.id)}
                          className="flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-[#111f42]/80 cursor-pointer group"
                        >
                          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#7faeff]/20 bg-[#0a1533] text-[#9ec4ff] group-hover:border-[#8cb9ff]/40 group-hover:text-white">
                            <Icon className="h-3.5 w-3.5" />
                          </div>
                          <div>
                            <div className="text-[13px] font-medium text-white">
                              {item.label}
                            </div>
                            <div className="mt-0.5 text-[11.5px] leading-snug text-[#8da1c4]">
                              {item.desc}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={() => navigateToSection("resources")}
            className="rounded-lg px-2 py-1.5 text-[13.5px] font-medium text-[#b9c8e2] transition-colors hover:text-white cursor-pointer"
          >
            Resources
          </button>
        </nav>

        {/* Right Actions */}
        <div className="hidden items-center gap-3.5 md:flex">
          <Link
            href="/login"
            className="rounded-lg px-3 py-1.5 text-[13.5px] font-medium text-[#d2def2] transition-colors hover:bg-white/[0.04] hover:text-white"
          >
            Sign In
          </Link>
          <Link
            href="/signup"
            className={cn(
              buttonVariants({ variant: "navCta", size: "sm" }),
              "rounded-lg px-4 h-9"
            )}
          >
            Get Started
          </Link>
        </div>

        {/* Mobile Menu Trigger */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileOpen}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#84b3ff]/20 bg-[#081024]/80 text-[#dbe7ff] md:hidden cursor-pointer"
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden border-b border-[#84b3ff]/14 bg-[#040817]/95 backdrop-blur-xl md:hidden"
          >
            <div className="space-y-4 px-5 py-5">
              <div className="grid gap-1">
                <button
                  type="button"
                  onClick={() => navigateToSection("platform")}
                  className="rounded-lg px-3 py-2 text-left text-sm font-medium text-[#d2def2] hover:bg-[#0d1936] hover:text-white cursor-pointer"
                >
                  Platform
                </button>
                <button
                  type="button"
                  onClick={() => navigateToSection("solutions")}
                  className="rounded-lg px-3 py-2 text-left text-sm font-medium text-[#d2def2] hover:bg-[#0d1936] hover:text-white cursor-pointer"
                >
                  Solutions
                </button>
                <button
                  type="button"
                  onClick={() => navigateToSection("intelligence")}
                  className="rounded-lg px-3 py-2 text-left text-sm font-medium text-[#d2def2] hover:bg-[#0d1936] hover:text-white cursor-pointer"
                >
                  Intelligence
                </button>
                <div className="ml-3 space-y-1 border-l border-[#7aa8ff]/18 pl-3">
                  {INTELLIGENCE_ITEMS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateToSection(item.id)}
                      className="block w-full rounded-md px-2 py-1.5 text-left text-xs text-[#92a8cc] hover:text-white cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => navigateToSection("resources")}
                  className="rounded-lg px-3 py-2 text-left text-sm font-medium text-[#d2def2] hover:bg-[#0d1936] hover:text-white cursor-pointer"
                >
                  Resources
                </button>
              </div>

              <div className="flex items-center gap-3 border-t border-white/10 pt-4">
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className={cn(buttonVariants({ variant: "secondary" }), "flex-1")}
                >
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  onClick={() => setMobileOpen(false)}
                  className={cn(buttonVariants({ variant: "navCta" }), "flex-1")}
                >
                  Get Started
                </Link>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </header>
  );
}
