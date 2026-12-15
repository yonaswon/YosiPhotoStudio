import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Old detail route now lives inside the Cash & Transfers workspace as a dialog. */
export default async function TransferDetailRedirectPage({ params }) {
  const { id } = await params;
  redirect(`/transfers?transfer=${encodeURIComponent(id)}`);
}
