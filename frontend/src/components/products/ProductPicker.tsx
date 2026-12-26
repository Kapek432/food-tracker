import { useMemo, useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Search, ExternalLink, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { openFoodFactsApi, productsApi, getErrorMessage, type Product, type OffSearchHit } from "@/lib/api";
import { formatNumber } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";

interface ProductPickerProps {
  onPick: (product: Product) => void;
  excludeIds?: number[];
  placeholder?: string;
  /** Przy ≥2 znakach: zapytanie do Open Food Facts (tylko po nazwie); wynik importuje nowy produkt do bazy. */
  openFoodFacts?: boolean;
}

export function ProductPicker({
  onPick,
  excludeIds,
  placeholder = "Szukaj produktu…",
  openFoodFacts = true,
}: ProductPickerProps) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 400);
    return () => clearTimeout(t);
  }, [search]);

  const productsQ = useQuery({
    queryKey: ["products", "picker", debounced],
    queryFn: () => productsApi.list({ search: debounced || undefined, page: 1, pageSize: 50 }),
    placeholderData: (previous) => previous,
  });

  const offQ = useQuery({
    queryKey: ["openfoodfacts", debounced],
    queryFn: () => openFoodFactsApi.search(debounced, 12),
    enabled: openFoodFacts && debounced.length >= 2,
    staleTime: 60_000,
  });

  const importOff = useMutation({
    mutationFn: (hit: OffSearchHit) =>
      productsApi.create({
        name: hit.name.slice(0, 120),
        caloriesPer100g: hit.caloriesPer100g,
        proteinPer100g: hit.proteinPer100g,
        fatPer100g: hit.fatPer100g,
        carbsPer100g: hit.carbsPer100g,
      }),
    onSuccess: (product) => {
      qc.invalidateQueries({ queryKey: ["products"] });
      onPick(product);
      toast({ title: "Dodano z Open Food Facts", description: product.name });
    },
    onError: (err) =>
      toast({ title: "Błąd importu", description: getErrorMessage(err), variant: "destructive" }),
  });

  const filtered = useMemo(() => {
    return (productsQ.data?.items ?? [])
      .filter((p) => !excludeIds?.includes(p.id))
  }, [productsQ.data, excludeIds]);

  const offResults = offQ.data?.results ?? [];
  const showOff = openFoodFacts && debounced.length >= 2;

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
        <div className="px-2 py-1.5 text-[10px] uppercase tracking-wide text-muted-foreground bg-muted/40">Moja baza</div>
        {productsQ.isFetching && filtered.length === 0 ? (
          <div className="p-3 text-center text-sm text-muted-foreground"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Ładowanie…</div>
        ) : filtered.length === 0 ? (
          <div className="p-3 text-sm text-muted-foreground text-center">Brak wyników.</div>
        ) : (
          filtered.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onPick(p)}
              className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors hover:bg-accent"
            >
              <span className="font-medium text-sm truncate">{p.name}</span>
              <span className="text-xs text-muted-foreground shrink-0 tabular-nums">
                {formatNumber(p.caloriesPer100g, 0)} kcal / 100 g
              </span>
            </button>
          ))
        )}
      </div>

      {showOff && (
        <div className="max-h-56 overflow-y-auto rounded-md border border-border divide-y divide-border">
          <div className="px-2 py-1.5 text-[10px] uppercase tracking-wide text-muted-foreground bg-muted/40 flex items-center justify-between gap-2">
            <span>Open Food Facts (nazwa)</span>
            {offQ.isFetching && <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />}
          </div>
          {offQ.isError && (
            <div className="p-3 text-sm text-muted-foreground">
              Nie udało się połączyć z Open Food Facts. Spróbuj ponownie za chwilę.
            </div>
          )}
          {!offQ.isError && !offQ.isFetching && offResults.length === 0 && (
            <div className="p-3 text-sm text-muted-foreground text-center">Brak dopasowań w OFF.</div>
          )}
          {!offQ.isError &&
            offResults.map((hit) => (
              <div
                key={hit.code}
                className="flex items-center gap-2 px-3 py-2 hover:bg-accent/80 transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm truncate">{hit.name}</div>
                  <div className="text-xs text-muted-foreground tabular-nums">
                    {formatNumber(hit.caloriesPer100g, 0)} kcal · B {formatNumber(hit.proteinPer100g, 1)} · T{" "}
                    {formatNumber(hit.fatPer100g, 1)} · W {formatNumber(hit.carbsPer100g, 1)} / 100 g
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="shrink-0 text-xs"
                  disabled={importOff.isPending}
                  onClick={() => importOff.mutate(hit)}
                >
                  Dodaj
                </Button>
                <a
                  href={hit.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 text-muted-foreground hover:text-foreground p-1 rounded"
                  title="Karta produktu w Open Food Facts"
                  onClick={(e) => e.stopPropagation()}
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            ))}
          <p className="px-2 py-1.5 text-[10px] text-muted-foreground leading-snug border-t border-border">
            „Dodaj” tworzy produkt w Twojej bazie z makrami z OFF (licencja ODbL —{" "}
            <a href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer" className="underline">
              openfoodfacts.org
            </a>
            ).
          </p>
        </div>
      )}
    </div>
  );
}
