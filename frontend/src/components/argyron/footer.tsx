"use client";

import * as React from "react";
import Link from "next/link";
import { BrandMark } from "@/components/argyron/brand-mark";
import type { ModalType } from "@/components/argyron/navbar";

interface FooterProps {
  onOpenModal: (modal: Exclude<ModalType, null>) => void;
  onReplayIntro: () => void;
}

export function Footer({ onOpenModal, onReplayIntro }: FooterProps) {
  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <footer className="border-t border-[#84b3ff]/12 bg-[#02050f]">
      <div className="mx-auto max-w-[1200px] px-5 py-14 sm:px-8 sm:py-16">
        <div className="grid gap-10 lg:grid-cols-12">
          {/* Brand Column */}
          <div className="lg:col-span-4">
            <BrandMark size="md" showTagline />
            <p className="mt-4 max-w-xs text-xs leading-relaxed text-[#8599bc]">
              Unifying FinOps, Cloud Security, SRE &amp; Reliability,
              Infrastructure Digital Twin, and AI Operations into one
              evidence-backed cloud intelligence platform.
            </p>
          </div>

          {/* Navigation Columns */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4 lg:col-span-8">
            <div>
              <h4 className="font-mono text-[11px] uppercase tracking-[0.15em] text-[#8db2ee]">
                Platform
              </h4>
              <ul className="mt-3.5 space-y-2.5 text-xs text-[#9cb0d1]">
                <li>
                  <button
                    type="button"
                    onClick={() => scrollTo("platform")}
                    className="transition hover:text-white cursor-pointer"
                  >
                    Unified Overview
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollTo("digital-twin")}
                    className="transition hover:text-white cursor-pointer"
                  >
                    Digital Twin
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollTo("ai-ops")}
                    className="transition hover:text-white cursor-pointer"
                  >
                    AI Investigator
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-mono text-[11px] uppercase tracking-[0.15em] text-[#8db2ee]">
                Solutions
              </h4>
              <ul className="mt-3.5 space-y-2.5 text-xs text-[#9cb0d1]">
                <li>
                  <button
                    type="button"
                    onClick={() => scrollTo("solutions")}
                    className="transition hover:text-white cursor-pointer"
                  >
                    FinOps &amp; Economics
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollTo("solutions")}
                    className="transition hover:text-white cursor-pointer"
                  >
                    Security &amp; Governance
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollTo("solutions")}
                    className="transition hover:text-white cursor-pointer"
                  >
                    SRE &amp; Reliability
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-mono text-[11px] uppercase tracking-[0.15em] text-[#8db2ee]">
                Intelligence
              </h4>
              <ul className="mt-3.5 space-y-2.5 text-xs text-[#9cb0d1]">
                <li>
                  <button
                    type="button"
                    onClick={() => scrollTo("finops")}
                    className="transition hover:text-white cursor-pointer"
                  >
                    FinOps Intelligence
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollTo("security")}
                    className="transition hover:text-white cursor-pointer"
                  >
                    Cloud Security
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollTo("sre")}
                    className="transition hover:text-white cursor-pointer"
                  >
                    SRE &amp; Reliability
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollTo("digital-twin")}
                    className="transition hover:text-white cursor-pointer"
                  >
                    Infrastructure Twin
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollTo("ai-ops")}
                    className="transition hover:text-white cursor-pointer"
                  >
                    AI Operations
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-mono text-[11px] uppercase tracking-[0.15em] text-[#8db2ee]">
                Resources &amp; Access
              </h4>
              <ul className="mt-3.5 space-y-2.5 text-xs text-[#9cb0d1]">
                <li>
                  <button
                    type="button"
                    onClick={() => scrollTo("resources")}
                    className="transition hover:text-white cursor-pointer"
                  >
                    How ARGYRON Works
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={onReplayIntro}
                    className="transition hover:text-white cursor-pointer"
                  >
                    Replay Intro
                  </button>
                </li>
                <li>
                  <Link
                    href="/login"
                    className="transition hover:text-white"
                  >
                    Sign In
                  </Link>
                </li>
                <li>
                  <Link
                    href="/signup"
                    className="transition hover:text-white"
                  >
                    Get Started
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Bottom Legal & Copyright Bar */}
        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-[#84b3ff]/10 pt-7 text-xs text-[#7387aa] sm:flex-row sm:items-center">
          <p>© 2026 ARGYRON. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => onOpenModal("privacy")}
              className="transition hover:text-white cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => onOpenModal("terms")}
              className="transition hover:text-white cursor-pointer"
            >
              Terms of Service
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
