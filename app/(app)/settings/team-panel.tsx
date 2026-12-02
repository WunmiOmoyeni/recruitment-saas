"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Avatar, Card, cx, ui } from "@/components/ui";

export type TeamMember = { id: string; userId: string; name: string; email: string; role: string };
export type TeamInvitation = { id: string; email: string; role: string; expiresOn: string; invitedBy: string };

type Notice = { type: "ok" | "error"; text: string };

const roleBadge = (role: string) =>
  cx(
    "rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize",
    role === "owner" ? "bg-navy-900 text-teal-200" : role === "admin" ? "bg-teal-100 text-teal-800" : "bg-navy-50 text-navy-600"
  );

// Every action below is enforced by Better Auth on the server (only owners and
// admins may invite or remove people, and only within the signed-in user's
// active organization). The buttons are hidden for other roles just for tidiness.
export function TeamPanel({
  members,
  invitations,
  canManage,
  isOwner,
  currentUserId,
}: {
  members: TeamMember[];
  invitations: TeamInvitation[];
  canManage: boolean;
  isOwner: boolean;
  currentUserId: string;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"member" | "admin">("member");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  async function run(key: string, action: () => Promise<{ error: { message?: string } | null }>, okText: string) {
    setBusy(key);
    setNotice(null);
    const { error } = await action();
    setBusy(null);
    if (error) {
      setNotice({ type: "error", text: error.message ?? "Something went wrong. Please try again." });
      return false;
    }
    setNotice({ type: "ok", text: okText });
    router.refresh();
    return true;
  }

  async function invite(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const address = email.trim();
    if (!address) return;
    const ok = await run(
      "invite",
      () => authClient.organization.inviteMember({ email: address, role }),
      `Invitation created for ${address}. We emailed the link, and you can also copy it below.`
    );
    if (ok) setEmail("");
  }

  async function copyLink(id: string) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/accept-invitation/${id}`);
      setCopied(id);
      setTimeout(() => setCopied((c) => (c === id ? null : c)), 2000);
    } catch {
      setNotice({ type: "error", text: "Could not copy automatically. Please try again." });
    }
  }

  const canRemove = (m: TeamMember) =>
    canManage && m.role !== "owner" && m.userId !== currentUserId && (isOwner || m.role !== "admin");

  return (
    <Card title={`Team (${members.length})`}>
      <ul className="divide-y divide-navy-50">
        {members.map((m) => (
          <li key={m.id} className="flex items-center gap-3 py-3">
            <Avatar name={m.name} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-navy-900">
                {m.name} {m.userId === currentUserId && <span className="text-xs text-navy-400">(you)</span>}
              </p>
              <p className="truncate text-xs text-navy-400">{m.email}</p>
            </div>
            <span className={roleBadge(m.role)}>{m.role}</span>
            {canRemove(m) && (
              <button
                className={ui.btnDanger}
                disabled={busy === m.id}
                onClick={() => {
                  if (!window.confirm(`Remove ${m.name} from the team? They will lose access immediately.`)) return;
                  void run(m.id, () => authClient.organization.removeMember({ memberIdOrEmail: m.id }), `${m.name} was removed from the team.`);
                }}
              >
                {busy === m.id ? "Removing…" : "Remove"}
              </button>
            )}
          </li>
        ))}
      </ul>

      {canManage && (
        <div className="mt-5 space-y-5 border-t border-navy-100 pt-5">
          <form onSubmit={invite} className="space-y-3">
            <div>
              <p className="text-sm font-semibold text-navy-900">Invite a team member</p>
              <p className="text-xs text-navy-500">They get an email with a link to join your workspace. Links work for 7 days.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="colleague@company.com"
                aria-label="Email address"
                className={`${ui.input} min-w-56 flex-1`}
              />
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as "member" | "admin")}
                aria-label="Role"
                className={`${ui.input} w-auto`}
              >
                <option value="member">Member</option>
                <option value="admin">Admin</option>
              </select>
              <button type="submit" disabled={busy === "invite"} className={ui.btnPrimary}>
                {busy === "invite" ? "Sending…" : "Send invite"}
              </button>
            </div>
            <p className="text-xs text-navy-400">
              <strong>Member:</strong> works with candidates, moves them through the pipeline and adds notes.{" "}
              <strong>Admin:</strong> can also manage jobs, settings and the team.
            </p>
          </form>

          {notice && (
            <p
              role={notice.type === "error" ? "alert" : "status"}
              className={cx(
                "rounded-lg px-3 py-2 text-sm ring-1",
                notice.type === "error" ? "bg-red-50 text-red-700 ring-red-100" : "bg-teal-50 text-teal-800 ring-teal-100"
              )}
            >
              {notice.text}
            </p>
          )}

          {invitations.length > 0 && (
            <div>
              <p className="mb-2 text-sm font-semibold text-navy-900">Pending invitations ({invitations.length})</p>
              <ul className="divide-y divide-navy-50 rounded-lg border border-navy-100">
                {invitations.map((inv) => (
                  <li key={inv.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-navy-900">{inv.email}</p>
                      <p className="text-xs text-navy-400">
                        Invited by {inv.invitedBy} · expires {inv.expiresOn}
                      </p>
                    </div>
                    <span className={roleBadge(inv.role)}>{inv.role}</span>
                    <div className="flex gap-1">
                      <button className={ui.btnSmall} onClick={() => void copyLink(inv.id)}>
                        {copied === inv.id ? "Copied ✓" : "Copy link"}
                      </button>
                      <button
                        className={ui.btnSmall}
                        disabled={busy === inv.id}
                        onClick={() =>
                          void run(
                            inv.id,
                            () => authClient.organization.inviteMember({ email: inv.email, role: inv.role as "member" | "admin", resend: true }),
                            `Invitation re-sent to ${inv.email}.`
                          )
                        }
                      >
                        Resend
                      </button>
                      <button
                        className={ui.btnDanger}
                        disabled={busy === inv.id}
                        onClick={() => void run(inv.id, () => authClient.organization.cancelInvitation({ invitationId: inv.id }), `Invitation for ${inv.email} was cancelled.`)}
                      >
                        Cancel
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
