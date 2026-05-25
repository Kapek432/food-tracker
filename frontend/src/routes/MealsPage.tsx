import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Sparkles, Star, Trash2, UtensilsCrossed } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { MealDialog } from "@/components/meals/MealDialog";
import { SuggestMealDialog } from "@/components/meals/SuggestMealDialog";
import { mealsApi, getErrorMessage } from "@/lib/api";
import { formatNumber, formatPLN, cn } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";

export function MealsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [showFavOnly, setShowFavOnly] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);

  const mealsQ = useQuery({
    queryKey: ["meals", { search, favorite: showFavOnly }],
    queryFn: () => mealsApi.list({ search: search.trim() || undefined, favorite: showFavOnly || undefined }),
  });

  const favoriteM = useMutation({
    mutationFn: (id: number) => mealsApi.favorite(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["meals"] }),
  });

  const removeM = useMutation({
    mutationFn: (id: number) => mealsApi.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["meals"] });
      toast({ title: "Usunięto posiłek" });
    },
    onError: (err) => toast({ title: "Błąd", description: getErrorMessage(err), variant: "destructive" }),
  });

  const sorted = useMemo(() => mealsQ.data ?? [], [mealsQ.data]);

  const openAdd = () => {
    setEditingId(null);
    setOpen(true);
  };

  return (
    <>
      <PageHeader
        title="Posiłki"
        description="Twoje zestawy produktów. Włącz meal-prep, oznacz ulubione, użyj w dzienniku."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setSuggestOpen(true)}>
              <Sparkles className="h-4 w-4" /> Zaproponuj z AI
            </Button>
            <Button onClick={openAdd}>
              <Plus className="h-4 w-4" /> Nowy posiłek
            </Button>
          </div>
        }
      />

      <Card className="p-4 mb-5">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Szukaj posiłków…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Button
            variant={showFavOnly ? "default" : "outline"}
            size="sm"
            onClick={() => setShowFavOnly((s) => !s)}
          >
            <Star className={cn("h-4 w-4", showFavOnly && "fill-current")} />
            Tylko ulubione
          </Button>
        </div>
      </Card>

      {mealsQ.isLoading ? (
        <div className="text-sm text-muted-foreground">Ładowanie…</div>
      ) : sorted.length === 0 ? (
        <EmptyState
          icon={<UtensilsCrossed className="h-10 w-10" />}
          title="Brak posiłków"
          description="Zbuduj pierwszy posiłek z produktów w bazie."
          action={
            <Button onClick={openAdd}>
              <Plus className="h-4 w-4" /> Nowy posiłek
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {sorted.map((m) => (
            <Card
              key={m.id}
              className="p-4 hover:shadow-md transition-shadow cursor-pointer"
              onClick={() => {
                setEditingId(m.id);
                setOpen(true);
              }}
            >
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="min-w-0">
                  <div className="font-semibold leading-tight truncate flex items-center gap-2">
                    {m.name}
                    {m.prepPortions !== 1 && (
                      <Badge variant="muted">{formatNumber(m.prepPortions, 2)} porcji</Badge>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {m.items.length} {m.items.length === 1 ? "składnik" : "składników"} ·{" "}
                    {formatNumber(m.perPortion.macros.calories, 0)} kcal / porcja
                  </div>
                </div>
                <div className="flex items-center gap-0.5">
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn("h-8 w-8", m.isFavorite ? "text-yellow-500" : "text-muted-foreground")}
                    onClick={(e) => {
                      e.stopPropagation();
                      favoriteM.mutate(m.id);
                    }}
                  >
                    <Star className={cn("h-4 w-4", m.isFavorite && "fill-current")} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm(`Usunąć posiłek "${m.name}"?`)) removeM.mutate(m.id);
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 mb-3">
                <Stat label="Kcal" value={formatNumber(m.perPortion.macros.calories, 0)} color="var(--macro-calories)" />
                <Stat label="B" value={`${formatNumber(m.perPortion.macros.protein, 1)}g`} color="var(--macro-protein)" />
                <Stat label="T" value={`${formatNumber(m.perPortion.macros.fat, 1)}g`} color="var(--macro-fat)" />
                <Stat label="W" value={`${formatNumber(m.perPortion.macros.carbs, 1)}g`} color="var(--macro-carbs)" />
              </div>

              <div className="text-xs text-muted-foreground flex items-center justify-between pt-2 border-t border-border">
                <span className="truncate pr-2">
                  {m.items.map((it) => it.product.name).join(", ") || "—"}
                </span>
                <span className="font-medium tabular-nums shrink-0">
                  {m.perPortion.cost !== null ? `${formatPLN(m.perPortion.cost)} / porcja` : "brak ceny"}
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}

      <MealDialog open={open} onOpenChange={setOpen} mealId={editingId} />
      <SuggestMealDialog open={suggestOpen} onOpenChange={setSuggestOpen} />
    </>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="rounded-md bg-muted/40 px-2 py-1.5 text-center">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="text-sm font-semibold tabular-nums" style={{ color: `hsl(${color})` }}>
        {value}
      </div>
    </div>
  );
}
