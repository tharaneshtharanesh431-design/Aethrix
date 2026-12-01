"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, ArrowRight, Bot, PlusCircle, Send, Sparkles } from "lucide-react";
import { DashboardPanel } from "@/components/dashboard/dashboard-primitives";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { INVESTIGATOR_PROMPT_TEMPLATES } from "@/lib/api/dashboard-data";
import {
  platformApi,
  PlatformApiError,
  type InvestigationMessagePublic,
} from "@/lib/api/platform-api";
import {
  useAwsConnectionState,
  useInvalidatePlatformQueries,
  useInvestigatorStatus,
} from "@/lib/api/use-platform-data";
import { cn } from "@/lib/utils";

const EVIDENCE_TAXONOMY = [
  {
    id: "verified_fact",
    label: "Verified Facts",
    tone: "border-[#34d399]/30 bg-[#06221c] text-[#6ee7b7]",
    detail: "Direct telemetry citations validated against tenant evidence store",
  },
  {
    id: "explanation",
    label: "Generated Explanations",
    tone: "border-[#5e97ff]/30 bg-[#09183a] text-[#a9cbff]",
    detail: "Generated strictly atop verified evidence",
  },
  {
    id: "recommendation",
    label: "Recommendations",
    tone: "border-[#00D9FF]/30 bg-[#051a2e] text-[#67e8f9]",
    detail: "Human-reviewed engineering guidance only",
  },
  {
    id: "unverified_hypothesis",
    label: "Unverified Hypotheses",
    tone: "border-[#fbbf24]/30 bg-[#1f1606] text-[#fde68a]",
    detail: "Isolated separately until verified",
  },
] as const;

