import { headers } from "next/headers";

/** Usuário autenticado da requisição atual (definido pelo middleware). */
export async function currentUser(): Promise<string> {
  const uid = (await headers()).get("x-gastos-user");
  if (!uid) throw new Error("Sessão ausente");
  return uid;
}
