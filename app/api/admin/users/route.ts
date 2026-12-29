import { readBanChange } from "@/lib/admin-stats";
import { changeBan } from "@/lib/admin-store";
import { getUserSession } from "@/lib/auth";
import { reportEvent } from "@/lib/usage";

// Blokada i odblokowanie konta (lekcja 11). Kolejno: sesja, rola, dane, dopiero potem Supabase.
export async function POST(req: Request) {
  const session = await getUserSession();
  if (!session) return Response.json({ message: "Sesja wygasła. Odśwież stronę i zaloguj się." }, { status: 401 });
  const { user } = session;
  if (!user.isAdmin) {
    await reportEvent(user, "brak dostępu", "zmiana blokady konta bez uprawnień administratora");
    return Response.json({ message: "Brak dostępu. Kontami zarządza administrator." }, { status: 403 });
  }

  const change = readBanChange(await req.json().catch(() => null));
  if (!change) return Response.json({ message: "Nieprawidłowe konto albo czynność." }, { status: 400 });

  try {
    const result = await changeBan(user, change);
    if (!result.ok) return Response.json({ message: result.message }, { status: result.status });
    return Response.json({ ok: true });
  } catch (error) {
    console.error(error);
    return Response.json({ message: "Supabase nie odpowiada. Spróbuj ponownie za chwilę." }, { status: 502 });
  }
}
