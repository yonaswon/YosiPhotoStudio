import { Suspense } from "react";

import CashTransfersWorkspace from "../../../components/workspaces/CashTransfersWorkspace";

export const dynamic = "force-dynamic";

export default function TransfersPage() {
  return (
    <Suspense
      fallback={
        <div className="ws">
          <div className="ws-body">
            <div className="ws-empty">Loading cash and transfers…</div>
          </div>
        </div>
      }
    >
      <CashTransfersWorkspace />
    </Suspense>
  );
}
