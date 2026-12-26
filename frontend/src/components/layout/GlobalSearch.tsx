import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { mealsApi, productsApi } from "@/lib/api";
import { normalizeFood } from "@/lib/dishes";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export function GlobalSearch({ close, links }: { close: () => void; links: { to: string; label: string }[] }) {
  const navigate = useNavigate();
  const [value, setValue] = useState("");
  const q = normalizeFood(value.trim());
  const meals = useQuery({ queryKey: ["meals", "all"], queryFn: () => mealsApi.all() });
  const products = useQuery({ queryKey: ["products", "all"], queryFn: () => productsApi.all() });
  const results = [
    ...[
      { label: "Dodaj posiłek do dziennika", to: "/diary?action=add" },
      { label: "Ułóż jadłospis", to: "/planner?generate=1" },
      { label: "Ulubione posiłki", to: "/meals?favorite=true" },
      { label: "Przepisy do zrobienia", to: "/meals?toCook=true" },
    ]
      .filter((l) => q && normalizeFood(l.label).includes(q))
      .map((l) => ({ ...l, kind: "Skrót" })),
    ...links.filter((l) => normalizeFood(l.label).includes(q)).map((l) => ({ ...l, kind: "Sekcja" })),
    ...(meals.data ?? [])
      .filter((m) => q && normalizeFood(m.name).includes(q))
      .slice(0, 7)
      .map((m) => ({ to: "/meals?edit=" + m.id, label: m.name, kind: "Posiłek" })),
    ...(products.data ?? [])
      .filter((p) => q && normalizeFood(p.name).includes(q))
      .slice(0, 7)
      .map((p) => ({ to: "/products?edit=" + p.id, label: p.name, kind: "Produkt" })),
  ];
  const go = (to: string) => {
    close();
    navigate(to);
  };
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>Szukaj w aplikacji</DialogTitle>
        <Input
          autoFocus
          type="search"
          aria-label="Szukaj w aplikacji"
          placeholder="Posiłki, produkty i sekcje"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && results[0]) go(results[0].to);
          }}
        />
        <div className="max-h-[55dvh] divide-y overflow-y-auto">
          {results.map((r) => (
            <button
              type="button"
              key={r.to}
              onClick={() => go(r.to)}
              className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-sm hover:bg-accent"
            >
              <span className="break-words">{r.label}</span>
              <small className="text-muted-foreground">{r.kind}</small>
            </button>
          ))}
          {(meals.isError || products.isError) && <p role="alert">Nie udało się pobrać części wyników.</p>}
          {!results.length && (
            <p className="p-3 text-sm">{meals.isPending || products.isPending ? "Wyszukiwanie…" : "Brak wyników"}</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
