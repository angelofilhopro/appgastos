// Sessão assinada com HMAC-SHA256 (Web Crypto — funciona no middleware/edge e no Node).
// Token = "<expiraEm>.<assinatura>". A chave deriva de um segredo do servidor + APP_PASSWORD,
// então trocar a senha derruba automaticamente todas as sessões abertas.

export const COOKIE_NAME = "gastos_session";
export const SESSION_DAYS = 30;

const enc = new TextEncoder();

function keyMaterial(): string {
  const pwd = process.env.APP_PASSWORD;
  if (!pwd) throw new Error("APP_PASSWORD não configurada");
  // AUTH_SECRET é opcional: sem ela, usamos o token do banco (também secreto, criado pela Vercel).
  const secret = process.env.AUTH_SECRET || process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
  return `${secret}::${pwd}`;
}

async function hmac(data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(keyMaterial()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  let bin = "";
  for (const b of new Uint8Array(sig)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function createToken(): Promise<string> {
  const exp = Date.now() + SESSION_DAYS * 864e5;
  return `${exp}.${await hmac(`session:${exp}`)}`;
}

export async function verifyToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const [expStr, sig] = token.split(".");
  const exp = Number(expStr);
  if (!exp || !sig || exp < Date.now()) return false;
  try {
    return safeEqual(sig, await hmac(`session:${exp}`));
  } catch {
    return false;
  }
}

/** Compara a senha digitada com APP_PASSWORD em tempo constante (via HMAC de ambas). */
export async function checkPassword(input: string): Promise<boolean> {
  const pwd = process.env.APP_PASSWORD;
  if (!pwd) return false;
  const [a, b] = await Promise.all([hmac(`pwd:${input}`), hmac(`pwd:${pwd}`)]);
  return safeEqual(a, b);
}
