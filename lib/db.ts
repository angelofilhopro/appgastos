import { Redis } from "@upstash/redis";
import type { Expense, Settings } from "./categories";
import { PRINCIPAL } from "./users";

const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;

// Sem Redis configurado: armazenamento em memória, só para testar localmente.
// Na Vercel isso perderia dados, então lá exigimos o banco.
type Mem = { expenses: Map<string, Map<string, Expense>>; settings: Map<string, Settings>; fails: Map<string, { n: number; until: number }> };
const g = globalThis as unknown as { __gastosMem2?: Mem };
const mem: Mem = (g.__gastosMem2 ??= { expenses: new Map(), settings: new Map(), fails: new Map() });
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
  fail: (ip: string) => `gastos:loginfail:${ip}`,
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

// ---- Proteção contra força bruta no login: 8 erros → bloqueio de 15 min por IP
const MAX_FAILS = 8;
const WINDOW_S = 15 * 60;

export async function isLoginBlocked(ip: string): Promise<boolean> {
  const r = db();
  if (r) return ((await r.get<number>(K.fail(ip))) ?? 0) >= MAX_FAILS;
  const f = mem.fails.get(ip);
  return !!f && f.until > Date.now() && f.n >= MAX_FAILS;
}

export async function registerLoginFail(ip: string): Promise<void> {
  const r = db();
  if (r) {
    const n = await r.incr(K.fail(ip));
    if (n === 1) await r.expire(K.fail(ip), WINDOW_S);
    return;
  }
  const f = mem.fails.get(ip);
  if (!f || f.until < Date.now()) mem.fails.set(ip, { n: 1, until: Date.now() + WINDOW_S * 1000 });
  else f.n++;
}

export async function clearLoginFails(ip: string): Promise<void> {
  const r = db();
  if (r) await r.del(K.fail(ip));
  else mem.fails.delete(ip);
}
