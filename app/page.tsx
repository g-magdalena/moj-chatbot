import { requireSession } from "@/lib/auth";
import Chat from "./Chat";

// Strona sprawdza użytkownika na serwerze przy każdym wejściu.
export default async function Home() {
  const { user } = await requireSession("/");
  return <Chat user={user} />;
}
