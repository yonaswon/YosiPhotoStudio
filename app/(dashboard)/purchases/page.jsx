import PurchasesAdmin from "../../../components/PurchasesAdmin";

export const dynamic = "force-dynamic";

export default async function PurchasesPage({ searchParams }) {
  const params = await searchParams;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Purchases / Stock receipts</h1>
          <p className="subtitle">Supplier, invoice, batch and quantity — queued to the studio. Filter by product category or search any field.</p>
        </div>
      </div>
      <PurchasesAdmin initialCategory={params?.category || ""} />
    </>
  );
}
