import { CATEGORY_IDS, METHOD_IDS, type Expense } from "./categories";

export function parseExpense(body: unknown): Omit<Expense, "id" | "createdAt"> | string {
  if (!body || typeof body !== "object") return "Dados inválidos";
  const b = body as Record<string, unknown>;
  const amount = Number(b.amount);
  if (!Number.isInteger(amount) || amount <= 0 || amount > 100_000_000_00) return "Valor inválido";
  if (typeof b.category !== "string" || !CATEGORY_IDS.includes(b.category)) return "Categoria inválida";
  if (typeof b.method !== "string" || !METHOD_IDS.includes(b.method)) return "Forma de pagamento inválida";
  if (typeof b.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(b.date) || isNaN(Date.parse(b.date))) return "Data inválida";
  const description = typeof b.description === "string" ? b.description.trim().slice(0, 120) : "";
  return { amount, category: b.category, method: b.method, date: b.date, description };
}

export const err = (msg: string, status = 400) => Response.json({ error: msg }, { status });
