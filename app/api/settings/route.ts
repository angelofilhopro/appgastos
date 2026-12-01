import { getSettings, saveSettings } from "@/lib/db";
import { err } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await getSettings());
  } catch (e) {
    return err((e as Error).message, 500);
  }
}

export async function PUT(req: Request) {
  const body = (await req.json().catch(() => null)) as { budget?: unknown } | null;
  const budget = Number(body?.budget);
  if (!Number.isInteger(budget) || budget < 0 || budget > 100_000_000_00) return err("Orçamento inválido");
  await saveSettings({ budget });
  return Response.json({ budget });
}
