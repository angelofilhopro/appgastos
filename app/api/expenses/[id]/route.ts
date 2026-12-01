import { deleteExpense, getExpense, saveExpense } from "@/lib/db";
import { err, parseExpense } from "@/lib/validate";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: Request, { params }: Ctx) {
  const { id } = await params;
  const current = await getExpense(id);
  if (!current) return err("Lançamento não encontrado", 404);
  const parsed = parseExpense(await req.json().catch(() => null));
  if (typeof parsed === "string") return err(parsed);
  const updated = { ...current, ...parsed };
  await saveExpense(updated);
  return Response.json(updated);
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  await deleteExpense(id);
  return Response.json({ ok: true });
}
