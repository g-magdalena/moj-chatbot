import { cookies } from "next/headers";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";
import { EMPTY_PROFILE, readProfileChange } from "@/lib/profile";
import { changeProfile, clearProfile, loadProfile } from "@/lib/profile-store";
import { getDb } from "@/lib/supabase";

// Profil użytkownika: GET odczyt, POST jedna zmiana, DELETE wyczyszczenie całości.
// Każda metoda najpierw sprawdza sesję i dopiero potem dotyka bazy.
async function withSession(work: () => Promise<Response>): Promise<Response> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!isValidSession(token)) {
    return Response.json({ message: "Sesja wygasła. Odśwież stronę i wpisz hasło." }, { status: 401 });
  }
  try {
    return await work();
  } catch (error) {
    console.error(error);
    return Response.json({ message: "Baza nie odpowiada. Spróbuj ponownie za chwilę." }, { status: 502 });
  }
}

export async function GET() {
  return withSession(async () =>
    Response.json({ profile: await loadProfile(getDb()) }, { headers: { "Cache-Control": "no-store" } }),
  );
}

export async function POST(req: Request) {
  return withSession(async () => {
    const change = readProfileChange(await req.json().catch(() => null));
    if (!change) return Response.json({ message: "Wpisz wartość, zanim zapiszesz." }, { status: 400 });
    const result = await changeProfile(getDb(), change);
    if ("blad" in result) return Response.json({ message: result.blad }, { status: 400 });
    return Response.json(result);
  });
}

export async function DELETE() {
  return withSession(async () => {
    await clearProfile(getDb());
    return Response.json({ profile: EMPTY_PROFILE });
  });
}
