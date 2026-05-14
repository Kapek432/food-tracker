import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Droplet, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { waterApi, profileApi, getErrorMessage } from "@/lib/api";
import { formatNumber, cn } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";

interface WaterTrackerProps {
  date: string;
  compact?: boolean;
}

export function WaterTracker({ date, compact }: WaterTrackerProps) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const waterQ = useQuery({
    queryKey: ["water", date],
    queryFn: () => waterApi.get(date),
  });
  const profileQ = useQuery({ queryKey: ["profile"], queryFn: profileApi.get });

  const addM = useMutation({
    mutationFn: (delta: number) => waterApi.add({ date, amountMl: delta }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["water", date] });
      qc.invalidateQueries({ queryKey: ["stats"] });
    },
    onError: (err) => toast({ title: "Błąd", description: getErrorMessage(err), variant: "destructive" }),
  });

  const total = waterQ.data?.totalMl ?? 0;
  const goal = profileQ.data?.waterGoalMl ?? null;
  const pct = goal && goal > 0 ? Math.min((total / goal) * 100, 100) : 0;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Droplet className="h-4 w-4 text-sky-500" />
          Nawodnienie
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div>
          <div className="flex items-baseline justify-between mb-1">
            <span className={cn("text-2xl font-bold tabular-nums", !compact && "text-3xl")}>
              {formatNumber(total / 1000, 2)} <span className="text-sm font-normal text-muted-foreground">L</span>
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {goal ? `cel ${formatNumber(goal / 1000, 1)} L` : "bez celu"}
            </span>
          </div>
          <div className="h-2 rounded-full bg-muted overflow-hidden">
            <div className="h-full rounded-full bg-sky-500 transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => addM.mutate(250)} disabled={addM.isPending}>
            <Plus className="h-3.5 w-3.5" /> 250 ml
          </Button>
          <Button size="sm" variant="outline" onClick={() => addM.mutate(500)} disabled={addM.isPending}>
            <Plus className="h-3.5 w-3.5" /> 500 ml
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => addM.mutate(-250)}
            disabled={addM.isPending || total <= 0}
          >
            <Minus className="h-3.5 w-3.5" /> 250 ml
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
