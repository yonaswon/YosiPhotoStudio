import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** The cash ledger now lives inside the Cash & Transfers workspace at /transfers. */
export default function CashRedirectPage() {
  redirect("/transfers");
}
