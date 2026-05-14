import { useQuery } from "@tanstack/react-query";
import { Wallet, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { budgetApi, type BudgetBucket } from "@/lib/api";
import { formatPLN, formatNumber, cn } from "@/lib/utils";

interface BudgetCardProps {
  date?: string;
  title?: string;
  description?: string;
  compact?: boolean;
}

export function BudgetCard({ date, title = "Budżet", description = "Wydatki vs limity", compact }: BudgetCardProps) {
  const q = useQuery({
    queryKey: ["budget", date ?? "today"],
    queryFn: () => budgetApi.status(date),
  });

  return (
    <Card>
      <CardHeader className="pb-2 flex flex-row items-start justify-between">
        <div>
          <CardTitle className="text-base">{title}</CardTitle>
          {!compact && <CardDescription>{description}</CardDescription>}
        </div>
        <Wallet className="h-5 w-5 text-primary" />
      </CardHeader>
      <CardContent className="space-y-3">
        {!q.data ? (
          <div className="text-xs text-muted-foreground">Ładowanie…</div>
        ) : (
          <>
            <BudgetRow label="Dzień" bucket={q.data.day} />
            <BudgetRow label="Tydzień" bucket={q.data.week} />
            <BudgetRow label="Miesiąc" bucket={q.data.month} />
          </>
        )}
      </CardContent>
    </Card>
  );
}

function BudgetRow({ label, bucket }: { label: string; bucket: BudgetBucket }) {
  const noLimit = bucket.limit === null;
  const pct = bucket.limit && bucket.limit > 0 ? Math.min((bucket.spent / bucket.limit) * 100, 100) : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium flex items-center gap-1.5">
          {label}
          {bucket.over && <AlertTriangle className="h-3 w-3 text-destructive" />}
        </span>
        <span className={cn("tabular-nums", bucket.over && "text-destructive font-medium")}>
          {formatPLN(bucket.spent)}
          {!noLimit && <span className="text-muted-foreground"> / {formatPLN(bucket.limit)}</span>}
          {!bucket.known && <span className="text-muted-foreground"> (~)</span>}
        </span>
      </div>
      <div className="h-2 rounded-full bg-muted overflow-hidden">
        <div
          className={cn(
            "h-full rounded-full transition-all",
            bucket.over ? "bg-destructive" : "bg-primary",
          )}
          style={{ width: noLimit ? "0%" : `${pct}%` }}
        />
      </div>
      {!noLimit && (
        <div className="text-[10px] text-muted-foreground flex justify-between">
          <span>{formatNumber(bucket.pct ?? 0, 0)}% limitu</span>
          {bucket.remaining !== null && (
            <span>
              {bucket.remaining < 0
                ? `+${formatPLN(Math.abs(bucket.remaining))} ponad limit`
                : `pozostaje ${formatPLN(bucket.remaining)}`}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
