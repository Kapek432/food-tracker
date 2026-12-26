import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Wallet } from "lucide-react";
import { budgetApi } from "@/lib/api";
import { formatPLN, formatNumber, cn } from "@/lib/utils";

const periods = { day: "Dzień", week: "Tydzień", month: "Miesiąc" };

export function BudgetCard({ date }: { date: string }) {
  const [period, setPeriod] = useState<keyof typeof periods>("day");
  const q = useQuery({ queryKey: ["budget", date], queryFn: () => budgetApi.status(date) });
  const bucket = q.data?.[period];

  return (
    <section className="food-card daily-widget">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h2><Wallet className="text-primary" />Budżet</h2>
        <select className="rounded-lg bg-muted p-1 text-[11px] font-bold sm:px-2 sm:text-xs"
          aria-label="Okres budżetu" value={period} onChange={e => setPeriod(e.target.value as keyof typeof periods)}>
          {Object.entries(periods).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </div>
      {!bucket ? <p className="text-xs">{q.isError ? "Błąd odczytu budżetu" : "Ładowanie…"}</p> : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-1">
            <div className="daily-value">
              {!bucket.known && "≈ "}{formatPLN(bucket.spent)}
              {bucket.limit !== null && <small> / {formatNumber(bucket.limit, 2)} zł</small>}
            </div>
            {bucket.pct !== null && <b className={cn("hidden text-xs sm:block", bucket.over ? "text-destructive" : "text-primary")}>{formatNumber(bucket.pct, 0)}%</b>}
          </div>
          <div className="text-[11px] text-muted-foreground sm:text-xs">
            {bucket.remaining === null ? "Bez limitu" : (
              <>
                <div className="mb-1.5 h-1.5 overflow-hidden rounded-full bg-muted sm:h-2">
                  <div className={cn("h-full rounded-full transition-all", bucket.over ? "bg-destructive" : "bg-primary")}
                    style={{ width: Math.min(100, bucket.pct ?? 0) + "%" }} />
                </div>
                {bucket.over ? "Ponad limit " : "Pozostało "}
                <b className={bucket.over ? "text-destructive" : "text-foreground"}>{formatPLN(Math.abs(bucket.remaining))}</b>
              </>
            )}
            {!bucket.known && <p>Niepełna wycena</p>}
          </div>
        </>
      )}
    </section>
  );
}
