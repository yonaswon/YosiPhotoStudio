import UsersAdmin from "../../../components/UsersAdmin";

export const dynamic = "force-dynamic";

export default function UsersPage() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Users</h1>
          <p className="subtitle">Admins see the full dashboard. Employees can only use the transfer portal.</p>
        </div>
      </div>
      <UsersAdmin />
    </>
  );
}
