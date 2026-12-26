import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, Clock3, Plus, Search, Sparkles, Star, Trash2, UtensilsCrossed } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { MealDialog } from "@/components/meals/MealDialog";
import { SuggestMealDialog } from "@/components/meals/SuggestMealDialog";
import { PhotoToggle, DishImage, useDishPhoto } from "@/components/meals/DishPhoto";
import { identifyDish } from "@/lib/dishes";
import { mealsApi, getErrorMessage, type Meal } from "@/lib/api";
import { formatNumber, formatPLN, cn } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";
import { useDebouncedValue } from "@/lib/hooks";

const mealViews = [
  { value: "all", label: "Wszystkie" },
  { value: "favorite", label: "Ulubione" },
  { value: "toCook", label: "Do zrobienia" },
] as const;

type MealView = (typeof mealViews)[number]["value"];

export function MealsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  useEffect(() => {
    const id = Number(params.get("edit"));
    if (!Number.isInteger(id) || id <= 0) return;
    setEditingId(id);
    setOpen(true);
    const next = new URLSearchParams(params);
    next.delete("edit");
    setParams(next, {replace:true});
  }, [params, setParams]);
  const [search, setSearch] = useState(params.get("q") ?? "");
  const view: MealView = params.get("toCook") === "true" ? "toCook" : params.get("favorite") === "true" ? "favorite" : "all";
  const page = Math.max(1, Number(params.get("page") ?? 1) || 1);
  const debouncedSearch = useDebouncedValue(search.trim(), 300);
  const [suggestOpen, setSuggestOpen] = useState(false);

  const mealsQ = useQuery({
    queryKey: ["meals", { search: debouncedSearch, view, page }],
    queryFn: () => mealsApi.list({
      search: debouncedSearch || undefined,
      favorite: view === "favorite" || undefined,
      toCook: view === "toCook" || undefined,
      page,
      pageSize: 24,
    }),
    placeholderData: (previous) => previous,
  });

  const pageCount = mealsQ.data ? Math.max(1, Math.ceil(mealsQ.data.total / mealsQ.data.pageSize)) : 1;
  useEffect(() => {
    if (!mealsQ.data || mealsQ.isPlaceholderData || page <= pageCount) return;
    const query = new URLSearchParams(params);
    if (pageCount === 1) query.delete("page");
    else query.set("page", String(pageCount));
    setParams(query, { replace: true });
  }, [mealsQ.data, mealsQ.isPlaceholderData, page, pageCount, params, setParams]);

  const favoriteM = useMutation({
    mutationFn: (id: number) => mealsApi.favorite(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["meals"] }),
  });

  const toCookM = useMutation({
    mutationFn: ({ id, toCook }: { id: number; toCook: boolean }) => mealsApi.update(id, { toCook }),
    onSuccess: async (meal) => {
      await qc.invalidateQueries({ queryKey: ["meals"] });
      toast({ title: meal.toCook ? "Dodano do listy „Do zrobienia”" : "Usunięto z listy „Do zrobienia”" });
    },
    onError: (err) => toast({ title: "Nie udało się zmienić listy", description: getErrorMessage(err), variant: "destructive" }),
  });

  const removeM = useMutation({
    mutationFn: (id: number) => mealsApi.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["meals"] });
      toast({ title: "Usunięto posiłek" });
    },
    onError: (err) => toast({ title: "Błąd", description: getErrorMessage(err), variant: "destructive" }),
  });

  const meals = mealsQ.data?.items ?? [];

  const updateFilters = (next: { search?: string; view?: MealView; page?: number }) => {
    const nextSearch = next.search ?? search;
    const nextView = next.view ?? view;
    const nextPage = next.page ?? 1;
    const query = new URLSearchParams();
    if (nextSearch.trim()) query.set("q", nextSearch.trim());
    if (nextView !== "all") query.set(nextView, "true");
    if (nextPage > 1) query.set("page", String(nextPage));
    setParams(query, { replace: true });
  };

  const openAdd = () => {
    setEditingId(null);
    setOpen(true);
  };

  return (
    <>
      <PageHeader
        title="Posiłki"
        description="Twoje przepisy, ulubione dania i pomysły do zrobienia."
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
              onChange={(e) => { setSearch(e.target.value); updateFilters({ search: e.target.value, page: 1 }); }}
            />
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Widok posiłków">
            <PhotoToggle />
            {mealViews.map(({ value, label }) => (
              <Button
                key={value}
                variant={view === value ? "default" : "outline"}
                size="sm"
                aria-pressed={view === value}
                onClick={() => updateFilters({ view: value })}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
      </Card>

      {mealsQ.isLoading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2" aria-label="Ładowanie posiłków">{Array.from({ length: 4 }, (_, index) => <div key={index} className="h-48 animate-pulse rounded-lg bg-muted" />)}</div>
      ) : mealsQ.isError ? (
        <EmptyState title="Nie udało się wczytać posiłków" description={getErrorMessage(mealsQ.error)} action={<Button onClick={() => mealsQ.refetch()}>Spróbuj ponownie</Button>} />
      ) : meals.length === 0 && view === "toCook" && !debouncedSearch ? (
        <EmptyState
          icon={<Bookmark className="h-10 w-10" />}
          title="Lista „Do zrobienia” jest pusta"
          description="Użyj ikony zakładki przy przepisie, żeby zachować go na później."
          action={<Button onClick={() => updateFilters({ view: "all" })}>Pokaż wszystkie posiłki</Button>}
        />
      ) : meals.length === 0 && (debouncedSearch || view !== "all") ? (
        <EmptyState icon={<Search className="h-10 w-10" />} title="Brak pasujących posiłków" />
      ) : meals.length === 0 ? (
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
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 xl:grid-cols-3">
          {meals.map((m) => (
            <Card
              key={m.id}
              className="lift relative flex min-w-0 cursor-pointer flex-col overflow-hidden p-4"
              onClick={() => {
                setEditingId(m.id);
                setOpen(true);
              }}
            >
              <MealCover meal={m} />
              <div className="mb-3 flex flex-1 flex-col gap-1">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 break-words text-lg font-bold leading-tight tracking-tight">
                    <button className="max-w-full break-words text-left hover:text-primary" type="button">{m.name}</button>
                    {m.prepPortions !== 1 && (
                      <Badge variant="muted">{formatNumber(m.prepPortions, 2)} porcji</Badge>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {m.items.length} {m.items.length === 1 ? "składnik" : "składników"} ·{" "}
                    {formatNumber(m.perPortion.macros.calories, 0)} kcal / porcja
                  </div>
                  {m.per100g && (
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {formatNumber(m.weightG, 2)} g po przygotowaniu · {formatNumber(m.per100g.calories, 0)} kcal / 100 g
                    </div>
                  )}
                  {(m.rating || m.prepTimeMin) && (
                    <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
                      {m.rating && <span className="flex items-center gap-0.5 text-yellow-600"><Star className="h-3.5 w-3.5 fill-current" /> {m.rating}/5</span>}
                      {m.prepTimeMin && <span className="flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" /> {m.prepTimeMin} min</span>}
                    </div>
                  )}
                </div>
                <div className="recipe-actions ml-auto flex items-center gap-0.5 rounded-2xl">
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn("min-h-11 min-w-11", m.toCook ? "text-primary" : "text-muted-foreground")}
                    aria-label={m.toCook ? `Usuń ${m.name} z listy „Do zrobienia”` : `Dodaj ${m.name} do listy „Do zrobienia”`}
                    title={m.toCook ? "Usuń z listy „Do zrobienia”" : "Dodaj do listy „Do zrobienia”"}
                    disabled={toCookM.isPending}
                    onClick={(e) => {
                      e.stopPropagation();
                      toCookM.mutate({ id: m.id, toCook: !m.toCook });
                    }}
                  >
                    <Bookmark className={cn("h-4 w-4", m.toCook && "fill-current")} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn("min-h-11 min-w-11", m.isFavorite ? "text-yellow-500" : "text-muted-foreground")}
                    aria-label={m.isFavorite ? `Usuń ${m.name} z ulubionych` : `Dodaj ${m.name} do ulubionych`}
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
                    className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive"
                    aria-label={`Usuń posiłek ${m.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm(`Usunąć posiłek "${m.name}"?`)) removeM.mutate(m.id);
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="mb-3 grid grid-cols-4 gap-1">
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

      {pageCount > 1 && (
        <div className="mt-5 flex items-center justify-center gap-3" aria-label="Paginacja posiłków">
          <Button variant="outline" disabled={page <= 1} onClick={() => updateFilters({ page: page - 1 })}>Poprzednia</Button>
          <span className="text-sm text-muted-foreground">Strona {page} z {pageCount}</span>
          <Button variant="outline" disabled={page >= pageCount} onClick={() => updateFilters({ page: page + 1 })}>Następna</Button>
        </div>
      )}

      <MealDialog open={open} onOpenChange={setOpen} mealId={editingId} />
      <SuggestMealDialog open={suggestOpen} onOpenChange={setSuggestOpen} />
    </>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="rounded-md bg-muted/50 px-0.5 py-1.5 text-center">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="text-sm font-semibold tabular-nums" style={{ color: `hsl(${color})` }}>
        {value}
      </div>
    </div>
  );
}

function MealCover({ meal }: { meal: Meal }) {
  const match = identifyDish(meal.name, meal.items.map(item => item.product.name));
  const { photo, visible } = useDishPhoto("meal-" + meal.id, match);
  if (!visible) return null;
  return (
    <div className="recipe-cover -mx-4 -mt-4 mb-4 aspect-[2.1] overflow-hidden">
      <DishImage dish={photo} className="size-full" />
    </div>
  );
}
