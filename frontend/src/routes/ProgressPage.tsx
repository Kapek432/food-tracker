import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Area, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Plus, Scale, Trash2, TrendingDown, TrendingUp } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/ui/empty-state";
import { getErrorMessage, measurementsApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { formatNumber, todayISO } from "@/lib/utils";

const FIELDS = [
  ["weightKg", "Waga (kg)"], ["waistCm", "Talia (cm)"], ["chestCm", "Klatka (cm)"],
  ["hipsCm", "Biodra (cm)"], ["thighCm", "Udo (cm)"], ["armCm", "Ramię (cm)"],
] as const;

export function ProgressPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [days, setDays] = useState(90);
  const [form, setForm] = useState<Record<string, string>>({ date: todayISO() });
  const trendQ = useQuery({ queryKey: ["measurements", "trend", days], queryFn: () => measurementsApi.trend(days) });
  const invalidate = () => { qc.invalidateQueries({queryKey:["stats"]}); qc.invalidateQueries({ queryKey: ["measurements"] }); qc.invalidateQueries({ queryKey: ["profile"] }); };
  const addM = useMutation({
    mutationFn: () => measurementsApi.create({
      date: form.date,
      ...Object.fromEntries(FIELDS.map(([key]) => [key, form[key] ? Number(form[key]) : null])),
    }),
    onSuccess: () => { invalidate(); setForm({ date: todayISO() }); toast({ title: "Zapisano pomiar" }); },
    onError: (error) => toast({ title: "Błąd", description: getErrorMessage(error), variant: "destructive" }),
  });
  const removeM = useMutation({ mutationFn: measurementsApi.remove, onSuccess: invalidate });
  const chartData = (trendQ.data?.items ?? []).map((item) => ({ ...item, date: item.date.slice(5, 10) }));
  const hasCircumference = chartData.some((item) => item.waistCm || item.chestCm || item.hipsCm || item.thighCm || item.armCm);

  return <>
    <PageHeader title="Postępy" description="Historia wagi i obwodów. Aplikacja nie udziela porad medycznych." actions={<div className="flex gap-2">{[30, 90, 365].map((value) => <Button key={value} size="sm" variant={days === value ? "default" : "outline"} onClick={() => setDays(value)}>{value} dni</Button>)}</div>} />
    <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Kpi label="Ostatnia waga" value={trendQ.data?.latestWeightKg != null ? `${formatNumber(trendQ.data.latestWeightKg, 1)} kg` : "—"} />
      <Kpi label="Zmiana w okresie" value={trendQ.data?.changeKg != null ? `${trendQ.data.changeKg > 0 ? "+" : ""}${formatNumber(trendQ.data.changeKg, 1)} kg` : "—"} icon={trendQ.data?.changeKg != null && trendQ.data.changeKg <= 0 ? <TrendingDown className="h-4 w-4" /> : <TrendingUp className="h-4 w-4" />} />
      <Kpi label="Średnia 7 / 30 dni" value={`${trendQ.data?.average7Kg != null ? formatNumber(trendQ.data.average7Kg, 1) : "—"} / ${trendQ.data?.average30Kg != null ? formatNumber(trendQ.data.average30Kg, 1) : "—"} kg`} />
    </div>
    <Card className="mb-5"><CardHeader><CardTitle className="text-base flex items-center gap-2"><Plus className="h-4 w-4 text-primary" /> Nowy pomiar</CardTitle></CardHeader><CardContent><form className="grid grid-cols-2 gap-3 sm:grid-cols-4" onSubmit={(event) => { event.preventDefault(); addM.mutate(); }}><div className="col-span-2 space-y-1.5 sm:col-span-1"><Label htmlFor="measurement-date">Data</Label><Input id="measurement-date" type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} /></div>{FIELDS.map(([key, label]) => <div key={key} className="space-y-1.5"><Label htmlFor={key}>{label}</Label><Input id={key} type="number" min="0" step="0.1" value={form[key] ?? ""} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></div>)}<div className="col-span-2 flex items-end justify-end sm:col-span-1"><Button type="submit" disabled={addM.isPending || !FIELDS.some(([key]) => form[key])}>Zapisz pomiar</Button></div></form></CardContent></Card>
    {trendQ.isLoading ? <div className="h-72 animate-pulse rounded-lg bg-muted" /> : trendQ.isError ? <EmptyState title="Nie udało się wczytać pomiarów" description={getErrorMessage(trendQ.error)} action={<Button onClick={() => trendQ.refetch()}>Spróbuj ponownie</Button>} /> : chartData.length === 0 ? <EmptyState icon={<Scale className="h-10 w-10" />} title="Brak pomiarów" description="Dodaj pierwszy pomiar, aby zobaczyć trend." /> : <div className="space-y-5"><ChartCard title="Waga" data={chartData} lines={[{ key: "weightKg", name: "Waga (kg)", color: "hsl(var(--primary))" }]} />{hasCircumference && <ChartCard title="Obwody" data={chartData} lines={[{ key: "waistCm", name: "Talia", color: "hsl(var(--macro-calories))" }, { key: "chestCm", name: "Klatka", color: "hsl(var(--macro-protein))" }, { key: "hipsCm", name: "Biodra", color: "hsl(var(--macro-carbs))" }, { key: "thighCm", name: "Udo", color: "hsl(var(--macro-fat))" }, { key: "armCm", name: "Ramię", color: "hsl(var(--primary))" }]} />}<Card><CardContent className="p-0"><ul className="divide-y divide-border">{[...(trendQ.data?.items ?? [])].reverse().map((item) => <li key={item.id} className="flex items-center gap-3 px-4 py-3"><div className="w-24 text-sm">{new Date(item.date).toLocaleDateString("pl-PL")}</div><div className="flex-1 text-xs text-muted-foreground">{FIELDS.map(([key, label]) => item[key] != null ? `${label}: ${formatNumber(item[key]!, 1)}` : null).filter(Boolean).join(" · ")}</div><Button variant="ghost" size="icon" className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive" aria-label="Usuń pomiar" onClick={() => { if (confirm("Usunąć pomiar?")) removeM.mutate(item.id); }}><Trash2 className="h-4 w-4" /></Button></li>)}</ul></CardContent></Card></div>}
  </>;
}

function Kpi({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) { return <Card className="p-4"><div className="flex items-center justify-between text-xs uppercase tracking-wide text-muted-foreground"><span>{label}</span>{icon}</div><div className="mt-1 text-xl font-bold tabular-nums">{value}</div></Card>; }

function ChartCard({ title, data, lines }: { title: string; data: Record<string, unknown>[]; lines: { key: string; name: string; color: string }[] }) {
  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardContent>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data}>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="date" fontSize={11} stroke="hsl(var(--muted-foreground))" />
              <YAxis fontSize={11} stroke="hsl(var(--muted-foreground))" domain={["auto", "auto"]} />
              <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 12 }} />
              <Legend />
              <defs>
                <linearGradient id="weightFill" x1="0" x2="0" y1="0" y2="1">
                  <stop stopColor="hsl(var(--primary))" stopOpacity=".35" />
                  <stop offset="1" stopColor="hsl(var(--primary))" stopOpacity="0" />
                </linearGradient>
              </defs>
              {lines.map(line => line.key === "weightKg" ? (
                <Area key={line.key} type="monotone" dataKey={line.key} name={line.name} connectNulls
                  fill="url(#weightFill)" stroke={line.color} strokeWidth={2.5} dot={{ r: 3 }} />
              ) : (
                <Line key={line.key} type="monotone" dataKey={line.key} name={line.name} connectNulls stroke={line.color} strokeWidth={2} />
              ))}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
