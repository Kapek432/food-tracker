import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface GramsInputProps {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  id?: string;
  placeholder?: string;
}

/** Pole wagi w gramach — puste na start, bez wymuszonego 0. */
export function GramsInput({ value, onChange, className, id, placeholder = "g" }: GramsInputProps) {
  return (
    <Input
      id={id}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      placeholder={placeholder}
      className={cn("w-20 h-8 tabular-nums", className)}
      value={value}
      onChange={(e) => {
        const raw = e.target.value;
        if (raw === "" || /^\d*[,.]?\d*$/.test(raw)) onChange(raw);
      }}
      onFocus={(e) => e.target.select()}
    />
  );
}
