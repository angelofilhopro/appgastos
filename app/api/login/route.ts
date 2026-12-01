import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_NAME, SESSION_DAYS, checkPassword, createToken } from "@/lib/auth";
import { clearLoginFails, isLoginBlocked, registerLoginFail } from "@/lib/db";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (await isLoginBlocked(ip)) {
    return NextResponse.json({ error: "Muitas tentativas. Tente de novo em 15 minutos." }, { status: 429 });
  }
  const { password } = (await req.json().catch(() => ({}))) as { password?: string };
  if (typeof password !== "string" || !(await checkPassword(password))) {
    await registerLoginFail(ip);
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.json({ error: "Senha incorreta" }, { status: 401 });
  }
  await clearLoginFails(ip);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_NAME, await createToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
  return res;
}
