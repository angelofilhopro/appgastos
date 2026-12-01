"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CATEGORIES, METHODS, catById, methodLabel, type Expense, type Settings } from "@/lib/categories";
import { addMonths, brl, brlParts, dayLabel, dayShort, daysInMonth, monthLabel, monthName, monthShort, todayISO, ymOf } from "@/lib/format";
import { Donut, LineChart, type Slice } from "./Charts";
import ExpenseSheet from "./ExpenseSheet";

type Draft = Omit<Expense, "id" | "createdAt">;

export default function Dashboard() {
  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  const [settings, setSettings] = useState<Settings>({ budget: 0 });
  const [loadError, setLoadError] = useState("");
  const [month, setMonth] = useState(() => ymOf(todayISO()));
  const [sheet, setSheet] = useState<{ open: boolean; editing?: Expense }>({ open: false });
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState("");

  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(""), 1800); };

  const load = useCallback(async () => {
    const [e, s] = await Promise.all([fetch("/api/expenses"), fetch("/api/settings")]);
    if (e.status === 401) { window.location.href = "/login"; return; }
    if (!e.ok) { setLoadError((await e.json().catch(() => ({}))).error ?? "Erro ao carregar"); return; }
    setExpenses(await e.json());
    if (s.ok) setSettings(await s.json());
  }, []);
  useEffect(() => { load(); }, [load]);

  const today = todayISO();
  const currentYm = ymOf(today);
  const isCurrent = month === currentYm;

  const lastMethod = expenses?.[0]?.method ?? "credito";

  /* ---------------- Cálculos ---------------- */
  const s = useMemo(() => {
    const all = expenses ?? [];
    const byMonth = new Map<string, number>();
    for (const e of all) byMonth.set(ymOf(e.date), (byMonth.get(ymOf(e.date)) ?? 0) + e.amount);

    const list = all.filter((e) => ymOf(e.date) === month);
    const total = list.reduce((a, e) => a + e.amount, 0);
    const dim = daysInMonth(month);
    const elapsed = isCurrent ? Number(today.slice(8, 10)) : month < currentYm ? dim : 0;

    // Comparação justa: mês anterior até o mesmo dia (no mês atual) ou mês inteiro (meses passados)
    const prevYm = addMonths(month, -1);
    const prevList = all.filter((e) => ymOf(e.date) === prevYm);
    const prevCut = isCurrent ? Math.min(elapsed, daysInMonth(prevYm)) : 31;
    const prevSame = prevList.filter((e) => Number(e.date.slice(8, 10)) <= prevCut).reduce((a, e) => a + e.amount, 0);
    const prevTotal = byMonth.get(prevYm) ?? 0;
    const delta = prevSame > 0 ? (total - prevSame) / prevSame : null;

    const avgDaily = elapsed > 0 ? total / elapsed : 0;
    const projection = isCurrent ? Math.round(avgDaily * dim) : total;
    const biggest = list.reduce<Expense | null>((m, e) => (!m || e.amount > m.amount ? e : m), null);
    const todayTotal = all.filter((e) => e.date === today).reduce((a, e) => a + e.amount, 0);

    // Categorias (cor segue a categoria, ordem por valor)
    const catMap = new Map<string, number>();
    for (const e of list) catMap.set(e.category, (catMap.get(e.category) ?? 0) + e.amount);
    const slices: Slice[] = [...catMap.entries()]
      .map(([id, value]) => { const c = catById(id); return { id, label: c.label, color: c.color, value }; })
      .sort((a, b) => b.value - a.value);

    // Categoria que mais cresceu vs média dos 3 meses anteriores
    let riser: { label: string; diff: number } | null = null;
    for (const c of CATEGORIES) {
      const now = catMap.get(c.id) ?? 0;
      let base = 0;
      for (let k = 1; k <= 3; k++) {
        const ym = addMonths(month, -k);
        base += all.filter((e) => e.category === c.id && ymOf(e.date) === ym).reduce((a, e) => a + e.amount, 0);
      }
      const diff = now - base / 3;
      if (diff > 0 && (!riser || diff > riser.diff)) riser = { label: c.label, diff };
    }

    // Últimos 12 meses terminando no mês selecionado
    const months = Array.from({ length: 12 }, (_, i) => addMonths(month, i - 11));
    const firstYm = all.length ? ymOf(all[all.length - 1].date) : month;
    const monthly = months.map((ym) => (ym < firstYm ? null : byMonth.get(ym) ?? 0));

    // Média mensal dos 6 meses anteriores (só meses com dados)
    const prev6 = Array.from({ length: 6 }, (_, i) => addMonths(month, -(i + 1))).filter((ym) => ym >= firstYm);
    const avg6 = prev6.length ? prev6.reduce((a, ym) => a + (byMonth.get(ym) ?? 0), 0) / prev6.length : 0;

    // Ritmo: acumulado por dia, mês atual vs anterior
    const cum = (items: Expense[], days: number, upTo: number) => {
      const per = new Array(days).fill(0);
      for (const e of items) per[Number(e.date.slice(8, 10)) - 1] += e.amount;
      let acc = 0;
      return per.map((v, i) => { acc += v; return i < upTo ? acc : null; });
    };
    const paceDays = Math.max(dim, daysInMonth(prevYm));
    const paceCur = cum(list, paceDays, elapsed || dim);
    const pacePrev = cum(prevList, paceDays, daysInMonth(prevYm));

    // Formas de pagamento
    const methods = METHODS.map((m) => ({ ...m, value: list.filter((e) => e.method === m.id).reduce((a, e) => a + e.amount, 0) }))
      .filter((m) => m.value > 0).sort((a, b) => b.value - a.value);

    // Fim de semana vs dia útil
    const weekend = list.filter((e) => { const [y, mo, d] = e.date.split("-").map(Number); const wd = new Date(y, mo - 1, d).getDay(); return wd === 0 || wd === 6; })
      .reduce((a, e) => a + e.amount, 0);

    return { list, total, dim, elapsed, prevYm, prevTotal, prevSame, delta, avgDaily, projection, biggest, todayTotal, slices, riser, months, monthly, avg6, paceDays, paceCur, pacePrev, methods, weekend };
  }, [expenses, month, isCurrent, today, currentYm]);

  /* ---------------- Ações ---------------- */
  async function saveExpense(d: Draft): Promise<string | null> {
    const editing = sheet.editing;
    const res = await fetch(editing ? `/api/expenses/${editing.id}` : "/api/expenses", {
      method: editing ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(d),
    });
    if (!res.ok) return (await res.json().catch(() => ({}))).error ?? "Erro ao salvar";
    const saved: Expense = await res.json();
    setExpenses((prev) => {
      const rest = (prev ?? []).filter((e) => e.id !== saved.id);
      return [saved, ...rest].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
    });
    setSheet({ open: false });
    if (!editing) setMonth(ymOf(saved.date));
    flash(editing ? "Alterações salvas" : `${brl(saved.amount)} adicionado`);
    return null;
  }

  async function removeExpense(id: string) {
    await fetch(`/api/expenses/${id}`, { method: "DELETE" });
    setExpenses((prev) => (prev ?? []).filter((e) => e.id !== id));
    setSheet({ open: false });
    flash("Lançamento excluído");
  }

  async function saveBudget(cents: number) {
    const res = await fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ budget: cents }) });
    if (res.ok) { setSettings(await res.json()); setBudgetOpen(false); flash("Orçamento atualizado"); }
  }

  function exportCsv() {
    const rows = [["data", "descricao", "categoria", "forma_pagamento", "valor"]];
    for (const e of [...(expenses ?? [])].reverse())
      rows.push([e.date, e.description, catById(e.category).label, methodLabel(e.method), (e.amount / 100).toFixed(2).replace(".", ",")]);
    const csv = "﻿" + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `gastos-${today}.csv`;
    a.click();
    setMenuOpen(false);
  }

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    window.location.href = "/login";
  }

  /* ---------------- Render ---------------- */
  if (loadError) return <main className="wrap"><div className="card"><h3>Algo deu errado</h3><p>{loadError}</p></div></main>;

  const [reais, cents] = brlParts(s.total);
  const budget = settings.budget;
  const budgetPct = budget ? s.total / budget : 0;
  const remaining = budget - s.total;
  const daysLeft = isCurrent ? s.dim - s.elapsed + 1 : 0;

  const q = query.trim().toLowerCase();
  const filtered = s.list.filter((e) => !q || e.description.toLowerCase().includes(q) || catById(e.category).label.toLowerCase().includes(q));
  const groups = new Map<string, Expense[]>();
  for (const e of filtered) groups.set(e.date, [...(groups.get(e.date) ?? []), e]);

  return (
    <main className="wrap">
      <header className="topbar">
        <div className="brand"><div className="brand-dot">R$</div>Gastos</div>
        <div className="month-nav">
          <button onClick={() => setMonth(addMonths(month, -1))} aria-label="Mês anterior">‹</button>
          <span>{monthLabel(month)}</span>
          <button onClick={() => setMonth(addMonths(month, 1))} disabled={month >= currentYm} aria-label="Próximo mês">›</button>
        </div>
        <div style={{ position: "relative" }}>
          <button className="icon-btn" onClick={() => setMenuOpen(!menuOpen)} aria-label="Menu">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
          </button>
          {menuOpen && (
            <div className="menu" onMouseLeave={() => setMenuOpen(false)}>
              <button onClick={() => { setBudgetOpen(true); setMenuOpen(false); }}>Definir orçamento mensal</button>
              {!isCurrent && <button onClick={() => { setMonth(currentYm); setMenuOpen(false); }}>Voltar ao mês atual</button>}
              <button onClick={exportCsv}>Exportar CSV</button>
              <button className="danger" onClick={logout}>Sair</button>
            </div>
          )}
        </div>
      </header>

      {!expenses ? (
        <div style={{ display: "grid", gap: 14 }}>
          <div className="skeleton" style={{ height: 160 }} />
          <div className="skeleton" style={{ height: 300 }} />
        </div>
      ) : (
        <>
          <section className="hero">
            <div className="eyebrow">{isCurrent ? "Gasto este mês" : `Gasto em ${monthName(month)}`}</div>
            <div className="hero-value num">{reais}<small>{cents}</small></div>
            <div className="hero-meta">
              {s.delta != null && (
                <span className={`pill num ${s.delta > 0 ? "up" : "down"}`}>
                  {s.delta > 0 ? "▲" : "▼"} {Math.abs(Math.round(s.delta * 100))}%
                  <span style={{ color: "var(--ink-2)", fontWeight: 500 }}>
                    vs {monthShort(s.prevYm)}{isCurrent ? ` até dia ${s.elapsed}` : ""}
                  </span>
                </span>
              )}
              <span className="pill num">{s.list.length} {s.list.length === 1 ? "lançamento" : "lançamentos"}</span>
              {isCurrent && <span className="pill num">Hoje: {brl(s.todayTotal)}</span>}
            </div>
          </section>

          <div className="grid">
            <Kpi span={3} title="Média por dia" value={brl(s.avgDaily)} sub={`${s.elapsed} de ${s.dim} dias`} />
            <Kpi span={3} title={isCurrent ? "Projeção do mês" : "Ticket médio"}
              value={isCurrent ? brl(s.projection) : brl(s.list.length ? s.total / s.list.length : 0)}
              sub={isCurrent ? "no ritmo atual" : "por lançamento"} />
            <Kpi span={3} title="Maior gasto" value={s.biggest ? brl(s.biggest.amount) : "—"}
              sub={s.biggest ? `${s.biggest.description || catById(s.biggest.category).label} · ${dayShort(s.biggest.date)}` : "sem lançamentos"} />
            <Kpi span={3} title="Média mensal" value={s.avg6 ? brl(s.avg6) : "—"}
              sub={s.avg6 ? (() => {
                const ref = isCurrent ? s.projection : s.total;
                const d = ref - s.avg6;
                return `${isCurrent ? "projeção " : ""}${brl(Math.abs(d))} ${d > 0 ? "acima" : "abaixo"} · 6 meses`;
              })() : "ainda sem histórico"} />

            <div className="card span-4" style={{ cursor: "pointer" }} onClick={() => setBudgetOpen(true)}>
              <div className="card-title">Orçamento <span className="link">{budget ? "Editar" : "Definir"}</span></div>
              {budget ? (
                <>
                  <div className="kpi-value num">{remaining >= 0 ? brl(remaining) : `−${brl(-remaining)}`}</div>
                  <div className="kpi-sub">{remaining >= 0 ? "disponível" : "acima do orçamento"} de {brl(budget)}</div>
                  <div className={`budget-bar ${budgetPct > 1 ? "over" : ""}`}><div style={{ width: `${Math.min(100, budgetPct * 100)}%` }} /></div>
                  <div className="kpi-sub num">
                    {Math.round(budgetPct * 100)}% usado
                    {isCurrent && remaining > 0 && daysLeft > 0 && <> · pode gastar <b style={{ color: "var(--ink)" }}>{brl(remaining / daysLeft)}/dia</b></>}
                  </div>
                  {isCurrent && s.projection > budget && remaining > 0 && (
                    <div className="kpi-sub" style={{ color: "var(--bad)", fontWeight: 600 }}>No ritmo atual, vai passar {brl(s.projection - budget)}.</div>
                  )}
                </>
              ) : (
                <>
                  <div className="kpi-value">Sem limite</div>
                  <div className="kpi-sub">Defina um teto mensal para acompanhar quanto ainda pode gastar por dia.</div>
                </>
              )}
              <div style={{ borderTop: "1px solid var(--line)", margin: "18px 0 14px" }} />
              <div className="card-title">Destaques</div>
              <div className="kpi-sub" style={{ color: "var(--ink)" }}>
                {s.slices[0] ? <>Mais gasto em <b>{s.slices[0].label}</b> ({Math.round((s.slices[0].value / s.total) * 100)}%).</> : "Nenhum gasto ainda."}
              </div>
              {s.riser && <div className="kpi-sub" style={{ color: "var(--ink)" }}><b>{s.riser.label}</b> está {brl(s.riser.diff)} acima da sua média de 3 meses.</div>}
              {s.total > 0 && <div className="kpi-sub" style={{ color: "var(--ink)" }}>Fins de semana: <b>{Math.round((s.weekend / s.total) * 100)}%</b> dos gastos.</div>}
            </div>

            <div className="card white span-8">
              <div className="card-title">Por categoria</div>
              <h3>Para onde foi o dinheiro</h3>
              {s.total > 0 ? <Donut data={s.slices} total={s.total} /> : <div className="empty">Nenhum gasto neste mês.</div>}
            </div>

            <div className="card white span-12">
              <div className="card-title">Últimos 12 meses</div>
              <h3>Evolução mensal</h3>
              <LineChart
                labels={s.months.map(monthShort)}
                tipLabels={s.months.map(monthLabel)}
                series={[{ name: "Total", color: "#0071e3", values: s.monthly, area: true }]}
                highlight={11}
              />
            </div>

            <div className="card white span-8">
              <div className="card-title">Acumulado no mês</div>
              <h3>Ritmo vs {monthName(s.prevYm)}</h3>
              <LineChart
                labels={Array.from({ length: s.paceDays }, (_, i) => String(i + 1))}
                tipLabels={Array.from({ length: s.paceDays }, (_, i) => `Dia ${i + 1}`)}
                series={[
                  { name: monthShort(month), color: "#0071e3", values: s.paceCur, area: true },
                  { name: monthShort(s.prevYm), color: "#a1a1a6", values: s.pacePrev, dashed: true },
                ]}
                height={200}
                everyLabel={5}
                highlight={s.elapsed ? s.elapsed - 1 : undefined}
              />
              <div className="chart-legend">
                <span><i style={{ background: "#0071e3" }} />{monthName(month)}</span>
                <span><i style={{ background: "#a1a1a6" }} />{monthName(s.prevYm)} ({brl(s.prevTotal)})</span>
              </div>
            </div>

            <div className="card white span-4">
              <div className="card-title">Pagamento</div>
              <h3>Como você pagou</h3>
              {s.methods.length ? (
                <div className="hbar">
                  {s.methods.map((m) => (
                    <div className="hbar-row" key={m.id}>
                      <span>{m.label}</span>
                      <div className="hbar-track"><div style={{ width: `${(m.value / s.methods[0].value) * 100}%` }} /></div>
                      <span className="v num">{brl(m.value)}</span>
                    </div>
                  ))}
                </div>
              ) : <div className="empty">—</div>}
            </div>
          </div>

          <h2 className="section-title">Lançamentos <span>{brl(s.total)}</span></h2>
          {s.list.length > 5 && <input className="search" placeholder="Buscar por descrição ou categoria" value={query} onChange={(e) => setQuery(e.target.value)} />}
          {groups.size === 0 && <div className="empty">{q ? "Nada encontrado." : "Toque em “Novo gasto” para começar."}</div>}
          {[...groups.entries()].map(([date, items]) => (
            <div className="tx-group" key={date}>
              <div className="tx-day"><span>{dayLabel(date)}</span><span className="num">{brl(items.reduce((a, e) => a + e.amount, 0))}</span></div>
              <div className="tx-list">
                {items.map((e) => {
                  const c = catById(e.category);
                  return (
                    <button className="tx" key={e.id} onClick={() => setSheet({ open: true, editing: e })}>
                      <span className="tx-ic" style={{ background: c.color }}>{c.label[0]}</span>
                      <span style={{ minWidth: 0 }}>
                        <div className="tx-name">{e.description || c.label}</div>
                        <div className="tx-cat">{c.label} · {methodLabel(e.method)}</div>
                      </span>
                      <span className="tx-amt num">{brl(e.amount)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </>
      )}

      <button className="fab" onClick={() => setSheet({ open: true })}><span>+</span>Novo gasto</button>

      {sheet.open && (
        <ExpenseSheet
          key={sheet.editing?.id ?? "new"}
          initial={sheet.editing}
          lastMethod={lastMethod}
          onClose={() => setSheet({ open: false })}
          onSave={saveExpense}
          onDelete={sheet.editing ? () => removeExpense(sheet.editing!.id) : undefined}
        />
      )}
      {budgetOpen && <BudgetSheet value={budget} onClose={() => setBudgetOpen(false)} onSave={saveBudget} />}
      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}

function Kpi({ span, title, value, sub }: { span: number; title: string; value: string; sub: string }) {
  return (
    <div className={`card span-${span}`}>
      <div className="card-title">{title}</div>
      <div className="kpi-value num">{value}</div>
      <div className="kpi-sub">{sub}</div>
    </div>
  );
}

function BudgetSheet({ value, onClose, onSave }: { value: number; onClose: () => void; onSave: (c: number) => void }) {
  const [digits, setDigits] = useState(value ? String(value) : "");
  const amount = Number(digits || 0);
  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="sheet" onSubmit={(e) => { e.preventDefault(); onSave(amount); }}>
        <div className="grabber" />
        <div className="sheet-head">
          <button type="button" onClick={onClose}>Cancelar</button>
          <h2>Orçamento mensal</h2>
          <span style={{ width: 64 }} />
        </div>
        <input className="amount-input num" inputMode="numeric" autoFocus placeholder="R$ 0,00"
          value={digits ? brl(amount) : ""} onChange={(e) => setDigits(e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 10))} />
        <p className="kpi-sub" style={{ textAlign: "center" }}>Quanto você quer gastar no máximo por mês. Deixe zerado para desativar.</p>
        <button className="btn">Salvar orçamento</button>
      </form>
    </div>
  );
}
