import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, FileText, Printer, ClipboardCopy, Wallet, DatabaseBackup, Upload } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { backupApi, exportApi, statsApi, budgetApi, profileApi, shoppingApi, getErrorMessage, type BackupPreview } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import {
  cn,
  formatDateHuman,
  formatNumber,
  formatPLN,
  shiftDay,
  shortDate,
  startOfWeekISO,
  todayISO,
} from "@/lib/utils";

function firstOfMonthISO(date: string): string {
  return `${date.slice(0, 7)}-01`;
}
export function ReportsPage() {
  const { toast } = useToast();
  const today = todayISO();
  const [from, setFrom] = useState<string>(firstOfMonthISO(today));
  const [to, setTo] = useState<string>(today);
  const reportTo = to > today ? today : to;
  const [backupFile, setBackupFile] = useState<unknown>(null);
  const [backupPreview, setBackupPreview] = useState<BackupPreview | null>(null);

  const previewBackup = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as unknown;
      const preview = await backupApi.preview(parsed);
      setBackupFile(parsed);
      setBackupPreview(preview);
    } catch (error) {
      setBackupFile(null); setBackupPreview(null);
      toast({ title: "Nieprawidłowy backup", description: getErrorMessage(error), variant: "destructive" });
    }
  };

  const importBackup = async () => {
    if (!backupFile || !backupPreview) return;
    if (!confirm("Import zastąpi wszystkie obecne dane aplikacji. Kontynuować?")) return;
    try {
      await backupApi.import(backupFile);
      toast({ title: "Zaimportowano backup", description: "Aplikacja zostanie odświeżona." });
      window.setTimeout(() => window.location.reload(), 700);
    } catch (error) {
      toast({ title: "Import nie powiódł się", description: getErrorMessage(error), variant: "destructive" });
    }
  };

  return (
    <>
      <PageHeader
        title="Raporty"
        description="Eksport CSV i raport wydatków do druku/PDF."
      />

      <div className="space-y-5">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" /> Zakres dat
            </CardTitle>
            <CardDescription>Wybierz przedział czasu dla eksportów i raportu.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_1fr_auto] gap-3 items-end">
              <div className="space-y-1.5">
                <Label htmlFor="from">Od</Label>
                <Input id="from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="to">Do</Label>
                <Input id="to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </div>
              <div className="flex flex-wrap gap-2">
                <Preset onClick={() => { setFrom(startOfWeekISO(today)); setTo(today); }}>Ten tydzień</Preset>
                <Preset onClick={() => { setFrom(firstOfMonthISO(today)); setTo(today); }}>Ten miesiąc</Preset>
                <Preset onClick={() => { setFrom(shiftDay(today, -29)); setTo(today); }}>Ostatnie 30 dni</Preset>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="print:hidden">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Download className="h-4 w-4 text-primary" /> Eksport CSV
            </CardTitle>
            <CardDescription>
              Pobierz dane jako plik CSV (Excel/Numbers/LibreOffice).
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button className="h-auto whitespace-normal" asChild>
              <a href={exportApi.diaryCsvUrl(from, to)} download>
                <Download className="h-4 w-4" /> Dziennik ({from} → {to})
              </a>
            </Button>
            <Button asChild variant="outline">
              <a href={exportApi.mealsCsvUrl()} download>
                <Download className="h-4 w-4" /> Posiłki (wszystkie)
              </a>
            </Button>
          </CardContent>
        </Card>

        <Card className="print:hidden">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2"><DatabaseBackup className="h-4 w-4 text-primary" /> Pełny backup danych</CardTitle>
            <CardDescription>Eksport JSON obejmuje profil, produkty, dziennik, zakupy, spiżarnię i pomiary.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-3">
              <Button asChild><a href={backupApi.exportUrl()} download><Download className="h-4 w-4" /> Pobierz backup JSON</a></Button>
              <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-4 py-2 text-sm font-medium hover:bg-accent"><Upload className="h-4 w-4" /> Wybierz backup<input type="file" accept="application/json,.json" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void previewBackup(file); event.target.value = ""; }} /></label>
            </div>
            {backupPreview && <div className="rounded-md border border-amber-500/40 bg-amber-500/5 p-3 text-sm"><div className="font-medium">Backup z {new Date(backupPreview.exportedAt).toLocaleString("pl-PL")}</div><div className="mt-1 text-xs text-muted-foreground">{Object.entries(backupPreview.counts).map(([key, value]) => `${key}: ${value}`).join(" · ")}</div><Button className="mt-3" variant="outline" onClick={importBackup}>Importuj i zastąp dane</Button></div>}
          </CardContent>
        </Card>

        {from && reportTo && from <= reportTo ? (
          <ExpenseReport from={from} to={reportTo} />
        ) : (
          <EmptyState title="Brak zakresu do raportu" description="Wybierz zakres obejmujący dzisiejszy dzień lub wcześniejsze daty." />
        )}
      </div>
    </>
  );
}

