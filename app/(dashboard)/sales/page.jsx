import { Suspense } from "react";

import SalesWorkspace from "../../../components/workspaces/SalesWorkspace";

export const dynamic = "force-dynamic";

export default function SalesPage() {
  return (
    <Suspense
      fallback={
        <div className="ws">
          <div className="ws-body">
            <div className="ws-empty">Loading sales…</div>
          </div>
        </div>
      }
    >
      <SalesWorkspace />
    </Suspense>
  );
}
