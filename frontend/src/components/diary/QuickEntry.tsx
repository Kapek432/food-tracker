import { useState } from "react";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { pantryApi, diaryApi, getErrorMessage, type DiaryEntry } from "@/lib/api";
import { formatNumber, todayISO } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function useDiaryActions() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const refresh = () =>
    Promise.all(
      ["diary", "pantry", "budget", "stats", "shopping-preview", "shopping-list", "shopping-lists"].map((key) =>
        qc.invalidateQueries({ queryKey: [key] }),
      ),
    );
  const fail = (error: unknown) =>
    toast({ title: "Nie udało się zapisać zmiany", description: getErrorMessage(error), variant: "destructive" });
  const undoable = (title: string, undo: () => Promise<unknown>) => {
    void refresh();
    toast({
      title,
      undo: () => {
        void undo().then(refresh).catch(fail);
      },
    });
  };
  const remove = useMutation({
    mutationFn: diaryApi.remove,
    onSuccess: (e) =>
      undoable("Usunięto wpis", () =>
        diaryApi.add({
          date: e.date.slice(0, 10),
          mealLabel: e.mealLabel,
          mealId: e.mealId,
          portions: e.portions,
          items: e.items.map(({ productId, grams }) => ({ productId, grams })),
          useStock: e.stockUsed,
        }),
      ),
    onError: fail,
  });
  return { refresh, remove, fail, undoable };
}

export function QuickEntry({ entry }: { entry: DiaryEntry }) {
  const stocks = useQuery({ queryKey: ["pantry"], queryFn: pantryApi.list });
  const canDeduct =
    entry.stockUsed ||
    stocks.data?.some(
      (s) =>
        s.quantityG > 0 &&
        (!s.expiresOn || s.expiresOn >= entry.date.slice(0, 10)) &&
        entry.ingredientLines?.some((l) => l.productId === s.productId),
    );
  const [index, setIndex] = useState<number | null>(null);
  const [value, setValue] = useState("");
  const { fail, undoable, refresh } = useDiaryActions();
  const stock = useMutation({
    mutationFn: () => diaryApi.stock(entry.id, !entry.stockUsed),
    onSuccess: refresh,
    onError: fail,
  });
  const payload = (at: number, n: number) =>
    entry.meal
      ? { portions: n }
      : { items: entry.items.map(({ productId, grams }, i) => ({ productId, grams: i === at ? n : grams })) };
  const save = useMutation({
    mutationFn: ({ at, n }: { at: number; n: number }) => diaryApi.update(entry.id, payload(at, n)),
    onSuccess: (_, { at }) => {
      setIndex(null);
      undoable("Zmieniono ilość", () =>
        diaryApi.update(entry.id, payload(at, entry.meal ? entry.portions : entry.items[at].grams)),
      );
    },
    onError: fail,
  });
  const n = Number(value.replace(",", "."));
  const lines = entry.meal
    ? [{ label: "Porcje", amount: entry.portions, unit: "porcji" }]
    : entry.items.map((it) => ({ label: it.product.name, amount: it.grams, unit: "g" }));
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1 text-xs">
      {index === null ? (
        lines.map((line, i) => (
          <button
            key={i}
            type="button"
            className="min-h-8 max-w-full break-words rounded-lg bg-muted px-2 font-semibold tabular-nums hover:bg-accent"
            aria-label={"Zmień ilość: " + line.label}
            onClick={() => {
              setIndex(i);
              setValue(String(line.amount));
            }}
          >
            {lines.length > 1 ? line.label + " · " : ""}
            {entry.meal ? "× " : ""}
            {formatNumber(line.amount, 3)}
            {entry.meal ? "" : " g"}
          </button>
        ))
      ) : (
        <form
          className="flex flex-wrap gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            if (n > 0 && Number.isFinite(n)) save.mutate({ at: index, n });
          }}
        >
          <Input
            autoFocus
            onFocus={(e) => e.target.select()}
            className="w-24"
            aria-label={entry.meal ? "Liczba porcji" : "Gramatura"}
            inputMode="decimal"
            value={value}
            onKeyDown={(e) => {
              if (e.key === "Escape") setIndex(null);
            }}
            onChange={(e) => {
              if (/^\d*[.,]?\d*$/.test(e.target.value)) setValue(e.target.value);
            }}
          />
          <Button size="sm" disabled={save.isPending || !Number.isFinite(n) || n <= 0}>
            Zapisz
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setIndex(null)}>
            Anuluj
          </Button>
        </form>
      )}
      {index === null && canDeduct && entry.date.slice(0, 10) <= todayISO() && (
        <button
          type="button"
          disabled={stock.isPending}
          onClick={() => stock.mutate()}
          className="min-h-8 rounded-lg px-2 text-muted-foreground hover:bg-accent hover:text-primary"
        >
          {entry.stockUsed ? "Cofnij zużycie" : "Odlicz ze spiżarni"}
        </button>
      )}
    </div>
  );
}
