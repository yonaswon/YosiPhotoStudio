"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function TransferActions({ id, status }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function act(action) {
    setBusy(true);
    await fetch(`/api/transfers/${id}/${action}`, { method: "POST" });
    setBusy(false);
    router.refresh();
  }

  if (status === "approved") {
    return null;
  }
  return (
    <div className="row-actions">
      <button className="btn small primary" disabled={busy} onClick={() => act("approve")}>Approve</button>
      <button className="btn small danger" disabled={busy} onClick={() => act("reject")}>Reject</button>
    </div>
  );
}
