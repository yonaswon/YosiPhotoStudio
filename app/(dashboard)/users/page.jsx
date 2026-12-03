import UsersAdmin from "../../../components/UsersAdmin";

export const dynamic = "force-dynamic";

export default function UsersPage() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Users</h1>
          <p className="subtitle">Backend users and manager permissions.</p>
        </div>
      </div>
      <UsersAdmin />
    </>
  );
}
