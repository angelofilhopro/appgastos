import { deleteExpense, getExpense, saveExpense } from "@/lib/db";
import { err, parseExpense } from "@/lib/validate";
import { currentUser } from "@/lib/session";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: Request, { params }: Ctx) {
  const { id } = await params;
  const uid = await currentUser();
  const current = await getExpense(uid, id);
  if (!current) return err("Lançamento não encontrado", 404);
  const parsed = parseExpense(await req.json().catch(() => null));
  if (typeof parsed === "string") return err(parsed);
  const updated = { ...current, ...parsed };
  await saveExpense(uid, updated);
  return Response.json(updated);
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  await deleteExpense(await currentUser(), id);
  return Response.json({ ok: true });
}
