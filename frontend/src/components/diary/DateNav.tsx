import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDateHuman, shiftDay, todayISO } from "@/lib/utils";

interface DateNavProps {
  date: string;
  onChange: (date: string) => void;
}

export function DateNav({ date, onChange }: DateNavProps) {
  return (
    <div className="flex items-center gap-1 sm:gap-2">
      <Button variant="outline" size="icon" onClick={() => onChange(shiftDay(date, -1))}>
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <div className="flex flex-col items-center min-w-0 text-center sm:min-w-[200px]">
        <div className="text-xs font-medium sm:text-sm">{formatDateHuman(date)}</div>
        <Input
          type="date"
          value={date}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          className="h-7 text-xs w-36 mt-1"
        />
      </div>
      <Button variant="outline" size="icon" onClick={() => onChange(shiftDay(date, 1))}>
        <ChevronRight className="h-4 w-4" />
      </Button>
      <Button variant="ghost" size="sm" className="px-1 sm:px-3" onClick={() => onChange(todayISO())}>
        Dziś
      </Button>
    </div>
  );
}
