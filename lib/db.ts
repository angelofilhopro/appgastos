import { Redis } from "@upstash/redis";
import type { Expense, Settings } from "./categories";

const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;

// Sem Redis configurado: armazenamento em memória, só para testar localmente.
// Na Vercel isso perderia dados, então lá exigimos o banco.
type Mem = { expenses: Map<string, Expense>; settings: Settings; fails: Map<string, { n: number; until: number }> };
const g = globalThis as unknown as { __gastosMem?: Mem };
const mem: Mem = (g.__gastosMem ??= { expenses: new Map(), settings: { budget: 0 }, fails: new Map() });

function db() {
  if (!redis && process.env.VERCEL) {
    throw new Error("Banco não configurado: conecte o Upstash Redis ao projeto na Vercel.");
  }
  return redis;
}

const K = { expenses: "gastos:expenses", settings: "gastos:settings", fail: (ip: string) => `gastos:loginfail:${ip}` };

export async function listExpenses(): Promise<Expense[]> {
  const r = db();
  const all = r ? Object.values((await r.hgetall<Record<string, Expense>>(K.expenses)) ?? {}) : [...mem.expenses.values()];
  return all.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}

export async function getExpense(id: string): Promise<Expense | null> {
  const r = db();
  return r ? ((await r.hget<Expense>(K.expenses, id)) ?? null) : (mem.expenses.get(id) ?? null);
}

export async function saveExpense(e: Expense): Promise<void> {
  const r = db();
  if (r) await r.hset(K.expenses, { [e.id]: e });
  else mem.expenses.set(e.id, e);
}

export async function deleteExpense(id: string): Promise<void> {
  const r = db();
  if (r) await r.hdel(K.expenses, id);
  else mem.expenses.delete(id);
}

export async function getSettings(): Promise<Settings> {
  const r = db();
  const s = r ? await r.get<Settings>(K.settings) : mem.settings;
  return { budget: 0, ...(s ?? {}) };
}

export async function saveSettings(s: Settings): Promise<void> {
  const r = db();
  if (r) await r.set(K.settings, s);
  else mem.settings = s;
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
