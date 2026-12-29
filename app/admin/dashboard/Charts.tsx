"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { DayNumbers } from "@/lib/admin-stats";
import { costLabel } from "@/lib/pricing";
import { numberLabel } from "@/lib/rate-limit";

type Series = { key: "users" | "conversations" | "input" | "output" | "cost"; name: string; color: string };
type Chart = { title: string; series: Series[]; format: (value: number | null) => string };

const count = (value: number | null) => numberLabel(value ?? 0);
const FIRST = "var(--series-1)";

const CHARTS: Chart[] = [
  { title: "Użytkownicy dziennie", series: [{ key: "users", name: "Użytkownicy", color: FIRST }], format: count },
  { title: "Nowe rozmowy dziennie", series: [{ key: "conversations", name: "Rozmowy", color: FIRST }], format: count },
  {
    title: "Tokeny dziennie",
    series: [
      { key: "input", name: "Wejściowe", color: FIRST },
      { key: "output", name: "Wyjściowe", color: "var(--series-2)" },
    ],
    format: count,
  },
  { title: "Koszt dziennie w USD (szacunek)", series: [{ key: "cost", name: "Koszt", color: FIRST }], format: costLabel },
];

// „2026-12-29” → „29.12”
const shortDay = (day: string) => `${day.slice(8)}.${day.slice(5, 7)}`;
const axisNumber = new Intl.NumberFormat("pl-PL", { notation: "compact", maximumFractionDigits: 4 });

function Tip({ day, chart }: { day: DayNumbers; chart: Chart }) {
  return (
    <div className="chart-tip">
      <b>{shortDay(day.day)}</b>
      {chart.series.map(({ key, name, color }) => (
        <div key={key}>
          <span className="chart-key" style={{ background: color }} />
          {name}: <b>{chart.format(day[key])}</b>
        </div>
      ))}
      {chart.series[0].key === "cost" && day.unknownCost > 0 && (
        <div>
          Bez znanego kosztu: {day.unknownCost} z {day.calls} wywołań
        </div>
      )}
    </div>
  );
}

// Wykresy dzień po dniu (lekcja 11). Dostają gotowe liczby z serwera i niczego nie pobierają.
export default function Charts({ days }: { days: DayNumbers[] }) {
  return (
    <div className="charts">
      {CHARTS.map((chart) => (
        <section className="chart" key={chart.title}>
          <h2>{chart.title}</h2>
          {chart.series.length > 1 && (
            <div className="chart-legend">
              {chart.series.map(({ key, name, color }) => (
                <span key={key}>
                  <span className="chart-key" style={{ background: color }} />
                  {name}
                </span>
              ))}
            </div>
          )}
          <div className="chart-area">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={days} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} title={chart.title}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="day"
                  tickFormatter={shortDay}
                  tick={{ fill: "var(--muted)" }}
                  tickLine={false}
                  axisLine={{ stroke: "var(--border)" }}
                  minTickGap={14}
                />
                <YAxis
                  width={52}
                  allowDecimals={chart.series[0].key === "cost"}
                  tickFormatter={(value: number) => axisNumber.format(value)}
                  tick={{ fill: "var(--muted)" }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  cursor={{ fill: "var(--accent-soft)", stroke: "none" }}
                  content={({ active, payload }) => {
                    const day = payload?.[0]?.payload as DayNumbers | undefined;
                    return active && day ? <Tip day={day} chart={chart} /> : null;
                  }}
                />
                {chart.series.map(({ key, name, color }, index) => (
                  <Bar
                    key={key}
                    dataKey={key}
                    name={name}
                    stackId="dzien"
                    fill={color}
                    stroke="var(--surface)"
                    strokeWidth={chart.series.length > 1 ? 1 : 0}
                    maxBarSize={24}
                    radius={index === chart.series.length - 1 ? [4, 4, 0, 0] : 0}
                    isAnimationActive={false}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      ))}
    </div>
  );
}
