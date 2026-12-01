import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_NAME, SESSION_DAYS, createToken, findUserByPassword } from "@/lib/auth";
import { clearLoginAttempts, nextLoginWait, reserveLoginAttempt } from "@/lib/db";

function fmtWait(s: number) {
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.ceil(s / 60)} min`;
  const h = Math.floor(s / 3600), m = Math.ceil((s % 3600) / 60);
  return m && h < 10 ? `${h} h ${m} min` : `${Math.round(s / 3600)} h`;
}

export async function POST(req: NextRequest) {
  // Na Vercel, x-real-ip é definido pela própria plataforma (o cliente não consegue forjar).
  const ip = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";

  const wait = await reserveLoginAttempt(ip);
  if (wait) {
    return NextResponse.json(
      { error: `Muitas tentativas erradas. Tente de novo em ${fmtWait(wait)}.` },
      { status: 429, headers: { "Retry-After": String(wait) } },
    );
  }

  const { password } = (await req.json().catch(() => ({}))) as { password?: string };
  const uid = typeof password === "string" && password ? await findUserByPassword(password) : null;
  if (!uid) {
    await new Promise((r) => setTimeout(r, 600));
    const next = await nextLoginWait(ip);
    const hint = next.wait
      ? ` Próxima tentativa liberada em ${fmtWait(next.wait)}.`
      : next.left === 0
        ? " Mais um erro e o acesso fica bloqueado por um tempo."
        : next.left <= 2
          ? ` ${next.left === 1 ? "Resta 1 tentativa" : `Restam ${next.left} tentativas`} antes do bloqueio.`
          : "";
    return NextResponse.json({ error: `Senha incorreta.${hint}` }, { status: 401 });
  }

  await clearLoginAttempts(ip);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_NAME, await createToken(uid), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
  return res;
}
