import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_NAME, verifyToken } from "@/lib/auth";

export const USER_HEADER = "x-gastos-user";

// Tudo exige sessão válida, exceto a tela de login e arquivos públicos (ícones/manifest).
// O id do usuário vai para as APIs num cabeçalho que o middleware SEMPRE sobrescreve,
// então o navegador não consegue se passar por outra conta.
export async function middleware(req: NextRequest) {
  const uid = await verifyToken(req.cookies.get(COOKIE_NAME)?.value);
  if (uid) {
    const headers = new Headers(req.headers);
    headers.set(USER_HEADER, uid);
    return NextResponse.next({ request: { headers } });
  }

  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  // Node.js: precisa enumerar as variáveis USER_*_PASSWORD em tempo de execução.
  runtime: "nodejs",
  matcher: [
    "/((?!login|api/login|_next/static|_next/image|favicon.ico|icon.svg|icon-192.png|icon-512.png|apple-touch-icon.png|manifest.webmanifest|robots.txt).*)",
  ],
};
