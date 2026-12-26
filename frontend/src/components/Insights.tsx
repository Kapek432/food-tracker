import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { profileApi, statsApi, type InsightDay } from "@/lib/api";
import { formatNumber, formatPLN, shortDate, shortWeekday, todayISO } from "@/lib/utils";

const measures = {
  calories: "Kalorie",
  protein: "Białko",
  waterMl: "Woda",
  cost: "Koszt",
  minutes: "Trening",
  entries: "Posiłki",
};
const units = { calories: "kcal", protein: "g", waterMl: "ml", cost: "zł", minutes: "min", entries: "posiłków" };
const sum = (days: InsightDay[], key: "calories" | "protein" | "cost" | "minutes") =>
  days.reduce((a, d) => a + (d[key] ?? 0), 0);
const average = (days: InsightDay[]) =>
  days.length ? formatNumber(sum(days, "calories") / days.length, 0) + " kcal" : "Brak wpisów";
export function Insights() {
  const today = todayISO();
  const [period, setPeriod] = useState(7);
  const [metric, setMetric] = useState<keyof typeof measures>("calories");
  const q = useQuery({ queryKey: ["stats", "insights", today], queryFn: statsApi.insights });
  const profile = useQuery({ queryKey: ["profile"], queryFn: profileApi.get });
  if (!q.data) return <p>{q.isError ? "Nie udało się odczytać danych." : "Ładowanie…"}</p>;
  const all = q.data.days;
  const lastDay = all.at(-1)?.date ?? today;
  const span = period === 0 ? all.filter((d) => d.date.startsWith(lastDay.slice(0, 7))) : all.slice(-period);
  const logged = span.filter((d) => Object.keys(d.slots).length);
  const costKnown = logged.filter((d) => d.cost !== null);
  const protein = sum(costKnown, "protein");
  const names = new Map<string, number>();
  const slots = new Map<string, number>();
  for (const d of logged) {
    for (const name of d.meals) names.set(name, (names.get(name) ?? 0) + 1);
    for (const [slot, n] of Object.entries(d.slots)) slots.set(slot, (slots.get(slot) ?? 0) + n);
  }
  const top = [...names].sort((a, b) => b[1] - a[1])[0];
  const training = logged.filter((d) => d.minutes > 0),
    rest = logged.filter((d) => !d.minutes);
  const p = profile.data;
  const goals = {
    calories: p?.calorieGoal,
    protein: p?.proteinGoal,
    waterMl: p?.waterGoalMl,
    cost: p?.budgetDaily,
    entries: p?.mealsPerDay,
    minutes: null,
  };
  const value = (d: InsightDay) => (metric === "entries" ? Object.keys(d.slots).length : d[metric]);
  const max = goals[metric] || Math.max(1, ...all.map((d) => value(d) ?? 0));
  const counts = [
    [
      "Kalorie (±5%)",
      p?.calorieGoal,
      logged.filter((d) => Math.abs(d.calories - (p?.calorieGoal ?? 0)) <= (p?.calorieGoal ?? 0) * 0.05).length,
    ],
    ["Białko", p?.proteinGoal, logged.filter((d) => d.protein >= (p?.proteinGoal ?? 0)).length],
    ["Woda", p?.waterGoalMl, span.filter((d) => d.waterMl >= (p?.waterGoalMl ?? 0)).length],
    ["W budżecie", p?.budgetDaily, costKnown.filter((d) => d.cost! <= (p?.budgetDaily ?? 0)).length],
  ] as const;
  const graph = span.map((d, i) => ({
    ...d,
    date: shortDate(d.date),
    mean: (() => {
      const days = span.slice(Math.max(0, i - 6), i + 1).filter((x) => Object.keys(x.slots).length);
      return days.length ? Math.round(sum(days, "calories") / days.length) : null;
    })(),
  }));
  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">Kalendarz aktywności</h2>
          <select
            aria-label="Miara kalendarza"
            className="h-10 rounded-xl border bg-card px-3 text-sm"
            value={metric}
            onChange={(e) => setMetric(e.target.value as keyof typeof measures)}
          >
            {Object.entries(measures).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="overflow-auto">
          <div
            data-testid="activity-grid"
            className="grid min-w-[510px] grid-flow-col gap-1"
            style={{ gridTemplateRows: "repeat(7, minmax(0, 1fr))", gridAutoColumns: "1fr" }}
          >
            {all.map((d) => {
              const v = value(d),
                label =
                  shortDate(d.date) + " · " + (v === null ? "Brak ceny" : formatNumber(v, 2) + " " + units[metric]);
              return (
                <Link
                  key={d.date}
                  to={"/diary?date=" + d.date}
                  title={label}
                  aria-label={label}
                  className="grid min-h-8 place-items-center rounded-lg bg-muted text-xs font-semibold hover:ring-2 hover:ring-primary"
                  style={
                    v
                      ? {
                          backgroundColor: "hsl(var(--primary) / " + (0.12 + 0.88 * Math.min(1, v / max)) + ")",
                          color: v / max > 0.6 ? "hsl(var(--primary-foreground))" : undefined,
                        }
                      : undefined
                  }
                >
                  {v === null ? "?" : d.date.slice(-2)}
                </Link>
              );
            })}
          </div>
        </div>
        <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {shortDate(all[0].date)} - {shortDate(today)}
          </span>
          <span>
            Kolumny od poniedziałku · pełny kolor od {formatNumber(max)} {units[metric]}
          </span>
        </div>
      </Card>
      <div className="flex flex-wrap gap-2">
        {[
          [7, "7 dni"],
          [30, "30 dni"],
          [0, "Ten miesiąc"],
        ].map(([n, label]) => (
          <Button key={n} variant={period === n ? "default" : "outline"} onClick={() => setPeriod(Number(n))}>
            {label}
          </Button>
        ))}
      </div>
      <Card className="space-y-4 p-5 text-sm">
        <h2 className="text-lg font-bold">
          {period ? "Podsumowanie okresu" : "Twój miesiąc"} · {shortDate(span[0].date)} - {shortDate(today)}
        </h2>
        <p>
          Wpisy z {logged.length} z {span.length} dni. Średnio w dni z wpisami: <b>{average(logged)}</b>.{" "}
          {top && (
            <>
              Najczęściej wybierane danie: <b>{top[0]}</b> ({top[1]} razy).{" "}
            </>
          )}
          Różne produkty: <b>{new Set(logged.flatMap((d) => d.products)).size}</b>. Treningi:{" "}
          <b>{formatNumber(sum(span, "minutes"), 0)} min</b>.
        </p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {counts.map(([label, goal, n]) => (
            <div key={label} className="rounded-xl bg-muted p-3">
              {label}
              <b className="block text-lg">{goal ? n + " / " + span.length + " dni" : "Bez celu"}</b>
            </div>
          ))}
        </div>
        <p>
          Koszt z {costKnown.length} w pełni wycenionych dni:{" "}
          <b>{costKnown.length ? formatPLN(sum(costKnown, "cost")) : "Brak danych"}</b>. Koszt diety na 100 g białka:{" "}
          <b>{protein ? formatPLN((sum(costKnown, "cost") * 100) / protein) : "Brak danych"}</b>.
        </p>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: Math.ceil(span.length / 7) }, (_, i) => {
            const part = span.slice(i * 7, i * 7 + 7),
              priced = part.filter((d) => d.cost !== null && d.products.length);
            const grams = sum(priced, "protein");
            return (
              <div key={i} className="flex-1 rounded-xl bg-muted p-3 text-xs">
                <b className="whitespace-nowrap">
                  {shortDate(part[0].date)} - {shortDate(part.at(-1)!.date)}
                </b>
                <div>{grams ? formatPLN((sum(priced, "cost") * 100) / grams) + " / 100 g białka" : "Brak danych"}</div>
              </div>
            );
          })}
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <h3 className="mb-2 font-bold">Średnie kalorie</h3>
            {[
              ["Z treningiem", training],
              ["Bez treningu", rest],
              ...Array.from({ length: 7 }, (_, i) => [
                shortWeekday(all[i].date),
                logged.filter((d) => shortWeekday(d.date) === shortWeekday(all[i].date)),
              ]),
            ].map(([label, days]) => {
              const group = days as InsightDay[];
              return (
                <div key={String(label)} className="flex flex-wrap justify-between gap-1 border-b py-1 text-xs">
                  <span>{String(label)}</span>
                  <b>
                    {average(group)}
                    {group.length
                      ? " · " +
                        (group.every((d) => d.cost !== null)
                          ? formatPLN(sum(group, "cost") / group.length)
                          : "Brak cen")
                      : ""}
                  </b>
                </div>
              );
            })}
          </div>
          <div>
            <h3 className="mb-2 font-bold">Udział w kaloriach</h3>
            {[...slots].map(([name, value]) => {
              const pct = (value * 100) / Math.max(1, sum(logged, "calories"));
              return (
                <div className="mb-3" key={name}>
                  {name} · {formatNumber(pct)}%
                  <div className="mt-1 h-2 rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary" style={{ width: Math.min(100, pct) + "%" }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Card>
      <Card className="p-4">
        <h2 className="font-bold">Kalorie i masa ciała</h2>
        <p className="mb-3 text-xs text-muted-foreground">
          Słupki pokazują średnią z dni z wpisami z ostatnich 7 dni w wybranym okresie. Niebieskie punkty to pomiary
          masy ciała.
        </p>
        <div className="h-64">
          <ResponsiveContainer>
            <ComposedChart data={graph}>
              <XAxis dataKey="date" fontSize={11} />
              <YAxis width={42} fontSize={11} />
              <YAxis yAxisId="weight" domain={["auto", "auto"]} orientation="right" width={36} fontSize={11} />
              <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", borderColor: "hsl(var(--border))" }} />
              <Bar name="Średnia kcal" dataKey="mean" fill="hsl(var(--primary))" isAnimationActive={false} />
              <Line
                yAxisId="weight"
                name="Masa (kg)"
                dataKey="weight"
                stroke="hsl(var(--macro-protein))"
                connectNulls
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
