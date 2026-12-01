// Usuários vêm das variáveis de ambiente — nada de cadastro no banco:
//
//   APP_PASSWORD            → conta principal (id "principal"; usa as chaves antigas do banco)
//   APP_USER_NAME           → (opcional) nome exibido da conta principal
//   USER_<NOME>_PASSWORD    → uma conta extra por variável, ex.: USER_MARIA_PASSWORD
//
// Cada conta tem os próprios lançamentos, orçamento e sessão.

export type User = { id: string; name: string; password: string };

export const PRINCIPAL = "principal";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

export function getUsers(): User[] {
  const users: User[] = [];
  const main = process.env.APP_PASSWORD;
  if (main) users.push({ id: PRINCIPAL, name: process.env.APP_USER_NAME || "Principal", password: main });
  for (const [key, value] of Object.entries(process.env)) {
    const m = key.match(/^USER_([A-Z0-9]+)_PASSWORD$/);
    if (!m || !value) continue;
    const id = m[1].toLowerCase();
    if (id === PRINCIPAL) continue;
    users.push({ id, name: cap(m[1]), password: value });
  }
  return users;
}

export const getUser = (id: string) => getUsers().find((u) => u.id === id) ?? null;
