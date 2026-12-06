export default function DashboardLoading() {
  return (
    <div className="card empty" style={{ minHeight: 180 }}>
      <div className="loading-dot" />
      Loading from the shop server…
    </div>
  );
}
