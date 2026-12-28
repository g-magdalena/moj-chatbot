import { type UserSession, getUserSession } from "@/lib/auth";
import { EMPTY_PROFILE, readProfileChange } from "@/lib/profile";
import { changeProfile, clearProfile, loadProfile } from "@/lib/profile-store";

// Profil użytkownika: GET odczyt, POST jedna zmiana, DELETE wyczyszczenie całości.
// Każda metoda najpierw sprawdza sesję i dopiero potem dotyka bazy.
async function withSession(work: (session: UserSession) => Promise<Response>): Promise<Response> {
  const session = await getUserSession();
  if (!session) {
    return Response.json({ message: "Sesja wygasła. Odśwież stronę i zaloguj się." }, { status: 401 });
  }
  try {
    return await work(session);
  } catch (error) {
    console.error(error);
    return Response.json({ message: "Baza nie odpowiada. Spróbuj ponownie za chwilę." }, { status: 502 });
  }
}

export async function GET() {
  return withSession(async ({ db }) =>
    Response.json({ profile: await loadProfile(db) }, { headers: { "Cache-Control": "no-store" } }),
  );
}

export async function POST(req: Request) {
  return withSession(async ({ db }) => {
    const change = readProfileChange(await req.json().catch(() => null));
    if (!change) return Response.json({ message: "Wpisz wartość, zanim zapiszesz." }, { status: 400 });
    const result = await changeProfile(db, change);
    if ("blad" in result) return Response.json({ message: result.blad }, { status: 400 });
    return Response.json(result);
  });
}

export async function DELETE() {
  return withSession(async ({ db, user }) => {
    await clearProfile(db, user.id);
    return Response.json({ profile: EMPTY_PROFILE });
  });
}
