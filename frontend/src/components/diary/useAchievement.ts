import { usePreferences } from "@/lib/preferences";
import { useEffect, useRef } from "react";
import { useToast } from "@/components/ui/toast";
import { todayISO } from "@/lib/utils";

export function useAchievement(date: string, value: number | undefined, goal: number | null | undefined, title: string) {
  const { prefs } = usePreferences();
  const { toast } = useToast();
  const previous = useRef<{date: string; value: number; goal: number} | undefined>(undefined);
  useEffect(() => {
    const last = previous.current;
    previous.current = value != null && goal ? {date, value, goal} : undefined;
    if (prefs.awards && date === todayISO() && last?.date === date && last.goal === goal &&
        goal && last.value < goal && value != null && value >= goal) {
      toast({ title, variant: "achievement" });
    }
  }, [date, value, goal, title, toast, prefs.awards]);
}
