import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { productsApi, type Product } from "@/lib/api";
import { formatNumber } from "@/lib/utils";

interface ProductPickerProps {
  onPick: (product: Product) => void;
  excludeIds?: number[];
  placeholder?: string;
}

export function ProductPicker({ onPick, excludeIds, placeholder = "Szukaj produktu…" }: ProductPickerProps) {
  const [search, setSearch] = useState("");
  const productsQ = useQuery({ queryKey: ["products"], queryFn: () => productsApi.list() });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (productsQ.data ?? [])
      .filter((p) => !excludeIds?.includes(p.id))
      .filter((p) => (q ? p.name.toLowerCase().includes(q) : true))
      .slice(0, 50);
  }, [productsQ.data, search, excludeIds]);

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder={placeholder}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          autoFocus
        />
      </div>
      <div className="max-h-64 overflow-y-auto rounded-md border border-border divide-y divide-border">
        {filtered.length === 0 ? (
          <div className="p-3 text-sm text-muted-foreground text-center">Brak wyników.</div>
        ) : (
          filtered.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onPick(p)}
              className="w-full text-left px-3 py-2 hover:bg-accent transition-colors flex items-center justify-between gap-3"
            >
              <span className="font-medium text-sm truncate">{p.name}</span>
              <span className="text-xs text-muted-foreground shrink-0 tabular-nums">
                {formatNumber(p.caloriesPer100g, 0)} kcal / 100 g
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
