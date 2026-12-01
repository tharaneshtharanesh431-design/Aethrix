"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Building2,
  CheckCircle2,
  KeyRound,
  LogOut,
  Monitor,
  ShieldCheck,
  Trash2,
  User,
} from "lucide-react";
import {
  DashboardPanel,
  ModulePageHeader,
} from "@/components/dashboard/dashboard-primitives";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { platformApi, PlatformApiError } from "@/lib/api/platform-api";
import {
  useCurrentOrganization,
  useInvalidatePlatformQueries,
} from "@/lib/api/use-platform-data";
import { useAuthenticatedSession } from "@/lib/auth/session-context";
import { cn } from "@/lib/utils";

type SettingsTab = "profile" | "account" | "security" | "preferences" | "notifications";

function SettingsContent() {
  const searchParams = useSearchParams();
  const initialTabParam = searchParams.get("tab");
  const resolvedInitialTab: SettingsTab =
    initialTabParam === "account" ||
    initialTabParam === "security" ||
    initialTabParam === "preferences" ||
    initialTabParam === "notifications"
      ? initialTabParam
      : "profile";

  const [tabOverride, setTabOverride] = React.useState<{
    param: string | null;
    value: SettingsTab;
  } | null>(null);
  const tab =
    tabOverride && tabOverride.param === initialTabParam
      ? tabOverride.value
      : resolvedInitialTab;
  const setTab = (value: SettingsTab) =>
    setTabOverride({ param: initialTabParam, value });

  const { sessionData, signingOut, signOut, refreshSession } =
    useAuthenticatedSession();
  const orgQuery = useCurrentOrganization();
  const invalidateAll = useInvalidatePlatformQueries();
  const qc = useQueryClient();
  const { toast } = useToast();

  const profileQuery = useQuery({
    queryKey: ["argyron", "users", "me"],
    queryFn: () => platformApi.getMyProfile(),
    staleTime: 20_000,
    retry: false,
  });

  const sessionsQuery = useQuery({
    queryKey: ["argyron", "auth", "sessions"],
    queryFn: () => platformApi.listSessions(),
    enabled: tab === "security",
    retry: false,
  });

  const [username, setUsername] = React.useState(sessionData.user.username);
  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [revokeOtherSessions, setRevokeOtherSessions] = React.useState(true);
  const [deactivateOpen, setDeactivateOpen] = React.useState(false);
  const [deactivatePassword, setDeactivatePassword] = React.useState("");
  const [deactivateReason, setDeactivateReason] = React.useState("");
  const [revokeSessionTarget, setRevokeSessionTarget] = React.useState<string | null>(null);
  const [prefDraft, setPrefDraft] = React.useState<{
    orgId: string | null;
    defaultRegion?: string;
    retentionDays?: string;
  } | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const orgId = orgQuery.data?.organization.id;
  const canAdminOrg =
    orgQuery.data?.role === "OWNER" || orgQuery.data?.role === "ADMIN";
  const scopedPref = prefDraft?.orgId === (orgId ?? null) ? prefDraft : null;
  const defaultRegion =
    scopedPref?.defaultRegion ??
    orgQuery.data?.settings?.default_aws_region ??
    "us-east-1";
  const retentionDays =
    scopedPref?.retentionDays ??
    String(orgQuery.data?.settings?.retention_days ?? 90);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await platformApi.updateProfile({ username: username.trim() });
      await Promise.all([
        refreshSession(),
        qc.invalidateQueries({ queryKey: ["argyron", "users", "me"] }),
      ]);
      setFeedback("Profile updated cleanly.");
      toast({ tone: "success", title: "Profile updated" });
    } catch (err) {
      const msg =
        err instanceof PlatformApiError ? err.message : "Profile update failed.";
      setFeedback(msg);
      toast({ tone: "error", title: "Update failed", description: msg });
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setFeedback("Password confirmation does not match.");
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const res = await platformApi.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
        revoke_other_sessions: revokeOtherSessions,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      await qc.invalidateQueries({ queryKey: ["argyron", "auth", "sessions"] });
      await qc.invalidateQueries({ queryKey: ["argyron", "users", "me"] });
      setFeedback(res.message);
      toast({ tone: "success", title: "Password rotated", description: res.message });
    } catch (err) {
      const msg =
        err instanceof PlatformApiError ? err.message : "Password rotation failed.";
      setFeedback(msg);
      toast({ tone: "error", title: "Rotation failed", description: msg });
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeSession = async (id: string) => {
    setFeedback(null);
    try {
      await platformApi.revokeSession(id);
      setRevokeSessionTarget(null);
      await qc.invalidateQueries({ queryKey: ["argyron", "auth", "sessions"] });
      setFeedback("Session revoked.");
      toast({ tone: "info", title: "Session revoked" });
    } catch (err) {
      const msg =
        err instanceof PlatformApiError ? err.message : "Revocation failed.";
      setFeedback(msg);
      toast({ tone: "error", title: "Revocation failed", description: msg });
    }
  };

  const handleSaveOrgPreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId) return;
    setSaving(true);
    setFeedback(null);
    try {
      await platformApi.updateOrganizationSettings(orgId, {
        default_aws_region: defaultRegion,
        retention_days: Math.max(7, Math.min(3650, Number(retentionDays) || 90)),
      });
      await invalidateAll();
      setPrefDraft(null);
      setFeedback("Workspace defaults updated via organization settings API.");
      toast({ tone: "success", title: "Workspace defaults saved" });
    } catch (err) {
      const msg =
        err instanceof PlatformApiError
          ? err.message
          : "Unable to save workspace defaults.";
      setFeedback(msg);
      toast({ tone: "error", title: "Save failed", description: msg });
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivateAccount = async () => {
    if (!deactivatePassword) return;
    setSaving(true);
    try {
      await platformApi.deactivateAccount({
        current_password: deactivatePassword,
        reason: deactivateReason.trim() || undefined,
      });
      setDeactivateOpen(false);
      await signOut();
    } catch (err) {
      const msg =
        err instanceof PlatformApiError ? err.message : "Account deactivation failed.";
      setFeedback(msg);
      toast({ tone: "error", title: "Deactivation failed", description: msg });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1200px] space-y-6">
      <ModulePageHeader
        eyebrow="Administration · Settings"
        title="Account & Workspace Settings"
        description="Manage verified operator identity attributes, account lifecycle, Argon2id credentials, active sessions, and backend-supported preferences."
      />

      {feedback ? (
        <div className="rounded-xl border border-[#00D9FF]/30 bg-[#051a2e]/85 px-4 py-3 text-xs text-[#9ec5ff]">
          {feedback}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#84b3ff]/16 bg-[#050b1d]/90 p-1.5 w-fit">
        {(
          [
            { id: "profile", label: "Profile Settings" },
            { id: "account", label: "Account Settings" },
            { id: "security", label: "Security Settings" },
            { id: "preferences", label: "Preferences" },
            { id: "notifications", label: "Notifications" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn(
              "rounded-xl px-3.5 py-2 text-xs font-medium transition cursor-pointer",
              tab === item.id
                ? "border border-[#00D9FF]/40 bg-[#10234d] text-white"
                : "text-[#8fa5cb] hover:text-white"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "security" ? (
        <div className="space-y-6">
          <DashboardPanel>
            <div className="flex items-center gap-2.5">
              <KeyRound className="h-4 w-4 text-[#00D9FF]" />
              <h2 className="font-display text-base font-semibold text-white">
                Rotate Argon2id Account Password
              </h2>
            </div>

            <form
              onSubmit={handleChangePassword}
              className="mt-4 max-w-md space-y-3 text-xs"
            >
              <div>
                <label className="mb-1 block text-[#9cb1d4]">Current Password</label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 text-white focus:border-[#00D9FF] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[#9cb1d4]">New Strong Password</label>
                <input
                  type="password"
                  required
                  minLength={10}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 text-white focus:border-[#00D9FF] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[#9cb1d4]">Confirm New Password</label>
                <input
                  type="password"
                  required
                  minLength={10}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 text-white focus:border-[#00D9FF] focus:outline-none"
                />
              </div>
              <label className="flex items-center gap-2 text-[#c5dbff]">
                <input
                  type="checkbox"
                  checked={revokeOtherSessions}
                  onChange={(e) => setRevokeOtherSessions(e.target.checked)}
                  className="h-4 w-4 accent-[#00D9FF]"
                />
                <span>Revoke all other active sessions upon rotation</span>
              </label>
              <Button
                type="submit"
                size="sm"
                disabled={saving}
                className="rounded-xl text-xs font-semibold"
              >
                {saving ? "Rotating..." : "Change Password"}
              </Button>
            </form>
          </DashboardPanel>

          <DashboardPanel>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 text-[#00D9FF]" />
                <h2 className="font-display text-base font-semibold text-white">
                  Active Authenticated Sessions ({sessionsQuery.data?.active_count ?? 1})
                </h2>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={async () => {
                  await platformApi.revokeOtherSessions();
                  await qc.invalidateQueries({
                    queryKey: ["argyron", "auth", "sessions"],
                  });
                  setFeedback("Revoked all other sessions cleanly.");
                  toast({ tone: "info", title: "Other sessions revoked" });
                }}
                className="rounded-xl text-xs"
              >
                Revoke All Others
              </Button>
            </div>

            <div className="mt-4 space-y-2.5">
              {(sessionsQuery.data?.sessions ?? []).map((sess) => (
                <div
                  key={sess.session_id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/85 px-4 py-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[#a9cbff]">{sess.session_id}</span>
                      {sess.is_current ? (
                        <span className="rounded-full border border-[#34d399]/30 bg-[#05231b] px-2 py-0.5 font-mono text-[10px] text-[#6ee7b7]">
                          CURRENT
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-1 text-[11px] text-[#7e98c4]">
                      Last seen {new Date(sess.last_seen_at).toLocaleString()} · Expires{" "}
                      {new Date(sess.expires_at).toLocaleString()}
                      {sess.ip_address ? ` · IP ${sess.ip_address}` : ""}
                    </div>
                  </div>
                  {!sess.is_current ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setRevokeSessionTarget(sess.session_id)}
                      className="rounded-xl text-xs text-[#fda4af]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Revoke</span>
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap gap-3 border-t border-[#84b3ff]/12 pt-4">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={signingOut}
                onClick={() => void signOut()}
                className="rounded-xl text-xs text-[#fda4af]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{signingOut ? "Signing Out..." : "Sign Out Current Session"}</span>
              </Button>
            </div>
          </DashboardPanel>
        </div>
      ) : tab === "account" ? (
        <div className="space-y-6">
          <DashboardPanel>
            <div className="flex items-center gap-2.5">
              <Building2 className="h-4 w-4 text-[#00D9FF]" />
              <h2 className="font-display text-base font-semibold text-white">
                Organization &amp; Workspace Boundary
              </h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#95a6c4]">
              Active Organization:{" "}
              <span className="font-semibold text-white">
                {orgQuery.data?.organization.name ?? "Primary Organization"}
              </span>{" "}
              ({orgQuery.data?.role ?? "OWNER"}). Manage organization workspaces, billing
              tier, and admin policies in Organization Governance.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/dashboard/organization">
                <Button type="button" size="sm" variant="secondary" className="rounded-xl text-xs">
                  Manage Organization &amp; Workspaces
                </Button>
              </Link>
              <Link href="/dashboard/billing">
                <Button type="button" size="sm" variant="secondary" className="rounded-xl text-xs">
                  View Subscription &amp; Billing
                </Button>
              </Link>
            </div>
          </DashboardPanel>

          <DashboardPanel>
            <div className="flex items-center gap-2.5">
              <Trash2 className="h-4 w-4 text-[#fb7185]" />
              <h2 className="font-display text-base font-semibold text-white">
                Account Deactivation
              </h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#95a6c4]">
              Deactivating your ARGYRON operator identity immediately revokes active
              session cookies and blocks future authentication under this credential.
            </p>
            <div className="mt-4">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setDeactivateOpen(true)}
                className="rounded-xl border border-[#fb7185]/35 bg-[#2a0a14] text-xs text-[#fda4af]"
              >
                Deactivate Account
              </Button>
            </div>
          </DashboardPanel>
        </div>
      ) : tab === "preferences" ? (
        <div className="space-y-6">
          <DashboardPanel>
            <div className="flex items-center gap-2.5">
              <Monitor className="h-4 w-4 text-[#00D9FF]" />
              <h2 className="font-display text-base font-semibold text-white">
                Workspace Telemetry Defaults (Backend Persisted)
              </h2>
            </div>
            <form
              onSubmit={handleSaveOrgPreferences}
              className="mt-4 max-w-md space-y-3 text-xs"
            >
              <div>
                <label className="mb-1 block text-[#9cb1d4]">Default AWS Region</label>
                <select
                  disabled={!canAdminOrg}
                  value={defaultRegion}
                  onChange={(e) =>
                    setPrefDraft((prev) => ({
                      ...(prev?.orgId === (orgId ?? null)
                        ? prev
                        : { orgId: orgId ?? null }),
                      defaultRegion: e.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 font-mono text-white disabled:opacity-60"
                >
                  <option value="us-east-1">us-east-1</option>
                  <option value="us-west-2">us-west-2</option>
                  <option value="eu-west-1">eu-west-1</option>
                  <option value="ap-south-1">ap-south-1</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[#9cb1d4]">
                  Telemetry &amp; Audit Retention (Days)
                </label>
                <input
                  type="number"
                  min={7}
                  max={3650}
                  disabled={!canAdminOrg}
                  value={retentionDays}
                  onChange={(e) =>
                    setPrefDraft((prev) => ({
                      ...(prev?.orgId === (orgId ?? null)
                        ? prev
                        : { orgId: orgId ?? null }),
                      retentionDays: e.target.value,
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 font-mono text-white disabled:opacity-60"
                />
              </div>
              {canAdminOrg ? (
                <Button
                  type="submit"
                  size="sm"
                  disabled={saving || !orgId}
                  className="rounded-xl text-xs font-semibold"
                >
                  Save Workspace Defaults
                </Button>
              ) : (
                <p className="text-[11px] text-[#fbbf24]">
                  ADMIN or OWNER role required to modify organization defaults.
                </p>
              )}
            </form>
          </DashboardPanel>

          <DashboardPanel>
            <h2 className="font-display text-base font-semibold text-white">
              Theme &amp; Display Identity
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#95a6c4]">
              Active visual identity: <span className="font-mono text-[#00D9FF]">ARGYRON Deep Navy (#071827) / Electric Cyan (#00D9FF)</span>. Per-user theme switching or display-density persistence requires a dedicated user-preferences backend API and is intentionally not simulated client-side.
            </p>
          </DashboardPanel>
        </div>
      ) : tab === "notifications" ? (
        <DashboardPanel>
          <div className="flex items-center gap-2.5">
            <Bell className="h-4 w-4 text-[#00D9FF]" />
            <h2 className="font-display text-base font-semibold text-white">
              Verification &amp; System Notification Channels
            </h2>
          </div>
          <dl className="mt-4 space-y-3 text-xs">
            <div className="flex justify-between gap-4 border-b border-[#84b3ff]/12 pb-2.5">
              <dt className="text-[#7e98c4]">Email Verification Channel</dt>
              <dd className="font-mono text-[#6ee7b7]">
                {sessionData.user.email} ({sessionData.user.email_verified ? "Verified" : "Pending"})
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-[#84b3ff]/12 pb-2.5">
              <dt className="text-[#7e98c4]">Mobile SMS OTP Channel</dt>
              <dd className="font-mono text-[#a9cbff]">
                {sessionData.user.mobile_number} ({sessionData.user.mobile_verified ? "Verified" : "Pending"})
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#7e98c4]">In-App Telemetry &amp; Audit Alerts</dt>
              <dd>
                <Link href="/dashboard/events" className="font-mono text-[#00D9FF] hover:underline">
                  Active via /dashboard/events →
                </Link>
              </dd>
            </div>
          </dl>
          <div className="mt-4 rounded-xl border border-[#fbbf24]/25 bg-[#1b1407]/70 p-3.5 text-xs text-[#fde68a]">
            Granular per-user email/webhook notification subscription toggles require a dedicated backend user-notification-preferences endpoint and are not mocked here.
          </div>
        </DashboardPanel>
      ) : (
        <DashboardPanel>
          <div className="flex items-center gap-2.5">
            <User className="h-4 w-4 text-[#00D9FF]" />
            <h2 className="font-display text-base font-semibold text-white">
              Verified Operator Profile
            </h2>
          </div>

          <dl className="mt-4 space-y-3 text-xs">
            <div className="flex justify-between gap-4 border-b border-[#84b3ff]/12 pb-2.5">
              <dt className="text-[#7e98c4]">Enterprise Email</dt>
              <dd className="flex items-center gap-1.5 text-white">
                <span>{sessionData.user.email}</span>
                {sessionData.user.email_verified ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#34d399]" />
                ) : null}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-[#84b3ff]/12 pb-2.5">
              <dt className="text-[#7e98c4]">Mobile Number</dt>
              <dd className="flex items-center gap-1.5 font-mono text-[#c5dbff]">
                <span>{sessionData.user.mobile_number}</span>
                {sessionData.user.mobile_verified ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#34d399]" />
                ) : null}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-[#84b3ff]/12 pb-2.5">
              <dt className="text-[#7e98c4]">Account Status</dt>
              <dd className="font-mono text-[#00D9FF]">{sessionData.user.status}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-[#84b3ff]/12 pb-2.5">
              <dt className="text-[#7e98c4]">Active Sessions</dt>
              <dd className="font-mono text-white">
                {profileQuery.data?.active_sessions_count ?? 1}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#7e98c4]">Password Updated</dt>
              <dd className="font-mono text-[#a9cbff]">
                {profileQuery.data?.password_updated_at
                  ? new Date(profileQuery.data.password_updated_at).toLocaleString()
                  : "—"}
              </dd>
            </div>
          </dl>

          <form
            onSubmit={handleSaveProfile}
            className="mt-5 flex flex-wrap items-end gap-3 border-t border-[#84b3ff]/12 pt-4 text-xs"
          >
            <div>
              <label className="mb-1 block text-[#9cb1d4]">Operator Handle</label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={32}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="h-9 rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 font-mono text-white focus:border-[#00D9FF] focus:outline-none"
              />
            </div>
            <Button
              type="submit"
              size="sm"
              disabled={saving}
              className="h-9 rounded-xl text-xs font-semibold"
            >
              {saving ? "Saving..." : "Save Profile"}
            </Button>
          </form>
        </DashboardPanel>
      )}

      <ConfirmDialog
        open={Boolean(revokeSessionTarget)}
        onClose={() => setRevokeSessionTarget(null)}
        onConfirm={() => {
          if (revokeSessionTarget) return handleRevokeSession(revokeSessionTarget);
        }}
        title="Revoke Active Session?"
        description="Terminate this authenticated session immediately? That browser or client will be signed out on its next request."
        confirmLabel="Revoke Session"
        destructive
      />

      <ConfirmDialog
        open={deactivateOpen}
        onClose={() => setDeactivateOpen(false)}
        onConfirm={handleDeactivateAccount}
        title="Deactivate Operator Account?"
        description="Enter your current password to confirm irreversible account deactivation."
        confirmLabel="Deactivate Account"
        destructive
        busy={saving}
      >
        <div className="space-y-2.5 text-xs">
          <div>
            <label className="mb-1 block text-[#9cb1d4]">Current Password</label>
            <input
              type="password"
              required
              value={deactivatePassword}
              onChange={(e) => setDeactivatePassword(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[#9cb1d4]">Reason (optional)</label>
            <input
              type="text"
              value={deactivateReason}
              onChange={(e) => setDeactivateReason(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 text-white"
            />
          </div>
        </div>
      </ConfirmDialog>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <React.Suspense
      fallback={
        <div className="h-64 animate-pulse rounded-2xl border border-[#84b3ff]/16 bg-[#071026]/60" />
      }
    >
      <SettingsContent />
    </React.Suspense>
  );
}
