"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { ui } from "@/components/ui";

export function AcceptInvitationButton({ invitationId, organizationName }: { invitationId: string; organizationName: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept() {
    setBusy(true);
    setError(null);
    const { error } = await authClient.organization.acceptInvitation({ invitationId });
    if (error) {
      setError(error.message ?? "Could not accept the invitation");
      setBusy(false);
      return;
    }
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-100">{error}</p>
      )}
      <button onClick={accept} disabled={busy} className={`${ui.btnPrimary} w-full`}>
        {busy ? "Joining…" : `Join ${organizationName}`}
      </button>
    </div>
  );
}
