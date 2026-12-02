import SettingsForm from "../../../components/SettingsForm";
import { apiFetch } from "../../../lib/api";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { data } = await apiFetch("/settings");
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p className="subtitle">Merchant keys, the Telegram bot and the photo retention policy. Only admins can see this page.</p>
        </div>
      </div>
      <div className="card">
        <SettingsForm initial={data || {}} />
      </div>
    </>
  );
}

