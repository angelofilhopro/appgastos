"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { catById, methodLabel, type Expense } from "@/lib/categories";
import { addMonths, brl, brlParts, dayLabel, dayShort, monthLabel, isSelectingText, monthName, monthShort, todayISO, ymOf } from "@/lib/format";
import { LineChart, fmtPct } from "./Charts";
import ExpenseSheet from "./ExpenseSheet";
import { useExpenses, useMonthFromUrl, type Draft } from "./useExpenses";

export default function CategoryView({ id }: { id: string }) {
  const cat = catById(id);
  const { expenses, loadError, toast, flash, save, remove } = useExpenses();
  const [month, setMonth] = useMonthFromUrl();
  const [sheet, setSheet] = useState<{ open: boolean; editing?: Expense }>({ open: false });
  const [sort, setSort] = useState<"date" | "amount">("date");

  const currentYm = ymOf(todayISO());

  const s = useMemo(() => {
    const all = expenses ?? [];
    const inMonth = all.filter((e) => ymOf(e.date) === month);
    const list = inMonth.filter((e) => e.category === id);
    const total = list.reduce((a, e) => a + e.amount, 0);
    const monthTotal = inMonth.reduce((a, e) => a + e.amount, 0);

    const prevYm = addMonths(month, -1);
    const prevTotal = all.filter((e) => e.category === id && ymOf(e.date) === prevYm).reduce((a, e) => a + e.amount, 0);
    const delta = prevTotal > 0 ? (total - prevTotal) / prevTotal : null;

    const biggest = list.reduce<Expense | null>((m, e) => (!m || e.amount > m.amount ? e : m), null);

    // Histórico de 12 meses só desta categoria
    const firstYm = all.length ? ymOf(all[all.length - 1].date) : month;
    const months = Array.from({ length: 12 }, (_, i) => addMonths(month, i - 11));
    const monthly = months.map((ym) =>
      ym < firstYm ? null : all.filter((e) => e.category === id && ymOf(e.date) === ym).reduce((a, e) => a + e.amount, 0),
    );
    const prev6 = Array.from({ length: 6 }, (_, i) => addMonths(month, -(i + 1))).filter((ym) => ym >= firstYm);
    const avg6 = prev6.length
      ? prev6.reduce((a, ym) => a + all.filter((e) => e.category === id && ymOf(e.date) === ym).reduce((x, e) => x + e.amount, 0), 0) / prev6.length
      : 0;

    // Onde mais gastou: agrupa por descrição (sem o "(3/6)" das parcelas)
    const byPlace = new Map<string, { total: number; n: number }>();
    for (const e of list) {
      const k = (e.description || cat.label).replace(/\s*\(\d+\/\d+\)\s*$/, "");
      const v = byPlace.get(k) ?? { total: 0, n: 0 };
      v.total += e.amount;
      v.n++;
      byPlace.set(k, v);
    }
    const places = [...byPlace.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.total - a.total).slice(0, 6);

    return { list, total, monthTotal, prevYm, prevTotal, delta, biggest, months, monthly, avg6, places };
  }, [expenses, month, id, cat.label]);

  async function saveExpense(d: Draft): Promise<string | null> {
    const editing = sheet.editing;
    const saved = await save(d, editing);
    if (typeof saved === "string") return saved;
    setSheet({ open: false });
    if (saved.category !== id) flash(`Movido para ${catById(saved.category).label}`);
    else flash(editing ? "Alterações salvas" : `${brl(saved.amount)} adicionado`);
    if (!editing && saved.category === id) setMonth(ymOf(saved.date));
    return null;
  }

  if (loadError) return <main className="wrap"><div className="card"><h3>Algo deu errado</h3><p>{loadError}</p></div></main>;

  const [reais, cents] = brlParts(s.total);
  const sorted = sort === "date" ? s.list : [...s.list].sort((a, b) => b.amount - a.amount);
  const groups = new Map<string, Expense[]>();
  if (sort === "date") for (const e of sorted) groups.set(e.date, [...(groups.get(e.date) ?? []), e]);

  const row = (e: Expense) => (
    <button className="tx" key={e.id} onClick={() => !isSelectingText() && setSheet({ open: true, editing: e })}>
      <span className="tx-ic" style={{ background: cat.color }}>{(e.description || cat.label)[0].toUpperCase()}</span>
      <span style={{ minWidth: 0 }}>
        <div className="tx-name">{e.description || cat.label}</div>
        <div className="tx-cat">{sort === "amount" ? `${dayShort(e.date)} · ` : ""}{methodLabel(e.method)}</div>
      </span>
      <span style={{ textAlign: "right" }}>
        <div className="tx-amt num">{brl(e.amount)}</div>
        {s.total > 0 && <div className="tx-cat num">{fmtPct(e.amount / s.total)}</div>}
      </span>
    </button>
  );

  return (
    <main className="wrap">
      <header className="topbar">
        <Link href={month === currentYm ? "/" : `/?m=${month}`} className="back-link" aria-label="Voltar para a visão geral">
          <span aria-hidden>‹</span> Visão geral
        </Link>
        <div className="month-nav">
          <button onClick={() => setMonth(addMonths(month, -1))} aria-label="Mês anterior">‹</button>
          <span>{monthLabel(month)}</span>
          <button onClick={() => setMonth(addMonths(month, 1))} disabled={month >= currentYm} aria-label="Próximo mês">›</button>
        </div>
        <span className="topbar-spacer" />
      </header>

      {!expenses ? (
        <div style={{ display: "grid", gap: 14 }}>
          <div className="skeleton" style={{ height: 160 }} />
          <div className="skeleton" style={{ height: 300 }} />
        </div>
      ) : (
        <>
          <section className="hero">
            <div className="eyebrow cat-eyebrow"><i style={{ background: cat.color }} />{cat.label}</div>
            <div className="hero-value num">{reais}<small>{cents}</small></div>
            <div className="hero-meta">
              {s.monthTotal > 0 && <span className="pill num">{fmtPct(s.total / s.monthTotal)} dos gastos de {monthName(month)}</span>}
              <span className="pill num">{s.list.length} {s.list.length === 1 ? "lançamento" : "lançamentos"}</span>
              {s.delta != null && (
                <span className={`pill num ${s.delta > 0 ? "up" : "down"}`}>
                  {s.delta > 0 ? "▲" : "▼"} {Math.abs(Math.round(s.delta * 100))}%
                  <span style={{ color: "var(--ink-2)", fontWeight: 500 }}>vs {monthShort(s.prevYm)}</span>
                </span>
              )}
            </div>
          </section>

          <div className="grid">
            <div className="card span-4">
              <div className="card-title">Ticket médio</div>
              <div className="kpi-value num">{s.list.length ? brl(s.total / s.list.length) : "—"}</div>
              <div className="kpi-sub">por lançamento</div>
            </div>
            <div className="card span-4">
              <div className="card-title">Maior gasto</div>
              <div className="kpi-value num">{s.biggest ? brl(s.biggest.amount) : "—"}</div>
              <div className="kpi-sub">{s.biggest ? `${s.biggest.description || cat.label} · ${dayShort(s.biggest.date)}` : "sem lançamentos"}</div>
            </div>
            <div className="card span-4">
              <div className="card-title">Média mensal</div>
              <div className="kpi-value num">{s.avg6 ? brl(s.avg6) : "—"}</div>
              <div className="kpi-sub">{s.avg6 ? `${monthName(s.prevYm)}: ${brl(s.prevTotal)} · até 6 meses` : "ainda sem histórico"}</div>
            </div>

            <div className="card white span-8">
              <div className="card-title">Últimos 12 meses</div>
              <h3>{cat.label} mês a mês</h3>
              <LineChart
                labels={s.months.map(monthShort)}
                tipLabels={s.months.map(monthLabel)}
                series={[{ name: cat.label, color: cat.color, values: s.monthly, area: true }]}
                highlight={11}
                height={200}
              />
            </div>

            <div className="card white span-4">
              <div className="card-title">Onde mais gastou</div>
              <h3>Top do mês</h3>
              {s.places.length ? (
                <div className="hbar">
                  {s.places.map((p) => (
                    <div className="place-row" key={p.name}>
                      <div className="place-head">
                        <span className="place-name">{p.name}</span>
                        <span className="v num">{brl(p.total)}</span>
                      </div>
                      <div className="hbar-track"><div style={{ width: `${(p.total / s.places[0].total) * 100}%`, background: cat.color }} /></div>
                      <div className="kpi-sub num" style={{ marginTop: 4 }}>{p.n}× · {fmtPct(p.total / s.total)}</div>
                    </div>
                  ))}
                </div>
              ) : <div className="empty">—</div>}
            </div>
          </div>

          <h2 className="section-title">
            Lançamentos
            {s.list.length > 1 && (
              <div className="seg seg-sm" role="group" aria-label="Ordenar">
                <button className={sort === "date" ? "on" : ""} onClick={() => setSort("date")}>Data</button>
                <button className={sort === "amount" ? "on" : ""} onClick={() => setSort("amount")}>Valor</button>
              </div>
            )}
          </h2>
          {s.list.length === 0 && <div className="empty">Nenhum lançamento de {cat.label} em {monthName(month)}.</div>}
          {sort === "date"
            ? [...groups.entries()].map(([date, items]) => (
                <div className="tx-group" key={date}>
                  <div className="tx-day"><span>{dayLabel(date)}</span><span className="num">{brl(items.reduce((a, e) => a + e.amount, 0))}</span></div>
                  <div className="tx-list">{items.map(row)}</div>
                </div>
              ))
            : s.list.length > 0 && <div className="tx-list">{sorted.map(row)}</div>}
        </>
      )}

      <button className="fab" onClick={() => setSheet({ open: true })}><span>+</span>Novo gasto</button>

      {sheet.open && (
        <ExpenseSheet
          key={sheet.editing?.id ?? "new"}
          initial={sheet.editing}
          defaultCategory={id}
          lastMethod={expenses?.[0]?.method ?? "credito"}
          onClose={() => setSheet({ open: false })}
          onSave={saveExpense}
          onDelete={sheet.editing ? async () => { await remove(sheet.editing!.id); setSheet({ open: false }); flash("Lançamento excluído"); } : undefined}
        />
      )}
      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
