import { useRef, useState, useEffect } from "react";
import { short, money } from "../lib/domain";
// Amounts and intervals are integer cents, including sub-real ranges.
export function axisTicks(values: number[]) {
  const top = Math.max(0, ...values);
  const bottom = Math.min(0, ...values);
  if (top === bottom) return [0, 100, 200, 300, 400];
  const raw = (top - bottom) / 5;
  const unit = 10 ** Math.max(0, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10]
    .map((n) => n * unit)
    .find((n) => Number.isInteger(n) && n >= raw)!;
  const start = Math.floor(bottom / step);
  return Array.from(
    { length: Math.ceil(top / step) - start + 1 },
    (_, i) => (start + i) * step,
  );
}

export default function Chart({
  points,
  currency,
  hide,
}: {
  points: { date: string; value: number }[];
  currency: string;
  hide: boolean;
}) {
  const values = points.map((p) => p.value);
  const ref = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(900);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width)
        setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  const ticks = axisTicks(values);
  const low = ticks[0],
    high = ticks[ticks.length - 1];
  const formatter = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency,
    notation: high - low >= 1000000 ? "compact" : "standard",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  const labels = ticks.map((t) =>
    hide && t !== 0 ? "••••" : formatter.format(t / 100),
  );
  const left = Math.max(...labels.map((l) => l.length)) * 7 + 16;
  const right = width - 21;
  const dx = (right - left) / Math.max(1, values.length - 1);
  const x = (i: number) => left + dx * i;
  const y = (v: number) => 16 + (182 * (high - v)) / (high - low);
  const interval = dx * 6 >= 50 ? 6 : dx * 10 >= 50 ? 10 : 15;
  const line = points.map((p, i) => x(i) + "," + y(p.value)).join(" ");
  return (
    <svg
      ref={ref}
      height="238"
      role="img"
      aria-label="Saldo projetado em 30 dias"
      className="chart"
    >
      <defs>
        <clipPath id="above">
          <rect width="100%" height={y(0)} />
        </clipPath>
        <clipPath id="below">
          <rect y={y(0)} width="100%" height="238" />
        </clipPath>
      </defs>
      <path d={`M${left} 16 V198`} stroke="#91a39b" />
      {ticks.map((v, i) => (
        <g key={v} transform={`translate(0 ${y(v)})`}>
          <path
            d={`M${left - 4} 0 H${right}`}
            stroke={v === 0 ? "#91a39b" : "#e4ebe7"}
          />
          <text
            x={left - 10}
            y="4"
            fontSize="12"
            textAnchor="end"
            fill={v < 0 ? "#ba3037" : "#536764"}
          >
            {labels[i]}
          </text>
        </g>
      ))}
      {["above", "below"].map((id, i) => (
        <g
          key={id}
          clipPath={"url(#" + id + ")"}
          color={i ? "#c4383f" : "#006b54"}
        >
          <polygon
            points={left + "," + y(0) + " " + line + " " + right + "," + y(0)}
            fill="currentColor"
            opacity=".08"
          />
          <polyline
            points={line}
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinejoin="round"
          />
        </g>
      ))}
      {points.map((p, i) => (
        <g key={p.date}>
          <circle
            cx={x(i)}
            cy={y(p.value)}
            r={
              i === 0 || i === 30 || values[i - 1] !== p.value
                ? width < 480
                  ? 2.5
                  : 4
                : 0
            }
            fill={p.value < 0 ? "#c4383f" : "#006b54"}
          />
          <rect x={x(i) - dx / 2} width={dx} height="210" fill="transparent">
            <title>
              {short(p.date)} • {hide ? "••••" : money(p.value, currency)}
            </title>
          </rect>
          {i % interval === 0 && (
            <text
              x={x(i)}
              y="226"
              fontSize="12"
              fill="#536764"
              textAnchor="middle"
            >
              {i === 0 ? "Hoje" : short(p.date)}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
