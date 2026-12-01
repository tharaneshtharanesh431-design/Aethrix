"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRightLeft, KeyRound, MailPlus, ShieldCheck, Trash2, Users } from "lucide-react";
import {
  DashboardPanel,
  ModulePageHeader,
} from "@/components/dashboard/dashboard-primitives";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DataTable } from "@/components/ui/data-table";
import { useToast } from "@/components/ui/toast";
import {
  platformApi,
  PlatformApiError,
  type OrganizationMemberPublic,
} from "@/lib/api/platform-api";
import { useCurrentOrganization, useInvalidatePlatformQueries } from "@/lib/api/use-platform-data";
import { useAuthenticatedSession } from "@/lib/auth/session-context";

const ROLES = ["OWNER", "ADMIN", "ENGINEER", "VIEWER"] as const;

export default function TeamManagementPage() {
  const { sessionData } = useAuthenticatedSession();
  const orgQuery = useCurrentOrganization();
  const orgId = orgQuery.data?.organization.id;
  const myRole = orgQuery.data?.role ?? "VIEWER";
  const myPermissions = orgQuery.data?.permissions ?? [];
  const canManage = myRole === "OWNER" || myRole === "ADMIN";
  const isOwner = myRole === "OWNER";
  const qc = useQueryClient();
  const invalidateAll = useInvalidatePlatformQueries();
  const { toast } = useToast();

  const membersQuery = useQuery({
    queryKey: ["argyron", "organization", orgId, "members"],
    queryFn: () => platformApi.listMembers(orgId!),
    enabled: Boolean(orgId),
    retry: false,
  });

  const invitesQuery = useQuery({
    queryKey: ["argyron", "organization", orgId, "invitations"],
    queryFn: () => platformApi.listInvitations(orgId!),
    enabled: Boolean(orgId) && canManage,
    retry: false,
  });

  const [memberSearch, setMemberSearch] = React.useState("");
  const [inviteEmail, setInviteEmail] = React.useState("");
  const [inviteRole, setInviteRole] = React.useState<string>("ENGINEER");
  const [acceptToken, setAcceptToken] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [removeTarget, setRemoveTarget] =
    React.useState<OrganizationMemberPublic | null>(null);
  const [transferTarget, setTransferTarget] =
    React.useState<OrganizationMemberPublic | null>(null);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId || !inviteEmail.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      await platformApi.inviteMember(orgId, {
        email: inviteEmail.trim(),
        role: inviteRole,
      });
      setInviteEmail("");
      await qc.invalidateQueries({
        queryKey: ["argyron", "organization", orgId],
      });
      setFeedback("Organization invitation issued.");
      toast({ tone: "success", title: "Invitation issued" });
    } catch (err) {
      const msg =
        err instanceof PlatformApiError
          ? err.message
          : "Unable to create invitation.";
      setFeedback(msg);
      toast({ tone: "error", title: "Invitation failed", description: msg });
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acceptToken.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await platformApi.acceptInvitation(acceptToken.trim());
      setAcceptToken("");
      await invalidateAll();
      setFeedback(res.message);
      toast({ tone: "success", title: "Invitation accepted", description: res.message });
    } catch (err) {
      const msg =
        err instanceof PlatformApiError
          ? err.message
          : "Unable to accept invitation token.";
      setFeedback(msg);
      toast({ tone: "error", title: "Accept invitation failed", description: msg });
    } finally {
      setBusy(false);
    }
  };

  const handleRoleChange = async (userId: string, role: string) => {
    if (!orgId) return;
    setFeedback(null);
    try {
      await platformApi.updateMemberRole(orgId, userId, role);
      await qc.invalidateQueries({
        queryKey: ["argyron", "organization", orgId, "members"],
      });
      setFeedback(`Updated member role to ${role}.`);
      toast({ tone: "success", title: `Member role updated to ${role}` });
    } catch (err) {
      const msg =
        err instanceof PlatformApiError ? err.message : "Role update failed.";
      setFeedback(msg);
      toast({ tone: "error", title: "Role update failed", description: msg });
    }
  };

  const handleRemoveMember = async (member: OrganizationMemberPublic) => {
    if (!orgId) return;
    setBusy(true);
    try {
      await platformApi.removeMember(orgId, member.user_id);
      await qc.invalidateQueries({
        queryKey: ["argyron", "organization", orgId, "members"],
      });
      setRemoveTarget(null);
      setFeedback(`Removed @${member.username} from organization.`);
      toast({ tone: "info", title: `Removed @${member.username}` });
    } catch (err) {
      const msg =
        err instanceof PlatformApiError ? err.message : "Member removal failed.";
      setFeedback(msg);
      toast({ tone: "error", title: "Removal failed", description: msg });
    } finally {
      setBusy(false);
    }
  };

  const handleTransferOwnership = async (member: OrganizationMemberPublic) => {
    if (!orgId) return;
    setBusy(true);
    try {
      await platformApi.transferOwnership(orgId, member.user_id);
      await invalidateAll();
      setTransferTarget(null);
      setFeedback(`Transferred organization ownership to @${member.username}.`);
      toast({
        tone: "success",
        title: "Ownership transferred",
        description: `@${member.username} is now Organization OWNER.`,
      });
    } catch (err) {
      const msg =
        err instanceof PlatformApiError ? err.message : "Ownership transfer failed.";
      setFeedback(msg);
      toast({ tone: "error", title: "Transfer failed", description: msg });
    } finally {
      setBusy(false);
    }
  };

  const members = React.useMemo(
    () => membersQuery.data?.members ?? [],
    [membersQuery.data?.members]
  );
  const filteredMembers = React.useMemo(() => {
    const needle = memberSearch.trim().toLowerCase();
    if (!needle) return members;
    return members.filter(
      (m) =>
        m.username.toLowerCase().includes(needle) ||
        m.email.toLowerCase().includes(needle) ||
        m.role.toLowerCase().includes(needle)
    );
  }, [memberSearch, members]);
  const invitations = invitesQuery.data?.invitations ?? [];

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <ModulePageHeader
        eyebrow="Administration · Team"
        title="Team Management & RBAC"
        description="Tenant members, role-based access control (OWNER, ADMIN, ENGINEER, VIEWER), ownership delegation, and member invitations."
      />

      {feedback ? (
        <div className="rounded-xl border border-[#00D9FF]/30 bg-[#051a2e]/85 px-4 py-3 text-xs text-[#9ec5ff]">
          {feedback}
        </div>
      ) : null}

      <DashboardPanel>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#84b3ff]/14 pb-4">
          <div className="flex items-center gap-2.5">
            <Users className="h-4 w-4 text-[#00D9FF]" />
            <h2 className="font-display text-base font-semibold text-white">
              Organization Member Directory
            </h2>
          </div>
          <span className="font-mono text-xs text-[#9eb5db]">
            Members: {members.length || 1} · Your Role: {myRole}
          </span>
        </div>

        <div className="mt-4">
          {members.length === 0 ? (
            <div className="overflow-hidden rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/90">
              <div className="grid grid-cols-1 gap-2 px-4 py-3.5 text-xs sm:grid-cols-4 sm:items-center">
                <span className="font-mono font-semibold text-white">
                  @{sessionData.user.username}
                </span>
                <span className="truncate text-[#b5c9ea]">
                  {sessionData.user.email}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#6ee7b7]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Verified</span>
                </span>
                <span className="font-mono text-[#00D9FF]">{myRole}</span>
              </div>
            </div>
          ) : (
            <DataTable
              rows={filteredMembers}
              rowKey={(m) => m.id}
              pageSize={10}
              searchValue={memberSearch}
              onSearchChange={setMemberSearch}
              searchPlaceholder="Search teammate username, email, or role..."
              columns={[
                {
                  key: "username",
                  header: "Operator",
                  sortValue: (m) => m.username,
                  render: (m) => (
                    <span className="font-mono font-semibold text-white">@{m.username}</span>
                  ),
                },
                {
                  key: "email",
                  header: "Email",
                  sortValue: (m) => m.email,
                  render: (m) => <span className="text-[#b5c9ea]">{m.email}</span>,
                },
                {
                  key: "standing",
                  header: "Standing",
                  render: (m) => (
                    <span className="inline-flex items-center gap-1.5 text-[#6ee7b7]">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>{m.user_status}</span>
                    </span>
                  ),
                },
                {
                  key: "role",
                  header: "RBAC Role & Actions",
                  sortValue: (m) => m.role,
                  render: (m) => (
                    <div className="flex flex-wrap items-center gap-2">
                      {canManage && m.user_id !== sessionData.user.id ? (
                        <>
                          <select
                            aria-label={`Role for ${m.username}`}
                            value={m.role}
                            onChange={(e) =>
                              void handleRoleChange(m.user_id, e.target.value)
                            }
                            className="rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-2 py-1 font-mono text-[11px] text-white"
                          >
                            {ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                          {isOwner ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => setTransferTarget(m)}
                              title="Transfer Ownership"
                              className="h-7 rounded-lg px-2 text-[10px]"
                            >
                              <ArrowRightLeft className="h-3 w-3" />
                              <span>Transfer</span>
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => setRemoveTarget(m)}
                            title="Remove Member"
                            className="h-7 rounded-lg px-2 text-[10px] text-[#fda4af]"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Remove</span>
                          </Button>
                        </>
                      ) : (
                        <span className="font-mono text-[#00D9FF]">{m.role}</span>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          )}
        </div>

        {canManage ? (
          <form
            onSubmit={handleInvite}
            className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#84b3ff]/12 pt-4"
          >
            <input
              type="email"
              required
              placeholder="Invite teammate by enterprise email..."
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              className="h-9 flex-1 min-w-[220px] rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 text-xs text-white focus:border-[#00D9FF] focus:outline-none"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              className="h-9 rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-2.5 font-mono text-xs text-white"
            >
              <option value="ADMIN">ADMIN</option>
              <option value="ENGINEER">ENGINEER</option>
              <option value="VIEWER">VIEWER</option>
            </select>
            <Button
              type="submit"
              size="sm"
              disabled={busy}
              className="h-9 rounded-xl text-xs font-semibold"
            >
              <MailPlus className="h-3.5 w-3.5" />
              <span>Send Invite</span>
            </Button>
          </form>
        ) : null}

        {invitations.length > 0 ? (
          <div className="mt-4 space-y-2 border-t border-[#84b3ff]/12 pt-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4]">
              Pending Invitations ({invitations.length})
            </div>
            {invitations.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#84b3ff]/14 bg-[#050b1d]/80 px-3 py-2 text-xs"
              >
                <span className="text-[#b5c9ea]">{inv.email}</span>
                <span className="font-mono text-[11px] text-[#fde68a]">
                  {inv.role} · {inv.status}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </DashboardPanel>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Accept Organization Invite */}
        <DashboardPanel delay={0.08}>
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-4 w-4 text-[#00D9FF]" />
            <h2 className="font-display text-base font-semibold text-white">
              Join Another Organization via Invitation Token
            </h2>
          </div>
          <p className="mt-1.5 text-xs text-[#95a6c4]">
            Paste an organization invitation token issued to your verified account email.
          </p>
          <form onSubmit={handleAcceptInvite} className="mt-4 flex flex-wrap gap-2">
            <input
              type="text"
              required
              minLength={12}
              placeholder="Paste invitation token..."
              value={acceptToken}
              onChange={(e) => setAcceptToken(e.target.value)}
              className="h-9 flex-1 min-w-[200px] rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 font-mono text-xs text-white"
            />
            <Button type="submit" size="sm" variant="secondary" disabled={busy || !acceptToken.trim()}>
              Accept Invitation
            </Button>
          </form>
        </DashboardPanel>

        {/* Active RBAC Permission Matrix */}
        <DashboardPanel delay={0.12}>
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 text-[#7cb3ff]" />
            <h2 className="font-display text-base font-semibold text-white">
              Granted Permissions for Role: {myRole}
            </h2>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {(myPermissions.length > 0 ? myPermissions : ["org:read"]).map((perm) => (
              <span
                key={perm}
                className="rounded-lg border border-[#84b3ff]/20 bg-[#050b1d]/90 px-2.5 py-1 font-mono text-[10.5px] text-[#a9cbff]"
              >
                {perm}
              </span>
            ))}
          </div>
        </DashboardPanel>
      </div>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => {
          if (removeTarget) return handleRemoveMember(removeTarget);
        }}
        title="Remove Organization Member?"
        description={
          removeTarget
            ? `Remove @${removeTarget.username} (${removeTarget.email}) from this organization? They will immediately lose tenant access.`
            : ""
        }
        confirmLabel="Remove Member"
        destructive
        busy={busy}
      />

      <ConfirmDialog
        open={Boolean(transferTarget)}
        onClose={() => setTransferTarget(null)}
        onConfirm={() => {
          if (transferTarget) return handleTransferOwnership(transferTarget);
        }}
        title="Transfer Organization Ownership?"
        description={
          transferTarget
            ? `Promote @${transferTarget.username} to OWNER? Your role will change to ADMIN.`
            : ""
        }
        confirmLabel="Confirm Transfer"
        destructive
        busy={busy}
      />
    </div>
  );
}
