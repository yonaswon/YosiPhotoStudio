import SuppliersAdmin from "../../../components/SuppliersAdmin";

export const dynamic = "force-dynamic";

export default function SuppliersPage() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Suppliers</h1>
          <p className="subtitle">Supplier list, shared with the shop PC.</p>
        </div>
      </div>
      <SuppliersAdmin />
    </>
  );
}
