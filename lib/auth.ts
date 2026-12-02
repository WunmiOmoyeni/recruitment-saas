import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { organization } from "better-auth/plugins";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";

// Every new organization starts with this pipeline. Clients can rename or
// reorder later; `kind` tells the system what each stage means.
const DEFAULT_STAGES = [
  { name: "Applied", kind: "APPLIED" },
  { name: "Screening", kind: "SCREENING" },
  { name: "Interview", kind: "INTERVIEW" },
  { name: "Offer", kind: "OFFER" },
  { name: "Hired", kind: "HIRED" },
  { name: "Rejected", kind: "REJECTED" },
] as const;

export const auth = betterAuth({
  database: prismaAdapter(db, { provider: "postgresql" }),

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    // TODO before launch: turn on email verification once Resend is set up
  },

  databaseHooks: {
    session: {
      create: {
        // On every login, start the session inside the user's first organization
        before: async (session) => {
          const membership = await db.member.findFirst({
            where: { userId: session.userId },
            orderBy: { createdAt: "asc" },
          });
          return {
            data: { ...session, activeOrganizationId: membership?.organizationId ?? null },
          };
        },
      },
    },
  },

  plugins: [
    organization({
      // Invite links stay valid for 7 days (Better Auth's default is 48 hours).
      invitationExpiresIn: 60 * 60 * 24 * 7,

      // Better Auth creates the invitation; we only deliver the link. If email is
      // not configured the message is printed in the server console (see lib/email.ts),
      // and admins can always copy the link from Settings > Team.
      sendInvitationEmail: async ({ id, email, role, organization, inviter }) => {
        const baseUrl = process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
        const link = `${baseUrl}/accept-invitation/${id}`;
        const status = await sendEmail({
          to: email,
          subject: `${inviter.user.name} invited you to join ${organization.name}`,
          body:
            `Hi,\n\n${inviter.user.name} has invited you to join ${organization.name}'s recruitment team ` +
            `as ${role === "admin" ? "an admin" : "a team member"}.\n\n` +
            `Accept the invitation: ${link}\n\n` +
            `This link works for 7 days. If you were not expecting this, you can ignore this email.`,
        });
        if (status === "FAILED") console.error(`Invitation email to ${email} could not be sent`);
      },

      organizationHooks: {
        // Runs when a client signs up: give them a pipeline and the Recruitment module
        afterCreateOrganization: async ({ organization }) => {
          await db.$transaction([
            db.pipelineStage.createMany({
              data: DEFAULT_STAGES.map((s, i) => ({
                organizationId: organization.id,
                name: s.name,
                kind: s.kind,
                position: i,
              })),
            }),
            db.organizationModule.create({
              data: { organizationId: organization.id, moduleKey: "RECRUITMENT" },
            }),
          ]);
        },
      },
    }),
    nextCookies(), // must stay the LAST plugin
  ],
});