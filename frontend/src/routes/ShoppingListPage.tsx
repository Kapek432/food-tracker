import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ClipboardCopy, Printer, ShoppingCart } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { shoppingApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import {
  endOfWeekISO,
  formatDateHuman,
  formatNumber,
  formatPLN,
  shiftDay,
  startOfWeekISO,
  todayISO,
} from "@/lib/utils";

export function ShoppingListPage() {
  const [params, setParams] = useSearchParams();
  const { toast } = useToast();
  const today = todayISO();
  const [from, setFrom] = useState<string>(params.get("from") || startOfWeekISO(today));
  const [to, setTo] = useState<string>(params.get("to") || endOfWeekISO(today));

  const updateRange = (nf: string, nt: string) => {
    setFrom(nf);
    setTo(nt);
    setParams({ from: nf, to: nt });
  };

  const shiftWeek = (delta: number) => {
    const nf = shiftDay(from, delta * 7);
    const nt = shiftDay(to, delta * 7);
    updateRange(nf, nt);
  };

  const q = useQuery({
    queryKey: ["shopping", from, to],
    queryFn: () => shoppingApi.get(from, to),
  });

  const groups = useMemo(() => {
    if (!q.data) return [];
    return Object.entries(q.data.byStore).sort((a, b) => a[0].localeCompare(b[0]));
  }, [q.data]);

  const copyText = async () => {
    if (!q.data) return;
    const lines: string[] = [];
    lines.push(`Lista zakupów: ${from} – ${to}`);
    for (const [storeName, items] of groups) {
      lines.push("");
      lines.push(`## ${storeName}`);
      let groupCost = 0;
      let groupKnown = true;
      for (const it of items) {
        const cost = it.estCost !== null ? formatPLN(it.estCost) : "?";
        if (it.estCost === null) groupKnown = false;
        else groupCost += it.estCost;
        lines.push(`- ${it.product.name}: ${formatNumber(it.totalGrams, 0)} g (${cost})`);
      }
      lines.push(`Razem: ${groupKnown ? formatPLN(groupCost) : "?"}`);
    }
    if (q.data.totalCost !== null) {
      lines.push("");
      lines.push(`Suma: ${formatPLN(q.data.totalCost)}`);
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      toast({ title: "Skopiowano listę do schowka" });
    } catch {
      toast({ title: "Błąd", description: "Nie udało się skopiować", variant: "destructive" });
    }
  };

  const items = q.data?.items ?? [];

  return (
    <>
      <PageHeader
        title="Lista zakupów"
        description="Zagregowane produkty z planu, pogrupowane po sklepie"
        actions={
          <>
            <Button variant="outline" onClick={copyText} disabled={!items.length}>
              <ClipboardCopy className="h-4 w-4" /> Kopiuj
            </Button>
            <Button variant="outline" onClick={() => window.print()} disabled={!items.length}>
              <Printer className="h-4 w-4" /> Drukuj
            </Button>
          </>
        }
      />

      <Card className="p-4 mb-5 print:hidden">
        <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" onClick={() => shiftWeek(-1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="flex flex-col items-center min-w-[240px]">
              <div className="text-sm font-medium">
                {formatDateHuman(from)}
              </div>
              <div className="text-xs text-muted-foreground">→ {formatDateHuman(to)}</div>
            </div>
            <Button variant="outline" size="icon" onClick={() => shiftWeek(1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => updateRange(startOfWeekISO(today), endOfWeekISO(today))}
            >
              Ten tydzień
            </Button>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="text-muted-foreground">Pozycji:</span>
            <span className="font-semibold tabular-nums">{items.length}</span>
            <span className="mx-2 text-border">|</span>
            <span className="text-muted-foreground">Szac. koszt:</span>
            <span className="font-semibold tabular-nums">
              {q.data?.totalCost !== null && q.data?.totalCost !== undefined
                ? formatPLN(q.data.totalCost)
                : "—"}
            </span>
          </div>
        </div>
      </Card>

      {q.isLoading ? (
        <div className="text-sm text-muted-foreground">Ładowanie…</div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ShoppingCart className="h-10 w-10" />}
          title="Brak produktów w wybranym okresie"
          description="Dodaj posiłki do dziennika lub planera, by zobaczyć listę zakupów."
        />
      ) : (
        <div className="space-y-4">
          {groups.map(([storeName, storeItems]) => {
            let groupCost = 0;
            let groupKnown = true;
            for (const it of storeItems) {
              if (it.estCost === null) groupKnown = false;
              else groupCost += it.estCost;
            }
            return (
              <Card key={storeName}>
                <CardHeader className="pb-3 flex flex-row items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2">
                    {storeName}
                    <Badge variant="muted">
                      {storeItems.length} {storeItems.length === 1 ? "pozycja" : "pozycji"}
                    </Badge>
                  </CardTitle>
                  <div className="text-sm font-semibold tabular-nums">
                    {groupKnown ? formatPLN(groupCost) : "—"}
                  </div>
                </CardHeader>
                <CardContent className="pt-0">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs uppercase text-muted-foreground">
                        <th className="py-1 font-medium">Produkt</th>
                        <th className="py-1 font-medium text-right">Waga</th>
                        <th className="py-1 font-medium text-right">Cena</th>
                      </tr>
                    </thead>
                    <tbody>
                      {storeItems.map((it) => (
                        <tr key={it.product.id} className="border-t border-border">
                          <td className="py-2">{it.product.name}</td>
                          <td className="py-2 text-right tabular-nums">{formatNumber(it.totalGrams, 0)} g</td>
                          <td className="py-2 text-right tabular-nums">
                            {it.estCost !== null ? formatPLN(it.estCost) : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
