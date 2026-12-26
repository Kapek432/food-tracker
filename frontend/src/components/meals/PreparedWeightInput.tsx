import { useId } from "react";
import { GramsInput } from "@/components/ui/grams-input";
import { Label } from "@/components/ui/label";
import { formatNumber, parseGramsInput } from "@/lib/utils";

interface PreparedWeightInputProps {
  value: string;
  onChange: (value: string) => void;
  ingredientWeightG: number;
  calories?: number;
}

export function PreparedWeightInput({ value, onChange, ingredientWeightG, calories }: PreparedWeightInputProps) {
  const id = useId();
  const weightG = value === "" ? ingredientWeightG : parseGramsInput(value);

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Waga po przygotowaniu (g)</Label>
      <GramsInput
        id={id}
        value={value}
        onChange={onChange}
        className="w-full h-9"
        placeholder={ingredientWeightG > 0 ? formatNumber(ingredientWeightG, 4) : undefined}
      />
      <p className="text-xs text-muted-foreground">
        Puste pole przyjmuje sumę wag składników{ingredientWeightG > 0 && ` (${formatNumber(ingredientWeightG, 4)} g)`}.
        {calories !== undefined && weightG > 0 && (
          <> Gotowy przepis ma <strong>{formatNumber((calories / weightG) * 100, 0)} kcal / 100 g</strong>.</>
        )}
      </p>
    </div>
  );
}
