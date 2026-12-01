"use client";
import { useState } from "react";

export default function LoginPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (res.ok) {
      window.location.href = "/";
      return;
    }
    const data = await res.json().catch(() => ({}));
    setError(data.error ?? "Não foi possível entrar");
    setLoading(false);
  }

  return (
    <main className="login">
      <form className="login-box" onSubmit={submit}>
        <div className="brand-dot">R$</div>
        <h1>Gastos</h1>
        <p>Digite sua senha para continuar.</p>
        <input
          className="input"
          type="password"
          autoComplete="current-password"
          placeholder="Senha"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoFocus
        />
        <button className="btn" disabled={!password || loading}>
          {loading ? "Entrando…" : "Entrar"}
        </button>
        {error && <div className="form-error">{error}</div>}
      </form>
    </main>
  );
}
