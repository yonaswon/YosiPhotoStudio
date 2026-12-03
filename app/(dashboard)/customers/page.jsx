import CustomersAdmin from "../../../components/CustomersAdmin";

export const dynamic = "force-dynamic";

export default function CustomersPage() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Customers</h1>
          <p className="subtitle">The same customer book as the shop PC, editable from here.</p>
        </div>
      </div>
      <CustomersAdmin />
    </>
  );
}
