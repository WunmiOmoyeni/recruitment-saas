import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { AuthShell } from "@/components/auth-shell";
import { SignOutButton } from "@/components/signout-button";
import { ui } from "@/components/ui";
import { AcceptInvitationButton } from "./accept-button";

export const metadata: Metadata = { title: "Join your team" };

// PUBLIC page (see proxy.ts). The invitation id in the link is the secret.
// Whoever opens it only sees the company name, who invited them and the invited email.
// Accepting requires being signed in as that exact email (enforced by Better Auth).
export default function AcceptInvitationPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<AuthShell title="Loading invitation…" subtitle="One moment." footer={null}><div /></AuthShell>}>
      <InvitationContent params={params} />
    </Suspense>
  );
}

async function InvitationContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const invitation = await db.invitation.findUnique({
    where: { id },
    include: { organization: { select: { name: true } }, inviter: { select: { name: true } } },
  });

  if (!invitation || invitation.status !== "pending" || invitation.expiresAt <= new Date()) {
    return (
      <AuthShell
        title="This invitation is not valid"
        subtitle="It may have expired, been cancelled, or already been used. Ask your team admin to send a new one."
        footer={<Link className={ui.link} href="/login">Go to log in</Link>}
      >
        <div />
      </AuthShell>
    );
  }

  const company = invitation.organization.name;
  const roleLabel = invitation.role === "admin" ? "an admin" : "a team member";
  const heading = `Join ${company}`;
  const subtitle = `${invitation.inviter.name} invited you to join the recruitment team as ${roleLabel}.`;

  const session = await auth.api.getSession({ headers: await headers() });

  // 1. Not signed in yet: create an account or log in, then come back here.
  if (!session) {
    const query = `invitation=${encodeURIComponent(invitation.id)}`;
    return (
      <AuthShell title={heading} subtitle={subtitle} footer={<>Invitation for {invitation.email}</>}>
        <div className="space-y-3">
          <Link className={`${ui.btnPrimary} w-full`} href={`/signup?${query}&email=${encodeURIComponent(invitation.email)}`}>
            Create an account
          </Link>
          <Link className={`${ui.btnSecondary} w-full`} href={`/login?${query}`}>
            I already have an account
          </Link>
        </div>
      </AuthShell>
    );
  }

  // 2. Signed in as someone else: the invitation only works for the invited email.
  if (session.user.email.toLowerCase() !== invitation.email.toLowerCase()) {
    return (
      <AuthShell
        title={heading}
        subtitle={`This invitation was sent to ${invitation.email}, but you are signed in as ${session.user.email}.`}
        footer={<>Sign out, then open the invitation link again.</>}
      >
        <SignOutButton />
      </AuthShell>
    );
  }

  // 3. Signed in as the invited person: one click to join.
  return (
    <AuthShell title={heading} subtitle={subtitle} footer={<>Signed in as {session.user.email}</>}>
      <AcceptInvitationButton invitationId={invitation.id} organizationName={company} />
    </AuthShell>
  );
}