export function AiInvestigatorPanel({
  interactive = false,
  selectedSessionId,
  onSelectSessionId,
}: {
  interactive?: boolean;
  selectedSessionId?: string | null;
  onSelectSessionId?: (id: string | null) => void;
}) {
  const shouldReduceMotion = useReducedMotion();
  const { toast } = useToast();
  const [selectedPromptId, setSelectedPromptId] = React.useState(
    INVESTIGATOR_PROMPT_TEMPLATES[0].id
  );
  const [customPrompt, setCustomPrompt] = React.useState("");
  const [domainFocus, setDomainFocus] = React.useState("all");
  const [expandedEvidence, setExpandedEvidence] = React.useState(true);
  const [running, setRunning] = React.useState(false);
  const [indexing, setIndexing] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [latestReply, setLatestReply] =
    React.useState<InvestigationMessagePublic | null>(null);

  const statusQuery = useInvestigatorStatus();
  const { awsConnected } = useAwsConnectionState();
  const invalidateAll = useInvalidatePlatformQueries();

  const sessionDetailQuery = useQuery({
    queryKey: ["argyron", "investigator", "session", selectedSessionId],
    queryFn: () => platformApi.getInvestigatorSession(selectedSessionId!),
    enabled: Boolean(interactive && selectedSessionId),
    retry: false,
  });

  const selectedTemplate =
    INVESTIGATOR_PROMPT_TEMPLATES.find((p) => p.id === selectedPromptId) ??
    INVESTIGATOR_PROMPT_TEMPLATES[0];

  const handleIndexEvidence = async () => {
    setIndexing(true);
    setErrorMsg(null);
    try {
      const res = await platformApi.indexInvestigatorEvidence();
      await invalidateAll();
      toast({
        tone: "success",
        title: "Evidence corpus indexed",
        description: `Indexed ${res.indexed_count} telemetry fact record(s).`,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof PlatformApiError ? err.message : "Evidence indexing failed."
      );
    } finally {
      setIndexing(false);
    }
  };

  const handleInvestigate = async (promptText: string) => {
    setRunning(true);
    setErrorMsg(null);
    try {
      let targetSessionId = selectedSessionId;
      if (!targetSessionId) {
        const sess = await platformApi.createInvestigatorSession(
          promptText.slice(0, 80),
          domainFocus
        );
        targetSessionId = sess.id;
        onSelectSessionId?.(sess.id);
      }
      const reply = await platformApi.sendInvestigatorMessage(
        targetSessionId,
        promptText,
        domainFocus
      );
      setLatestReply(reply);
      setCustomPrompt("");
      await invalidateAll();
    } catch (err) {
      setErrorMsg(
        err instanceof PlatformApiError
          ? `${err.code}: ${err.message}`
          : "AI Investigation could not complete."
      );
    } finally {
      setRunning(false);
    }
  };

  const evidenceCount = statusQuery.data?.evidence_count ?? 0;
  const sessionMessages = sessionDetailQuery.data?.messages ?? [];
  const assistantMessages = sessionMessages.filter((m) => m.role !== "user");
  const activeDisplayMessage =
    latestReply ??
    (assistantMessages.length > 0
      ? assistantMessages[assistantMessages.length - 1]
      : null);

  return (
    <DashboardPanel delay={0.32}>
      {!shouldReduceMotion ? (
        <div
          aria-hidden="true"
          className="animate-argyron-sheen pointer-events-none absolute top-0 left-0 h-[1.5px] w-40 bg-gradient-to-r from-transparent via-[#00D9FF] to-transparent opacity-60"
        />
      ) : null}

      <div className="flex flex-col justify-between gap-3 border-b border-[#84b3ff]/14 pb-4 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.15em] text-[#00D9FF]">
            <Bot className="h-3.5 w-3.5" />
            <span>
              Evidence-Grounded AI Operations · {evidenceCount} Fact Record(s)
            </span>
          </div>
          <h2 className="mt-1.5 font-display text-lg font-semibold text-white">
            AI Investigator Insights
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {interactive && selectedSessionId ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                onSelectSessionId?.(null);
                setLatestReply(null);
              }}
              className="rounded-xl text-xs"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>New Session</span>
            </Button>
          ) : null}

          {interactive ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={indexing}
              onClick={() => void handleIndexEvidence()}
              className="rounded-xl text-xs"
            >
              {indexing ? "Indexing..." : "Refresh Evidence Index"}
            </Button>
          ) : (
            <Link
              href="/dashboard/investigator"
              className="inline-flex items-center gap-1.5 self-start rounded-xl border border-[#84b3ff]/20 bg-[#081330] px-3 py-1.5 text-xs font-medium text-[#a9cbff] transition hover:border-[#00D9FF]/45 hover:text-white"
            >
              <span>Open Investigator</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>

      {statusQuery.data && !statusQuery.data.configured ? (
        <div className="mt-4 rounded-xl border border-[#fbbf24]/25 bg-[#1b1407]/70 p-3.5 text-xs text-[#fde68a]">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#fbbf24]" />
            <span>{statusQuery.data.message}</span>
          </div>
        </div>
      ) : null}

      {errorMsg ? (
        <div className="mt-3 rounded-xl border border-[#fb7185]/30 bg-[#2a0a14]/75 p-3 text-xs text-[#fda4af]">
          {errorMsg}
        </div>
      ) : null}

      {interactive ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!customPrompt.trim()) return;
            void handleInvestigate(customPrompt.trim());
          }}
          className="mt-4 flex flex-wrap gap-2"
        >
          <select
            aria-label="Investigation domain focus"
            value={domainFocus}
            onChange={(e) => setDomainFocus(e.target.value)}
            className="h-10 rounded-xl border border-[#84b3ff]/24 bg-[#07112b] px-2.5 font-mono text-xs text-white"
          >
            <option value="all">All Domains</option>
            <option value="finops">FinOps</option>
            <option value="security">Security</option>
            <option value="sre">Reliability</option>
            <option value="twin">Digital Twin</option>
          </select>
          <input
            type="text"
            placeholder="Ask a cross-domain question (e.g., Trace cost spike and security blast radius)..."
            value={customPrompt}
            onChange={(e) => setCustomPrompt(e.target.value)}
            className="h-10 flex-1 min-w-[240px] rounded-xl border border-[#84b3ff]/24 bg-[#07112b] px-3.5 text-xs text-white focus:border-[#00D9FF] focus:outline-none"
          />
          <Button
            type="submit"
            size="sm"
            disabled={running || !customPrompt.trim()}
            className="h-10 rounded-xl px-4 text-xs font-semibold"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{running ? "Analyzing..." : "Investigate"}</span>
          </Button>
        </form>
      ) : null}

      {interactive && sessionDetailQuery.data ? (
        <div className="mt-4 rounded-xl border border-[#84b3ff]/16 bg-[#040917]/90 p-3 text-xs">
          <div className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[#00D9FF]">
            <span>Active Session: {sessionDetailQuery.data.session.title}</span>
            <span>{sessionMessages.length} message(s)</span>
          </div>
          <div className="max-h-40 space-y-2 overflow-y-auto">
            {sessionMessages.map((msg) => (
              <div
                key={msg.id}
                className={cn(
                  "rounded-lg px-3 py-2",
                  msg.role === "user"
                    ? "border border-[#5e97ff]/25 bg-[#09183a]/70 text-white"
                    : "border border-[#84b3ff]/14 bg-[#07112b]/80 text-[#c5dbff]"
                )}
              >
                <span className="mr-2 font-mono text-[10px] uppercase text-[#00D9FF]">
                  {msg.role}
                </span>
                <span>{msg.content}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Suggested Investigation Templates */}
      <div className="mt-4 space-y-2">
        <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4]">
          Suggested Investigation Entry Points
        </div>
        <div className="grid gap-2">
          {INVESTIGATOR_PROMPT_TEMPLATES.map((tpl) => {
            const active = tpl.id === selectedTemplate.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setSelectedPromptId(tpl.id);
                  if (interactive) {
                    setCustomPrompt(tpl.prompt);
                  }
                }}
                className={cn(
                  "rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer",
                  active
                    ? "border-[#00D9FF]/50 bg-[#09193c]/92 shadow-[0_0_18px_rgba(0,217,255,0.14)]"
                    : "border-[#84b3ff]/14 bg-[#050b1d]/80 hover:border-[#84b3ff]/30"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">
                    {tpl.title}
                  </span>
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#00D9FF]" />
                </div>
                <p className="mt-1 text-[11px] text-[#90a5ca]">{tpl.prompt}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live AI Investigation Output if Executed */}
      {activeDisplayMessage ? (
        <div className="mt-4 space-y-3 rounded-xl border border-[#00D9FF]/30 bg-[#050b1d]/95 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-semibold text-white">{activeDisplayMessage.content}</div>
            {activeDisplayMessage.model_name ? (
              <span className="font-mono text-[10px] text-[#7e98c4]">
                {activeDisplayMessage.model_name}
              </span>
            ) : null}
          </div>

          {activeDisplayMessage.verified_facts.length > 0 ? (
            <div className="space-y-1.5">
              <div className="font-mono text-[10px] uppercase text-[#6ee7b7]">
                Verified Facts ({activeDisplayMessage.verified_facts.length})
              </div>
              {activeDisplayMessage.verified_facts.map((f, i) => (
                <div
                  key={i}
                  className="rounded-lg border border-[#34d399]/25 bg-[#06221c]/70 p-2.5 text-[#d1fae5]"
                >
                  <div>{f.statement}</div>
                  <div className="mt-1 font-mono text-[10px] text-[#6ee7b7]">
                    Cited evidence: {f.evidence_ids.join(", ")}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {activeDisplayMessage.explanations.length > 0 ? (
            <div className="space-y-1.5">
              <div className="font-mono text-[10px] uppercase text-[#a9cbff]">
                Explanations ({activeDisplayMessage.explanations.length})
              </div>
              {activeDisplayMessage.explanations.map((ex, i) => (
                <div
                  key={i}
                  className="rounded-lg border border-[#5e97ff]/25 bg-[#09183a]/70 p-2.5 text-[#dbeafe]"
                >
                  {ex.statement}
                </div>
              ))}
            </div>
          ) : null}

          {activeDisplayMessage.recommendations.length > 0 ? (
            <div className="space-y-1.5">
              <div className="font-mono text-[10px] uppercase text-[#67e8f9]">
                Recommendations ({activeDisplayMessage.recommendations.length})
              </div>
              {activeDisplayMessage.recommendations.map((r, i) => (
                <div
                  key={i}
                  className="rounded-lg border border-[#00D9FF]/25 bg-[#051a2e]/70 p-2.5 text-[#cffafe]"
                >
                  {r.action} ({r.risk_level})
                </div>
              ))}
            </div>
          ) : null}

          {activeDisplayMessage.unverified_hypotheses.length > 0 ? (
            <div className="space-y-1.5">
              <div className="font-mono text-[10px] uppercase text-[#fde68a]">
                Unverified Hypotheses ({activeDisplayMessage.unverified_hypotheses.length})
              </div>
              {activeDisplayMessage.unverified_hypotheses.map((h, i) => (
                <div
                  key={i}
                  className="rounded-lg border border-[#fbbf24]/25 bg-[#1f1606]/70 p-2.5 text-[#fef3c7]"
                >
                  <div>{h.statement}</div>
                  <div className="mt-1 text-[10px] text-[#fcd34d]">
                    Verify: {h.verification_step}
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Expandable Evidence Separation Taxonomy */}
      <div className="mt-4 rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/90 p-3.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8db2ee]">
            Required Evidence Boundaries
          </span>
          <button
            type="button"
            onClick={() => setExpandedEvidence((v) => !v)}
            className="font-mono text-[10px] text-[#9ec5ff] hover:text-white cursor-pointer"
          >
            {expandedEvidence ? "Hide Details" : "Show Details"}
          </button>
        </div>

        {expandedEvidence ? (
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2"
          >
            {EVIDENCE_TAXONOMY.map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-[#84b3ff]/14 bg-[#071026]/90 p-2.5"
              >
                <span
                  className={cn(
                    "inline-block rounded-full border px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wider",
                    item.tone
                  )}
                >
                  {item.label}
                </span>
                <p className="mt-1.5 text-[11px] text-[#9eb5db]">
                  {item.id === "verified_fact"
                    ? `${evidenceCount} tenant evidence record(s) indexed`
                    : item.detail}
                </p>
              </div>
            ))}
          </motion.div>
        ) : null}

        <div className="mt-3 border-t border-[#84b3ff]/12 pt-2.5 text-[11px] text-[#9fb4d8]">
          Required telemetry sources for this prompt:{" "}
          <span className="font-mono text-[#a9cbff]">
            {selectedTemplate.expectedEvidenceSources.join(" · ")}
          </span>
          .{" "}
          {awsConnected
            ? "Ready for tenant-scoped investigation when Gemini key is configured."
            : "Awaiting AWS connection before executing live analysis."}
        </div>
      </div>
    </DashboardPanel>
  );
}
