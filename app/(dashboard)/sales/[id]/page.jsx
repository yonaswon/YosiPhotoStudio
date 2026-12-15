import { redirect } from "next/navigation";

export default async function SaleRedirectPage({ params }) {
  const resolved = await params;
  const id = resolved?.id ? String(resolved.id) : "";
  redirect(`/sales?invoice=${encodeURIComponent(id)}`);
}
