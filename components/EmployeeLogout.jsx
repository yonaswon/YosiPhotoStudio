"use client";

import { useRouter } from "next/navigation";

export default function EmployeeLogout() {
  const router = useRouter();
  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }
  return (
    <button type="button" className="btn ghost small" onClick={logout}>
      Sign out
    </button>
  );
}
