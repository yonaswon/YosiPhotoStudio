import { redirect } from "next/navigation";

export default function MovementsPage() {
  redirect("/stock?tab=transactions");
}
