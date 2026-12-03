import StationChanges from "../../../components/StationChanges";

export const dynamic = "force-dynamic";

export default function StationsPage() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Shop PC</h1>
          <p className="subtitle">
            Whether the studio computer is online, and exactly which changes it has received and applied.
          </p>
        </div>
      </div>
      <StationChanges />
    </>
  );
}
