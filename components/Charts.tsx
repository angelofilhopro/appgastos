"use client";
import { useEffect, useRef, useState } from "react";
import { brl, brlShort, isSelectingText } from "@/lib/format";

/* ================= Donut ================= */
export type Slice = { id: string; label: string; color: string; value: number };

export function Donut({ data, total, onSelect }: { data: Slice[]; total: number; onSelect?: (id: string) => void }) {
  const [active, setActive] = useState<string | null>(null);
  const R = 80, SW = 22, C = 2 * Math.PI * R, GAP = data.length > 1 ? 3 : 0;
  let offset = 0;
  const act = data.find((d) => d.id === active);

  return (
    <div className="donut-wrap">
      <svg viewBox="0 0 200 200" width="200" height="200" role="img" aria-label="Gastos por categoria">
        <circle cx="100" cy="100" r={R} fill="none" stroke="#ebebef" strokeWidth={SW} />
        {data.map((d) => {
          const len = (d.value / total) * C;
          const el = (
            <circle
              key={d.id}
              cx="100" cy="100" r={R} fill="none"
              stroke={d.color}
              strokeWidth={active === d.id ? SW + 6 : SW}
              strokeDasharray={`${Math.max(len - GAP, 0.5)} ${C}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 100 100)"
              style={{ transition: "stroke-width .2s, opacity .2s", opacity: active && active !== d.id ? 0.35 : 1, cursor: "pointer" }}
              onPointerEnter={() => setActive(d.id)}
              onPointerLeave={() => setActive(null)}
              onClick={() => onSelect?.(d.id)}
            />
          );
          offset += len;
          return el;
        })}
        <text x="100" y={act ? 86 : 94} textAnchor="middle" fontSize="12" fontWeight="600" fill="#6e6e73">
          {act ? act.label : "Total"}
        </text>
        <text x="100" y={act ? 110 : 118} textAnchor="middle" fontSize="20" fontWeight="800" fill="#0a0a0a" letterSpacing="-0.5" className="num">
          {brlShort(act ? act.value : total)}
        </text>
        {act && (
          <text x="100" y="128" textAnchor="middle" fontSize="11" fontWeight="500" fill="#a1a1a6" className="num">
            {fmtPct(act.value / total)} do total
          </text>
        )}
      </svg>
      <ul className="legend">
        {data.map((d) => (
          <li key={d.id}>
            <button
              type="button"
              className={active === d.id ? "active" : ""}
              onPointerEnter={() => setActive(d.id)}
              onPointerLeave={() => setActive(null)}
              onFocus={() => setActive(d.id)}
              onBlur={() => setActive(null)}
              onClick={() => !isSelectingText() && onSelect?.(d.id)}
              aria-label={`Ver lançamentos de ${d.label}`}
            >
              <span className="sw" style={{ background: d.color }} />
              <span>{d.label}</span>
              <span className="pct num">{fmtPct(d.value / total)}</span>
              <span className="val num">{brl(d.value)}</span>
              <span className="chev" aria-hidden>›</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ================= Line chart ================= */
export type Series = { name: string; color: string; values: (number | null)[]; dashed?: boolean; area?: boolean };

export function LineChart({
  labels,
  tipLabels,
  series,
  highlight,
  height = 220,
  everyLabel = 1,
}: {
  labels: string[];
  tipLabels?: string[];
  series: Series[];
  highlight?: number;
  height?: number;
  everyLabel?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(() => setW(Math.max(200, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = height, PL = 8, PR = 8, PT = 16, PB = 28;
  const [hover, setHover] = useState<number | null>(null);
  const n = labels.length;
  const max = Math.max(1, ...series.flatMap((s) => s.values.filter((v): v is number => v != null)));
  const niceMax = niceCeil(max);
  const x = (i: number) => PL + (n === 1 ? (W - PL - PR) / 2 : (i * (W - PL - PR)) / (n - 1));
  const y = (v: number) => PT + (1 - v / niceMax) * (H - PT - PB);

  const path = (vals: (number | null)[]) => {
    let d = "", pen = false;
    vals.forEach((v, i) => {
      if (v == null) { pen = false; return; }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };

  function onMove(e: React.PointerEvent) {
    const r = ref.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - PL) / (W - PL - PR)) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  }

  const grid = [0.5, 1].map((f) => niceMax * f);
  // Cada rótulo precisa de ~36px; em telas estreitas mostramos menos rótulos.
  const step = Math.max(everyLabel, Math.ceil((n * 36) / (W - PL - PR)));
  const hi = hover ?? null;

  return (
    <div ref={ref} style={{ position: "relative" }} onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)}>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} width={W} height={H}>
        <defs>
          {series.map((s, si) => (
            <linearGradient key={si} id={`g${si}-${s.color.slice(1)}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity=".16" />
              <stop offset="100%" stopColor={s.color} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        <line x1={PL} x2={W - PR} y1={y(0)} y2={y(0)} stroke="#e5e5ea" strokeWidth="1" />
        {grid.map((g) => (
          <g key={g}>
            <line x1={PL} x2={W - PR} y1={y(g)} y2={y(g)} stroke="#f0f0f2" strokeWidth="1" />
            <text x={PL} y={y(g) - 6} fontSize="11" fill="#a1a1a6" className="num">{brlShort(g)}</text>
          </g>
        ))}
        {hi != null && <line x1={x(hi)} x2={x(hi)} y1={PT} y2={y(0)} stroke="#c7c7cc" strokeWidth="1" />}
        {series.map((s, si) => {
          const d = path(s.values);
          const lastIdx = s.values.reduce<number>((acc, v, i) => (v != null ? i : acc), -1);
          const firstIdx = s.values.findIndex((v) => v != null);
          return (
            <g key={si}>
              {s.area && d && lastIdx > firstIdx && (
                <path d={`${d}L${x(lastIdx)},${y(0)}L${x(firstIdx)},${y(0)}Z`} fill={`url(#g${si}-${s.color.slice(1)})`} />
              )}
              <path d={d} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"
                strokeDasharray={s.dashed ? "5 6" : undefined} />
            </g>
          );
        })}
        {series.map((s, si) =>
          s.values.map((v, i) =>
            v != null && (i === hi || (i === highlight && si === 0)) ? (
              <circle key={`${si}-${i}`} cx={x(i)} cy={y(v)} r="6" fill={s.color} stroke="#fff" strokeWidth="2.5" />
            ) : null,
          ),
        )}
        {labels.map((l, i) =>
          (i % step === 0 && (i === n - 1 || n - 1 - i >= step)) || i === n - 1 ? (
            <text key={i} x={x(i)} y={H - 8} fontSize="11" textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}
              fill={i === highlight ? "#0a0a0a" : "#a1a1a6"} fontWeight={i === highlight ? 700 : 500}>{l}</text>
          ) : null,
        )}
      </svg>
      {hi != null && (
        <div className="tip" style={{ left: `${Math.min(88, Math.max(12, (x(hi) / W) * 100))}%`, top: y(Math.max(0, ...series.map((s) => s.values[hi] ?? 0))) }}>
          <small>{(tipLabels ?? labels)[hi]}</small>
          {series.map((s) =>
            s.values[hi] != null ? (
              <div key={s.name} className="num">
                {series.length > 1 && <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: s.color, marginRight: 6 }} />}
                {series.length > 1 ? `${s.name}: ` : ""}{brl(s.values[hi]!)}
              </div>
            ) : null,
          )}
        </div>
      )}
    </div>
  );
}

/** 36% · 4,2% · <1% — uma casa decimal só abaixo de 10%. */
export function fmtPct(f: number) {
  const p = f * 100;
  if (p > 0 && p < 1) return "<1%";
  return p < 10 ? `${p.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : `${Math.round(p)}%`;
}

function niceCeil(v: number) {
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / exp;
  const nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nf * exp;
}
