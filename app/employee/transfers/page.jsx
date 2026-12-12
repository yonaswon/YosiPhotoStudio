import EmployeeTransfersClient from "../../../components/EmployeeTransfersClient";

export const dynamic = "force-dynamic";

export default function EmployeeTransfersPage() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Transfers</h1>
          <p className="subtitle">
            Enter the transfer amount and attach the Buna Bank receipt. The admin will verify and approve it.
          </p>
        </div>
      </div>
      <EmployeeTransfersClient />
    </>
  );
}
