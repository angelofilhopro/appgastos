// Sessão assinada com HMAC-SHA256.
// Token = "<usuario>.<expiraEm>.<assinatura>". A chave de cada usuário deriva de um segredo do
// servidor + a senha DELE, então trocar a senha de uma pessoa derruba só as sessões dela.
import { PRINCIPAL, getUser, getUsers } from "./users";

export const COOKIE_NAME = "gastos_session";
export const SESSION_DAYS = 30;

const enc = new TextEncoder();

function serverSecret() {
  // AUTH_SECRET é opcional: sem ela, usamos o token do banco (também secreto, criado pela Vercel).
  return process.env.AUTH_SECRET || process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
}

async function hmac(keyMaterial: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(keyMaterial), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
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

const userKey = (password: string) => `${serverSecret()}::${password}`;

export async function createToken(userId: string): Promise<string> {
  const user = getUser(userId);
  if (!user) throw new Error("Usuário inexistente");
  const exp = Date.now() + SESSION_DAYS * 864e5;
  return `${user.id}.${exp}.${await hmac(userKey(user.password), `session:${user.id}:${exp}`)}`;
}

/** Retorna o id do usuário da sessão, ou null se o token for inválido/expirado. */
export async function verifyToken(token: string | undefined): Promise<string | null> {
  if (!token) return null;
  const parts = token.split(".");
  try {
    if (parts.length === 3) {
      const [uid, expStr, sig] = parts;
      const exp = Number(expStr);
      const user = getUser(uid);
      if (!user || !exp || exp < Date.now()) return null;
      return safeEqual(sig, await hmac(userKey(user.password), `session:${uid}:${exp}`)) ? uid : null;
    }
    if (parts.length === 2) {
      // Formato antigo (antes de existir mais de um usuário): sempre da conta principal.
      const [expStr, sig] = parts;
      const exp = Number(expStr);
      const user = getUser(PRINCIPAL);
      if (!user || !exp || exp < Date.now()) return null;
      return safeEqual(sig, await hmac(userKey(user.password), `session:${exp}`)) ? PRINCIPAL : null;
    }
  } catch {
    /* token malformado */
  }
  return null;
}

/** Descobre de quem é a senha, comparando com todas em tempo constante. */
export async function findUserByPassword(input: string): Promise<string | null> {
  const secret = `${serverSecret()}::login`; // nunca vazio (HMAC não aceita chave vazia)
  const probe = await hmac(secret, `pwd:${input}`);
  let found: string | null = null;
  for (const u of getUsers()) {
    if (safeEqual(probe, await hmac(secret, `pwd:${u.password}`)) && !found) found = u.id;
  }
  return found;
}
