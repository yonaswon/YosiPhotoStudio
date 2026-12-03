import PurchasesAdmin from "../../../components/PurchasesAdmin";

export const dynamic = "force-dynamic";

export default function PurchasesPage() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Purchases / Stock receipts</h1>
          <p className="subtitle">Supplier, invoice, batch and quantity — queued to the studio.</p>
        </div>
      </div>
      <PurchasesAdmin />
    </>
  );
}
