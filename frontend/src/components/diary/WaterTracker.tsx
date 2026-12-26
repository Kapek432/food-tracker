import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAchievement } from "./useAchievement";
import { Counter } from "@/components/ui/Counter";
import { useId } from "react";
import { Droplets, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { waterApi, profileApi, getErrorMessage } from "@/lib/api";
import { formatNumber } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";

interface WaterTrackerProps {
  date: string;
}

export function WaterTracker({ date }: WaterTrackerProps) {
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

  useAchievement(date, waterQ.data?.totalMl, goal, "Cel nawodnienia osiągnięty!");
  const id = useId();
  return (
    <section className="food-card daily-widget water-widget">
      <h2><Droplets className="text-macro-protein" />Nawodnienie</h2>
      <div className="daily-value pr-[24%]" aria-live="polite">
        {waterQ.isError ? "Brak danych" : <><Counter value={total / 1000} digits={2} /> l</>}
        <small>{goal ? " / " + formatNumber(goal / 1000, 2) + " l" : " bez celu"}</small>
      </div>
      <div className="flex flex-wrap gap-1 sm:gap-2">
        {[250, 500, -250].map(delta => (
          <Button key={delta} size="sm" variant="secondary" aria-label={(delta > 0 ? "Dodaj " : "Odejmij ") + Math.abs(delta) + " ml wody"}
            onClick={() => addM.mutate(delta)} disabled={addM.isPending || waterQ.isLoading || (delta < 0 && total <= 0)}
            className="gap-1 bg-muted px-2 first:bg-macro-protein/10 first:text-macro-protein">
            {delta < 0 ? <Minus size={14} /> : <><Plus size={14} />{delta} ml</>}
          </Button>
        ))}
      </div>
      <svg className="water-glass" viewBox="0 0 90 116" aria-hidden>
        <defs>
          <clipPath id={id + "cup"}><path d="M10 10H80L71 98Q70 106 63 106H27Q20 106 19 98Z" /></clipPath>
          <linearGradient id={id + "blue"} x1="0" x2=".6" y1="0" y2="1">
            <stop stopColor="#98eaff" /><stop offset="1" stopColor="#3f86e9" />
          </linearGradient>
        </defs>
        <path d="M6 6H84L74 100Q73 110 64 110H26Q17 110 16 100Z" stroke="#90cfff" strokeOpacity=".6" strokeWidth="2.5" fill="#6ba6e9" fillOpacity=".09" strokeLinejoin="round" />
        <g clipPath={"url(#" + id + "cup)"}>
          <g style={{ transform: "translateY(" + (114 - 104 * pct / 100) + "px)", transition: "transform .55s ease" }}>
            <g key={total} className="water-motion">
            <path d="M3 0 Q20 -12 45 0 T88 0V120H3Z" fill="#70c8ff" opacity=".58" />
            <path d="M3 2 Q24 14 45 2 T88 2V120H3Z" fill={"url(#" + id + "blue)"} />
            <g className="bubbles" fill="#eaffff99"><circle cx="33" cy="29" r="2" /><circle cx="55" cy="14" r="3" /><circle cx="44" cy="41" r="1.8" /></g>
            </g>
          </g>
          <path d="M19 20l5 53" stroke="#fff6" strokeWidth="3" strokeLinecap="round" />
        </g>
      </svg>
    </section>
  );
}
