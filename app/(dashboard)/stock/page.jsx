import { Suspense } from "react";

import StockWorkspace from "../../../components/workspaces/StockWorkspace";

export const dynamic = "force-dynamic";

export default function StockPage() {
  return (
    <Suspense
      fallback={
        <div className="ws">
          <div className="ws-body">
            <div className="ws-empty">Loading stock…</div>
          </div>
        </div>
      }
    >
      <StockWorkspace />
    </Suspense>
  );
}
