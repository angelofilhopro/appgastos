const nf = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const brl = (cents: number) => nf.format(cents / 100);
export const brlShort = (cents: number) => {
  const v = cents / 100;
  if (Math.abs(v) >= 1000) return `R$ ${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return `R$ ${Math.round(v).toLocaleString("pt-BR")}`;
};
/** Separa reais e centavos para tipografia grande (ex.: ["R$ 1.234", ",56"]). */
export const brlParts = (cents: number): [string, string] => {
  const s = nf.format(cents / 100).replace(/ /g, " ");
  const i = s.lastIndexOf(",");
  return [s.slice(0, i), s.slice(i)];
};

const pad = (n: number) => String(n).padStart(2, "0");
export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const ymOf = (iso: string) => iso.slice(0, 7);
export const addMonths = (ym: string, n: number) => {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
export const daysInMonth = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m, 0).getDate();
};
const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const monthName = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1];
export const monthShort = (ym: string) => monthName(ym).slice(0, 3);
export const monthLabel = (ym: string) => `${monthName(ym)} ${ym.slice(0, 4)}`;
const WD = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
export const dayLabel = (iso: string) => {
  const t = todayISO();
  if (iso === t) return "Hoje";
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (iso === `${y.getFullYear()}-${pad(y.getMonth() + 1)}-${pad(y.getDate())}`) return "Ontem";
  const [yy, mm, dd] = iso.split("-").map(Number);
  const d = new Date(yy, mm - 1, dd);
  const w = WD[d.getDay()];
  return `${w[0].toUpperCase()}${w.slice(1)}, ${dd} de ${MONTHS[mm - 1]}`;
};
export const dayShort = (iso: string) => `${Number(iso.slice(8, 10))}/${iso.slice(5, 7)}`;

/** true quando o usuário acabou de selecionar texto (para um clique não abrir a linha). */
export const isSelectingText = () => typeof window !== "undefined" && !!window.getSelection()?.toString();
