import { NextResponse, type NextRequest } from "next/server";
import { preferredLang } from "@/lib/acceptLanguage";
import { LANG_COOKIE } from "@/lib/langCookie";

/**
 * Forsiden på riktig språk. Et valg med språkbryteren (informasjonskapsel) går foran
 * nettleserens språk. Bare / sendes videre: /en og delte lenker åpnes på språket i adressen.
 */
export function proxy(request: NextRequest) {
  // En delt lenke til et søk (/?q=…) åpnes på norsk, slik avsenderen så den.
  if (request.nextUrl.searchParams.has("q")) return NextResponse.next();
  const chosen = request.cookies.get(LANG_COOKIE)?.value;
  const lang = chosen === "en" || chosen === "nb" ? chosen : preferredLang(request.headers.get("accept-language"));
  if (lang !== "en") return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = "/en";
  const res = NextResponse.redirect(url, 307);
  res.headers.set("Vary", "Accept-Language, Cookie");
  return res;
}

export const config = {
  matcher: "/",
};
