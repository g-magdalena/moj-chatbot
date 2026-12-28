import { requireUser } from "@/lib/auth";
import Chat from "./Chat";

// Strona sprawdza użytkownika na serwerze przy każdym wejściu.
export default async function Home() {
  return <Chat user={await requireUser("/")} />;
}
