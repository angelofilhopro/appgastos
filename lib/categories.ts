// Edite à vontade: id é o que fica salvo no banco, então evite renomear ids já usados.
// As 8 cores seguem uma paleta validada para daltonismo; "parcelas" é grafite e "outros" é cinza claro.
export const CATEGORIES = [
  { id: "alimentacao", label: "Alimentação", color: "#257de0" },
  { id: "mercado", label: "Mercado", color: "#f47230" },
  { id: "transporte", label: "Transporte", color: "#00b894" },
  { id: "casa", label: "Casa & Contas", color: "#f2a600" },
  { id: "saude", label: "Saúde", color: "#ee7fac" },
  { id: "lazer", label: "Lazer", color: "#008a17" },
  { id: "compras", label: "Compras", color: "#6a4ce2" },
  { id: "assinaturas", label: "Assinaturas", color: "#ec4647" },
  { id: "parcelas", label: "Parcelas", color: "#48484a" },
  { id: "outros", label: "Outros", color: "#a1a1a6" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];
export const CATEGORY_IDS = CATEGORIES.map((c) => c.id) as string[];
export const catById = (id: string) =>
  CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[CATEGORIES.length - 1];

export const METHODS = [
  { id: "credito", label: "Crédito" },
  { id: "debito", label: "Débito" },
  { id: "pix", label: "Pix" },
  { id: "dinheiro", label: "Dinheiro" },
] as const;
export const METHOD_IDS = METHODS.map((m) => m.id) as string[];
export const methodLabel = (id: string) => METHODS.find((m) => m.id === id)?.label ?? id;

export type Expense = {
  id: string;
  amount: number; // em centavos
  category: string;
  description: string;
  date: string; // YYYY-MM-DD
  method: string;
  createdAt: number;
};

export type Settings = { budget: number; user?: string; multiUser?: boolean }; // orçamento em centavos (0 = sem orçamento)
