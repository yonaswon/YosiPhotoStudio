export default function Badge({ status }) {
  const map = {
    verified: "green",
    approved: "green",
    success: "green",
    pending: "amber",
    manual_review: "amber",
    rejected: "red",
    failed: "red",
    settled: "blue",
    pending_proof: "amber",
  };
  const tone = map[status] || "grey";
  const label = String(status || "unknown").replace(/_/g, " ");
  return <span className={`badge ${tone}`}>{label}</span>;
}
