"use client";
import { useCallback, useEffect, useState } from "react";
import type { Expense, Settings } from "@/lib/categories";
import { addMonths, todayISO, ymOf } from "@/lib/format";

export type Draft = Omit<Expense, "id" | "createdAt">;

const sortExp = (a: Expense, b: Expense) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt;

/** Carrega lançamentos e configurações e expõe as ações de salvar/excluir. */
export function useExpenses() {
  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  const [settings, setSettings] = useState<Settings>({ budget: 0 });
  const [loadError, setLoadError] = useState("");
  const [toast, setToast] = useState("");

  const flash = useCallback((m: string) => {
    setToast(m);
    setTimeout(() => setToast(""), 1800);
  }, []);

  useEffect(() => {
    (async () => {
      const [e, s] = await Promise.all([fetch("/api/expenses"), fetch("/api/settings")]);
      if (e.status === 401) { window.location.href = "/login"; return; }
      if (!e.ok) { setLoadError((await e.json().catch(() => ({}))).error ?? "Erro ao carregar"); return; }
      setExpenses(await e.json());
      if (s.ok) setSettings(await s.json());
    })();
  }, []);

  /** Cria ou atualiza. Retorna o lançamento salvo ou uma mensagem de erro. */
  async function save(d: Draft, editing?: Expense): Promise<Expense | string> {
    const res = await fetch(editing ? `/api/expenses/${editing.id}` : "/api/expenses", {
      method: editing ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(d),
    });
    if (!res.ok) return (await res.json().catch(() => ({}))).error ?? "Erro ao salvar";
    const saved: Expense = await res.json();
    setExpenses((prev) => [saved, ...(prev ?? []).filter((e) => e.id !== saved.id)].sort(sortExp));
    return saved;
  }

  async function remove(id: string) {
    await fetch(`/api/expenses/${id}`, { method: "DELETE" });
    setExpenses((prev) => (prev ?? []).filter((e) => e.id !== id));
  }

  return { expenses, settings, setSettings, loadError, toast, flash, save, remove };
}

/** Mês vindo da URL (?m=AAAA-MM), validado; senão o mês atual. Lido após montar para não quebrar a hidratação. */
export function useMonthFromUrl() {
  const current = ymOf(todayISO());
  const [month, setMonth] = useState(current);
  useEffect(() => {
    const m = new URLSearchParams(window.location.search).get("m");
    if (m && /^\d{4}-\d{2}$/.test(m) && m <= current && m >= addMonths(current, -120)) setMonth(m);
  }, [current]);
  // Mantém a URL em sincronia, para o "voltar" do navegador e links preservarem o mês.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (month === current) url.searchParams.delete("m");
    else url.searchParams.set("m", month);
    window.history.replaceState(null, "", url);
  }, [month, current]);
  return [month, setMonth] as const;
}
