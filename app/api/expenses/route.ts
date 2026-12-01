import { listExpenses, saveExpense } from "@/lib/db";
import { err, parseExpense } from "@/lib/validate";
import { currentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await listExpenses(await currentUser()));
  } catch (e) {
    return err((e as Error).message, 500);
  }
}

export async function POST(req: Request) {
  const parsed = parseExpense(await req.json().catch(() => null));
  if (typeof parsed === "string") return err(parsed);
  const expense = { ...parsed, id: crypto.randomUUID(), createdAt: Date.now() };
  try {
    await saveExpense(await currentUser(), expense);
    return Response.json(expense, { status: 201 });
  } catch (e) {
    return err((e as Error).message, 500);
  }
}
