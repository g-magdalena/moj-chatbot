import type { NextRequest } from "next/server";
import { signInWithCode } from "@/lib/auth";
import { type LoginProblem, loginPath, oauthProblem, safeNextPath } from "@/lib/login";
import { changeProfile, loadProfile } from "@/lib/profile-store";

// Powrót z Google: Supabase przysyła tu jednorazowy kod, a my wymieniamy go na sesję w ciasteczkach.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = safeNextPath(params.get("next"));
  const backToLogin = (problem: LoginProblem) => goTo(loginPath(next, problem));

  const problem = oauthProblem(params);
  if (problem) return backToLogin(problem);

  const code = params.get("code");
  const session = code ? await signInWithCode(code) : null;
  if (!session) return backToLogin("google");

  // Pierwsze logowanie: agent od razu zna imię. Awaria bazy nie blokuje wejścia do aplikacji.
  const { user, db } = session;
  if (user.name) {
    try {
      if (!(await loadProfile(db)).name) await changeProfile(db, { name: user.name });
    } catch (error) {
      console.error(error);
    }
  }
  return goTo(next);
}

// Sama ścieżka bez domeny: przeglądarka zostaje pod adresem, pod którym działa aplikacja.
function goTo(path: string) {
  return new Response(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });
}
