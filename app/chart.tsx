import { short, money } from "../lib/domain";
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
  const high = Math.max(0, ...values),
    low = Math.min(0, ...values);
  const scale = Math.max(1, high - low);
  const x = (i: number) => 40 + (920 * i) / (values.length - 1);
  const y = (v: number) => 24 + (180 * (high - v)) / scale;
  const line = points.map((p, i) => x(i) + "," + y(p.value)).join(" ");
  return (
    <svg
      viewBox="0 0 1000 258"
      role="img"
      aria-label="Saldo projetado em 30 dias"
      className="chart"
    >
      <defs>
        <clipPath id="above">
          <rect width="1000" height={y(0)} />
        </clipPath>
        <clipPath id="below">
          <rect y={y(0)} width="1000" height="258" />
        </clipPath>
      </defs>
      {[24, 84, 144, 204].map((h) => (
        <path key={h} d={"M40 " + h + " H960"} stroke="#edf1ee" />
      ))}
      <path d={"M40 " + y(0) + " H960"} stroke="#91a39b" />
      {["above", "below"].map((id, i) => (
        <g
          key={id}
          clipPath={"url(#" + id + ")"}
          color={i ? "#c4383f" : "#006b54"}
        >
          <polygon
            points={"40," + y(0) + " " + line + " 960," + y(0)}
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
            r={i === 0 || i === 30 || values[i - 1] !== p.value ? 4 : 0}
            fill={p.value < 0 ? "#c4383f" : "#006b54"}
          />
          <rect x={x(i) - 14} width="28" height="220" fill="transparent">
            <title>
              {short(p.date)} • {hide ? "••••" : money(p.value, currency)}
            </title>
          </rect>
          {i % 6 === 0 && (
            <text
              x={x(i)}
              y="242"
              fontSize="16"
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
