"use client";
import { useEffect, useRef, useState } from "react";
import { CATEGORIES, METHODS, type Expense } from "@/lib/categories";
import { brl, todayISO } from "@/lib/format";

type Draft = Omit<Expense, "id" | "createdAt">;

export default function ExpenseSheet({
  initial,
  defaultCategory,
  lastMethod,
  onClose,
  onSave,
  onDelete,
}: {
  initial?: Expense;
  defaultCategory?: string;
  lastMethod: string;
  onClose: () => void;
  onSave: (d: Draft) => Promise<string | null>;
  onDelete?: () => Promise<void>;
}) {
  const [digits, setDigits] = useState(initial ? String(initial.amount) : "");
  const [category, setCategory] = useState(initial?.category ?? defaultCategory ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [date, setDate] = useState(initial?.date ?? todayISO());
  const [method, setMethod] = useState(initial?.method ?? lastMethod);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const amountRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!initial) setTimeout(() => amountRef.current?.focus(), 250);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [initial, onClose]);

  const amount = Number(digits || 0);
  const valid = amount > 0 && !!category && !!date;

  async function save(e?: React.FormEvent) {
    e?.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    const err = await onSave({ amount, category, description, date, method });
    if (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="sheet" onSubmit={save} role="dialog" aria-label={initial ? "Editar gasto" : "Novo gasto"}>
        <div className="grabber" />
        <div className="sheet-head">
          <button type="button" onClick={onClose}>Cancelar</button>
          <h2>{initial ? "Editar gasto" : "Novo gasto"}</h2>
          <button type="submit" disabled={!valid || busy} style={{ opacity: valid ? 1 : 0.3 }}>Salvar</button>
        </div>

        <input
          ref={amountRef}
          className="amount-input num"
          inputMode="numeric"
          placeholder="R$ 0,00"
          value={digits ? brl(amount) : ""}
          onChange={(e) => setDigits(e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 10))}
          aria-label="Valor"
        />

        <div className="field-label">Categoria</div>
        <div className="chips">
          {CATEGORIES.map((c) => (
            <button type="button" key={c.id} className={`chip ${category === c.id ? "on" : ""}`} onClick={() => setCategory(c.id)}>
              <i style={{ background: c.color }} />
              <span>{c.label}</span>
            </button>
          ))}
        </div>

        <div className="field-label">Descrição</div>
        <input className="input" placeholder="Ex.: Almoço, Uber, Netflix…" value={description} maxLength={120}
          onChange={(e) => setDescription(e.target.value)} />

        <div className="field-label">Forma de pagamento</div>
        <div className="seg">
          {METHODS.map((m) => (
            <button type="button" key={m.id} className={method === m.id ? "on" : ""} onClick={() => setMethod(m.id)}>{m.label}</button>
          ))}
        </div>

        <div className="field-label">Data</div>
        <input className="input" type="date" value={date} max="2100-12-31" onChange={(e) => setDate(e.target.value)} />

        <button className="btn" disabled={!valid || busy}>{busy ? "Salvando…" : initial ? "Salvar alterações" : "Adicionar gasto"}</button>
        {onDelete && (
          <button type="button" className="btn ghost" disabled={busy}
            onClick={async () => { if (confirm("Excluir este lançamento?")) { setBusy(true); await onDelete(); } }}>
            Excluir lançamento
          </button>
        )}
        {error && <div className="form-error">{error}</div>}
      </form>
    </div>
  );
}
