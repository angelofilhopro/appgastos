import { getSettings, saveSettings } from "@/lib/db";
import { err } from "@/lib/validate";
import { currentUser } from "@/lib/session";
import { getUser, getUsers } from "@/lib/users";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const uid = await currentUser();
    // Nome da conta e se há mais de uma, para o menu mostrar "Conectado como …".
    return Response.json({ ...(await getSettings(uid)), user: getUser(uid)?.name ?? uid, multiUser: getUsers().length > 1 });
  } catch (e) {
    return err((e as Error).message, 500);
  }
}

export async function PUT(req: Request) {
  const body = (await req.json().catch(() => null)) as { budget?: unknown } | null;
  const budget = Number(body?.budget);
  if (!Number.isInteger(budget) || budget < 0 || budget > 100_000_000_00) return err("Orçamento inválido");
  await saveSettings(await currentUser(), { budget });
  return Response.json({ budget });
}
