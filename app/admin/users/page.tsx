import type { Metadata } from "next";
import AdminPage, { loadForAdmin } from "@/app/admin/AdminPage";
import { loadAccounts } from "@/lib/admin-store";
import { requireSession } from "@/lib/auth";
import Accounts from "./Accounts";

export const metadata: Metadata = { title: "Użytkownicy" };

export default async function UsersPage() {
  const { user } = await requireSession("/admin/users");
  const accounts = await loadForAdmin(user, "wejście na listę użytkowników", () => loadAccounts(user));
  return (
    <AdminPage user={user} path="/admin/users" title="Użytkownicy" tagline="Konta, zużycie i blokady, bez treści rozmów">
      {accounts && <Accounts accounts={accounts} />}
    </AdminPage>
  );
}
