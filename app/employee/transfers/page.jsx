import EmployeeTransfersClient from "../../../components/EmployeeTransfersClient";

export const dynamic = "force-dynamic";

export default function EmployeeTransfersPage() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Transfers</h1>
          <p className="subtitle">
            Collect the shop cash and transfer it to the admin. Attach the Buna Bank receipt, verify the amount, and submit for admin approval.
          </p>
        </div>
      </div>
      <EmployeeTransfersClient />
    </>
  );
}
