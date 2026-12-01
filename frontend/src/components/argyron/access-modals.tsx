"use client";

import * as React from "react";
import { ArrowRight, CheckCircle2, Lock, Shield, Sparkles } from "lucide-react";
import { ModalDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { ModalType } from "@/components/argyron/navbar";

interface AccessModalsProps {
  activeModal: ModalType;
  onClose: () => void;
}

const DOMAIN_INTERESTS = [
  "FinOps Intelligence",
  "Cloud Security Intelligence",
  "SRE & Reliability Intelligence",
  "Infrastructure Digital Twin",
  "AI Operations Intelligence",
];

export function AccessModals({ activeModal, onClose }: AccessModalsProps) {
  const [submitted, setSubmitted] = React.useState(false);
  const [selectedDomains, setSelectedDomains] = React.useState<string[]>([
    "FinOps Intelligence",
    "AI Operations Intelligence",
  ]);
  const [workEmail, setWorkEmail] = React.useState("");
  const [orgName, setOrgName] = React.useState("");

  const handleClose = () => {
    setSubmitted(false);
    onClose();
  };

  const toggleDomain = (domain: string) => {
    setSelectedDomains((prev) =>
      prev.includes(domain) ? prev.filter((d) => d !== domain) : [...prev, domain]
    );
  };

  const handleRequestSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
  };

  return (
    <>
      <ModalDialog
        open={activeModal === "get-started"}
        onClose={handleClose}
        title={submitted ? "Briefing Request Recorded" : "Start with ARGYRON"}
        description={
          submitted
            ? "Thank you. Your inquiry details have been captured in this preview session."
            : "Preview how ARGYRON connects your cloud telemetry across all five intelligence domains with read-only visibility and human-reviewed governance."
        }
      >
        {submitted ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#7eb0ff]/25 bg-[#091430]/80 p-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#8ec0ff]" />
                <div className="text-sm text-[#cbd8ee]">
                  <p className="font-medium text-white">
                    Public Landing Preview Notice
                  </p>
                  <p className="mt-1 leading-relaxed text-[#95a6c4]">
                    This environment presents the public ARGYRON architecture
                    showcase without live account provisioning. Selected focus
                    areas:{" "}
                    <span className="text-[#dbeafe]">
                      {selectedDomains.length > 0
                        ? selectedDomains.join(", ")
                        : "Full Unified Platform"}
                    </span>
                    .
                  </p>
                </div>
              </div>
            </div>
            <div className="flex justify-end">
              <Button variant="default" onClick={handleClose}>
                Return to Platform Overview
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleRequestSubmit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#b9cae6]">
                  Organization
                </span>
                <input
                  type="text"
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  placeholder="Enterprise Cloud Team"
                  className="h-10 w-full rounded-lg border border-[#7eaaff]/20 bg-[#050b1c] px-3 text-sm text-white placeholder:text-[#5c6e8f] focus:border-[#8cb9ff]/60 focus:outline-none"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#b9cae6]">
                  Work Email
                </span>
                <input
                  type="email"
                  required
                  value={workEmail}
                  onChange={(e) => setWorkEmail(e.target.value)}
                  placeholder="architecture@company.com"
                  className="h-10 w-full rounded-lg border border-[#7eaaff]/20 bg-[#050b1c] px-3 text-sm text-white placeholder:text-[#5c6e8f] focus:border-[#8cb9ff]/60 focus:outline-none"
                />
              </label>
            </div>

            <div>
              <span className="text-xs font-medium text-[#b9cae6]">
                Primary Intelligence Domains
              </span>
              <div className="mt-2 flex flex-wrap gap-2">
                {DOMAIN_INTERESTS.map((domain) => {
                  const selected = selectedDomains.includes(domain);
                  return (
                    <button
                      key={domain}
                      type="button"
                      onClick={() => toggleDomain(domain)}
                      className={`rounded-full border px-3 py-1.5 text-xs transition cursor-pointer ${
                        selected
                          ? "border-[#8ec0ff]/55 bg-[#122552] text-white"
                          : "border-[#7eaaff]/16 bg-[#070e22] text-[#8fa4c8] hover:border-[#7eaaff]/35 hover:text-[#dceaff]"
                      }`}
                    >
                      {domain}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#7eaaff]/14 bg-[#060d20] px-3.5 py-2.5 text-xs text-[#8ea3c6]">
              <span className="inline-flex items-center gap-2">
                <Shield className="h-3.5 w-3.5 text-[#84b3ff]" />
                Read-only cloud posture; human-reviewed AI recommendations
              </span>
            </div>

            <div className="flex items-center justify-end gap-3 pt-1">
              <Button type="button" variant="ghost" onClick={handleClose}>
                Cancel
              </Button>
              <Button type="submit" variant="default">
                Request Architecture Briefing
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </form>
        )}
      </ModalDialog>

      <ModalDialog
        open={activeModal === "sign-in"}
        onClose={onClose}
        title="ARGYRON Workspace Access"
        description="Tenant authentication is enabled for provisioned enterprise workspaces."
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-[#7eaaff]/18 bg-[#070f24] p-4 space-y-2.5">
            <div className="flex items-center gap-2.5 text-sm font-medium text-white">
              <Lock className="h-4 w-4 text-[#8cb9ff]" />
              Organization Tenant Identity
            </div>
            <p className="text-sm leading-relaxed text-[#95a6c4]">
              You are viewing the public ARGYRON landing experience.
              Organization workspace sign-in connects via your provisioned
              identity boundary once an environment is onboarded.
            </p>
          </div>
          <div className="flex items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                onClose();
                const el = document.getElementById("intelligence");
                el?.scrollIntoView({ behavior: "smooth" });
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9cc2ff] hover:text-white cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Explore the five intelligence domains instead
            </button>
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </ModalDialog>

      <ModalDialog
        open={activeModal === "privacy"}
        onClose={onClose}
        title="Privacy Policy Overview"
        description="ARGYRON data stewardship and telemetry boundary principles."
      >
        <div className="space-y-3 text-sm leading-relaxed text-[#99accb]">
          <p>
            ARGYRON is designed around strict least-privilege telemetry
            ingestion, tenant isolation, and transparent evidence attribution.
          </p>
          <p>
            This public landing page operates locally without collecting real
            cloud account telemetry, storing AWS credentials, or tracking
            operational production workloads.
          </p>
          <div className="flex justify-end pt-2">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </ModalDialog>

      <ModalDialog
        open={activeModal === "terms"}
        onClose={onClose}
        title="Terms of Service Overview"
        description="Governance and operational accountability principles."
      >
        <div className="space-y-3 text-sm leading-relaxed text-[#99accb]">
          <p>
            ARGYRON provides cross-domain cloud visibility, evidence-backed
            analysis, and AI-assisted operational investigation across FinOps,
            Security, SRE, Infrastructure Digital Twin, and AI Operations.
          </p>
          <p>
            Generated AI explanations are clearly separated from verified
            telemetry evidence, and remediation recommendations remain strictly
            human-reviewed without autonomous infrastructure modification.
          </p>
          <div className="flex justify-end pt-2">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </ModalDialog>
    </>
  );
}