function Preset({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <Button variant="outline" size="sm" onClick={onClick}>
      {children}
    </Button>
  );
}

function ExpenseReport({ from, to }: { from: string; to: string }) {
  const { toast } = useToast();

  const summaryQ = useQuery({
    queryKey: ["report", "summary", from, to],
    queryFn: () => statsApi.summaryBetween(from, to),
  });
  const profileQ = useQuery({ queryKey: ["profile"], queryFn: profileApi.get });
  const budgetQ = useQuery({ queryKey: ["budget", from], queryFn: () => budgetApi.status(from) });
  const shoppingQ = useQuery({
    queryKey: ["shopping", from, to],
    queryFn: () => shoppingApi.get(from, to),
  });
  const nutrientsQ = useQuery({
    queryKey: ["report", "nutrients", from, to],
    queryFn: () => statsApi.nutrients(from, to),
  });

  const days = summaryQ.data?.days ?? [];
  const totals = summaryQ.data?.totals;
  const averages = summaryQ.data?.averages;
  const dailyLimit = profileQ.data?.budgetDaily ?? null;
  const monthLimit = profileQ.data?.budgetMonthly ?? null;

  const chartData = days.map((d) => ({
    date: shortDate(d.date),
    Koszt: d.cost ?? 0,
    Limit: dailyLimit ?? 0,
  }));

  const topProducts = useMemo(() => {
    if (!shoppingQ.data) return [];
    return shoppingQ.data.items
      .filter((it) => it.estCost !== null)
      .sort((a, b) => (b.estCost ?? 0) - (a.estCost ?? 0))
      .slice(0, 10);
  }, [shoppingQ.data]);

  const byStore = shoppingQ.data?.byStore ?? {};

  const copyText = async () => {
    const lines: string[] = [];
    lines.push(`Raport wydatków: ${from} → ${to}`);
    if (totals?.cost !== null && totals?.cost !== undefined) {
      lines.push(`Suma: ${formatPLN(totals.cost)}`);
    }
    if (averages?.cost !== null && averages?.cost !== undefined) {
      lines.push(`Średnia dzienna: ${formatPLN(averages.cost)}`);
    }
    lines.push("");
    lines.push("=== Dni ===");
    for (const d of days) {
      lines.push(`${d.date}: ${d.cost !== null ? formatPLN(d.cost) : "—"}`);
    }
    if (topProducts.length > 0) {
      lines.push("");
      lines.push("=== Top 10 najdroższych pozycji ===");
      for (const it of topProducts) {
        lines.push(`- ${it.product.name}: ${formatNumber(it.totalGrams, 0)} g, ${formatPLN(it.estCost ?? 0)}`);
      }
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      toast({ title: "Raport skopiowany do schowka" });
    } catch {
      toast({ title: "Błąd", description: "Nie udało się skopiować", variant: "destructive" });
    }
  };

  return (
    <Card id="expense-report">
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-3 pb-3">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <Wallet className="h-4 w-4 text-primary" /> Raport wydatków
          </CardTitle>
          <CardDescription>
            {formatDateHuman(from)} → {formatDateHuman(to)}
          </CardDescription>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Button variant="outline" size="sm" onClick={copyText}>
            <ClipboardCopy className="h-4 w-4" /> Kopiuj
          </Button>
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Drukuj / Zapisz PDF
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Kpi
            label="Suma wydatków"
            value={totals?.cost !== null && totals?.cost !== undefined ? formatPLN(totals.cost) : "—"}
            sub={averages?.cost !== null && averages?.cost !== undefined ? `śr. ${formatPLN(averages.cost)} / dzień` : ""}
          />
          <Kpi
            label="Limit dzienny"
            value={dailyLimit !== null ? formatPLN(dailyLimit) : "brak"}
            sub={
              totals?.cost !== null && totals?.cost !== undefined && dailyLimit !== null
                ? `${formatNumber((averages?.cost ?? 0) / dailyLimit * 100, 0)}% śr. limitu`
                : ""
            }
          />
          <Kpi
            label="Liczba dni"
            value={String(days.length)}
            sub={`${days.filter((d) => (d.cost ?? 0) > 0).length} z wpisami`}
          />
          <Kpi
            label="Status miesiąca"
            value={budgetQ.data?.month.over ? "przekroczony" : "w limicie"}
            sub={
              monthLimit !== null && budgetQ.data
                ? `${formatPLN(budgetQ.data.month.spent)} / ${formatPLN(monthLimit)}`
                : ""
            }
            tone={budgetQ.data?.month.over ? "danger" : "ok"}
          />
        </div>

        {nutrientsQ.data && (
          <div>
            <h3 className="mb-2 text-sm font-semibold">Jakość diety</h3>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {([
                ["Błonnik", nutrientsQ.data.totals.fiber],
                ["Cukry", nutrientsQ.data.totals.sugars],
                ["Tł. nasycone", nutrientsQ.data.totals.saturatedFat],
                ["Sól", nutrientsQ.data.totals.salt],
              ] as const).map(([label, item]) => (
                <Kpi key={label} label={label} value={`${item.complete ? "" : "≥ "}${formatNumber(item.value, 1)} g`} />
              ))}
            </div>
            {Object.values(nutrientsQ.data.totals).some((item) => !item.complete) && <p className="mt-2 text-xs text-muted-foreground">Część produktów nie ma uzupełnionych danych — wartości są sumą tylko znanych składników.</p>}
          </div>
        )}

        {days.length > 0 && (
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 5, right: 10, bottom: 0, left: -10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <Tooltip
                  formatter={(v: any) => `${formatNumber(v, 2)} zł`}
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: 8,
                    fontSize: 12,
                    color: "hsl(var(--card-foreground))",
                  }}
                  labelStyle={{ color: "hsl(var(--card-foreground))", fontWeight: 600 }}
                  itemStyle={{ color: "hsl(var(--card-foreground))" }}
                  cursor={{ fill: "hsl(var(--muted) / 0.4)" }}
                />
                <Bar dataKey="Koszt" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        <div>
          <h3 className="text-sm font-semibold mb-2">Wydatki dzienne</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-muted-foreground border-b border-border">
                  <th className="py-2">Data</th>
                  <th className="py-2 text-right">Kalorie</th>
                  <th className="py-2 text-right">Koszt</th>
                  <th className="py-2 text-right">Limit</th>
                  <th className="py-2 text-right">Δ</th>
                </tr>
              </thead>
              <tbody>
                {days.map((d) => {
                  const cost = d.cost ?? 0;
                  const delta = dailyLimit !== null ? cost - dailyLimit : null;
                  const over = delta !== null && delta > 0;
                  return (
                    <tr key={d.date} className="border-b border-border last:border-b-0">
                      <td className="py-1.5">{d.date}</td>
                      <td className="py-1.5 text-right tabular-nums">{formatNumber(d.calories, 0)}</td>
                      <td className="py-1.5 text-right tabular-nums">
                        {d.cost !== null ? formatPLN(d.cost) : "—"}
                      </td>
                      <td className="py-1.5 text-right tabular-nums text-muted-foreground">
                        {dailyLimit !== null ? formatPLN(dailyLimit) : "—"}
                      </td>
                      <td
                        className={cn(
                          "py-1.5 text-right tabular-nums",
                          over && "text-destructive font-medium",
                        )}
                      >
                        {delta !== null
                          ? delta >= 0
                            ? `+${formatPLN(delta)}`
                            : `−${formatPLN(Math.abs(delta))}`
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {topProducts.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold mb-2">Top 10 najdroższych pozycji</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase text-muted-foreground border-b border-border">
                    <th className="py-2">#</th>
                    <th className="py-2">Produkt</th>
                    <th className="py-2 text-right">Waga</th>
                    <th className="py-2">Sklep</th>
                    <th className="py-2 text-right">Koszt</th>
                  </tr>
                </thead>
                <tbody>
                  {topProducts.map((it, i) => (
                    <tr key={it.product.id} className="border-b border-border last:border-b-0">
                      <td className="py-1.5 text-muted-foreground tabular-nums">{i + 1}</td>
                      <td className="py-1.5">{it.product.name}</td>
                      <td className="py-1.5 text-right tabular-nums">{formatNumber(it.totalGrams, 0)} g</td>
                      <td className="py-1.5 text-xs text-muted-foreground">
                        {it.bestStore?.name ?? "—"}
                      </td>
                      <td className="py-1.5 text-right tabular-nums font-medium">
                        {it.estCost !== null ? formatPLN(it.estCost) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {Object.keys(byStore).length > 0 && (
          <div>
            <h3 className="text-sm font-semibold mb-2">Suma per sklep</h3>
            <div className="flex flex-wrap gap-2">
              {Object.entries(byStore).map(([store, items]) => {
                const total = items.reduce((sum, it) => sum + (it.estCost ?? 0), 0);
                return (
                  <Badge key={store} variant="muted" className="px-3 py-1.5 text-sm">
                    {store}: <span className="ml-1 font-semibold tabular-nums">{formatPLN(total)}</span>
                  </Badge>
                );
              })}
            </div>
          </div>
        )}

        {days.length === 0 && !summaryQ.isLoading && (
          <EmptyState
            title="Brak danych w wybranym zakresie"
            description="Wybierz inny zakres dat lub dodaj wpisy do dziennika."
          />
        )}
      </CardContent>
    </Card>
  );
}

function Kpi({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "ok" | "danger";
}) {
  return (
    <Card className="p-4">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div
        className={cn(
          "text-lg font-bold tabular-nums mt-0.5",
          tone === "danger" && "text-destructive",
        )}
      >
        {value}
      </div>
      {sub && <div className="text-[10px] text-muted-foreground tabular-nums mt-0.5">{sub}</div>}
    </Card>
  );
}
