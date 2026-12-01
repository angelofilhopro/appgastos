import { Redis } from "@upstash/redis";
import type { Expense, Settings } from "./categories";
import { PRINCIPAL } from "./users";

const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;

// Sem Redis configurado: armazenamento em memória, só para testar localmente.
// Na Vercel isso perderia dados, então lá exigimos o banco.
type Mem = { expenses: Map<string, Map<string, Expense>>; settings: Map<string, Settings> };
const g = globalThis as unknown as { __gastosMem2?: Mem };
const mem: Mem = (g.__gastosMem2 ??= { expenses: new Map(), settings: new Map() });
const memExp = (uid: string) => {
  if (!mem.expenses.has(uid)) mem.expenses.set(uid, new Map());
  return mem.expenses.get(uid)!;
};

function db() {
  if (!redis && process.env.VERCEL) {
    throw new Error("Banco não configurado: conecte o Upstash Redis ao projeto na Vercel.");
  }
  return redis;
}

// A conta principal mantém as chaves originais (dados de antes de existir mais de um usuário).
const K = {
  expenses: (uid: string) => (uid === PRINCIPAL ? "gastos:expenses" : `gastos:u:${uid}:expenses`),
  settings: (uid: string) => (uid === PRINCIPAL ? "gastos:settings" : `gastos:u:${uid}:settings`),
};

export async function listExpenses(uid: string): Promise<Expense[]> {
  const r = db();
  const all = r ? Object.values((await r.hgetall<Record<string, Expense>>(K.expenses(uid))) ?? {}) : [...memExp(uid).values()];
  return all.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}

export async function getExpense(uid: string, id: string): Promise<Expense | null> {
  const r = db();
  return r ? ((await r.hget<Expense>(K.expenses(uid), id)) ?? null) : (memExp(uid).get(id) ?? null);
}

export async function saveExpense(uid: string, e: Expense): Promise<void> {
  const r = db();
  if (r) await r.hset(K.expenses(uid), { [e.id]: e });
  else memExp(uid).set(e.id, e);
}

export async function deleteExpense(uid: string, id: string): Promise<void> {
  const r = db();
  if (r) await r.hdel(K.expenses(uid), id);
  else memExp(uid).delete(id);
}

export async function getSettings(uid: string): Promise<Settings> {
  const r = db();
  const s = r ? await r.get<Settings>(K.settings(uid)) : mem.settings.get(uid);
  return { budget: 0, ...(s ?? {}) };
}

export async function saveSettings(uid: string, s: Settings): Promise<void> {
  const r = db();
  if (r) await r.set(K.settings(uid), s);
  else mem.settings.set(uid, s);
}

// ---- Proteção contra força bruta no login (bloqueio exponencial) ----
//
// Duas camadas, cada uma com um contador de tentativas desde o último login certo:
//   • por IP:   5 tentativas livres; depois 1 tentativa a cada 1, 2, 4, 8, 16… min (máx. 24 h)
//   • global:  30 tentativas livres somando todos os IPs (contra quem troca de IP); depois o mesmo
// A "trava" é uma chave criada com SET NX + validade: só UMA tentativa passa por janela, mesmo
// que centenas cheguem ao mesmo tempo. O contador zera após 24 h sem tentativas ou num login certo.
const BASE_S = 60;
const MAX_S = 24 * 3600;
const COUNTER_TTL_S = 24 * 3600;
const SCOPES = [
  { name: "ip", free: 5 },
  { name: "global", free: 30 },
] as const;

const lockSeconds = (n: number, free: number) => Math.min(BASE_S * 2 ** (n - free - 1), MAX_S);
const keyCount = (scope: string, id: string) => `gastos:login:${scope}:${id}:n`;
const keyGate = (scope: string, id: string) => `gastos:login:${scope}:${id}:gate`;

type MemCounter = { n: number; expires: number; gateUntil: number };
const memLogin = ((globalThis as unknown as { __gastosLogin?: Map<string, MemCounter> }).__gastosLogin ??= new Map());

/** Reserva uma tentativa nas duas camadas. Se alguma estiver travada, devolve em quantos segundos libera. */
async function reserve(scope: string, id: string, free: number): Promise<number> {
  const r = db();
  if (r) {
    const n = await r.incr(keyCount(scope, id));
    await r.expire(keyCount(scope, id), COUNTER_TTL_S);
    if (n <= free) return 0;
    const lock = lockSeconds(n, free);
    const got = await r.set(keyGate(scope, id), 1, { nx: true, ex: lock });
    if (got) return 0;
    await r.decr(keyCount(scope, id)); // tentativa barrada não conta para escalar
    return Math.max(1, await r.ttl(keyGate(scope, id)));
  }
  const now = Date.now();
  const k = `${scope}:${id}`;
  let c = memLogin.get(k);
  if (!c || c.expires < now) c = { n: 0, expires: 0, gateUntil: 0 };
  c.n++;
  c.expires = now + COUNTER_TTL_S * 1000;
  memLogin.set(k, c);
  if (c.n <= free) return 0;
  if (c.gateUntil > now) { c.n--; return Math.ceil((c.gateUntil - now) / 1000); }
  c.gateUntil = now + lockSeconds(c.n, free) * 1000;
  return 0;
}

async function release(scope: string, id: string) {
  const r = db();
  if (r) await r.del(keyCount(scope, id), keyGate(scope, id));
  else memLogin.delete(`${scope}:${id}`);
}

/** Antes de checar a senha. Retorna 0 se pode tentar, ou os segundos até liberar. */
export async function reserveLoginAttempt(ip: string): Promise<number> {
  const done: string[] = [];
  for (const sc of SCOPES) {
    const id = sc.name === "ip" ? ip : "all";
    const wait = await reserve(sc.name, id, sc.free);
    if (wait) {
      // Barrada numa camada posterior: devolve a tentativa já contada nas anteriores.
      for (const prev of done) await unreserve(prev, prev === "ip" ? ip : "all");
      return wait;
    }
    done.push(sc.name);
  }
  return 0;
}

async function unreserve(scope: string, id: string) {
  const r = db();
  if (r) await r.decr(keyCount(scope, id));
  else {
    const c = memLogin.get(`${scope}:${id}`);
    if (c && c.n > 0) c.n--;
  }
}

/** Depois de um erro: quanto tempo a PRÓXIMA tentativa deste IP vai ter de esperar (0 = nenhum). */
export async function nextLoginWait(ip: string): Promise<{ wait: number; left: number }> {
  const r = db();
  const free = SCOPES[0].free;
  const n = r ? ((await r.get<number>(keyCount("ip", ip))) ?? 0) : (memLogin.get(`ip:${ip}`)?.n ?? 0);
  return n <= free ? { wait: 0, left: free - n } : { wait: lockSeconds(n, free), left: 0 };
}

/** Login certo: zera o IP e a camada global. */
export async function clearLoginAttempts(ip: string): Promise<void> {
  await release("ip", ip);
  await release("global", "all");
}
