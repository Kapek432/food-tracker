import { usePreferences, type Block } from "@/lib/preferences";
import { Garden, Sky } from "@/components/diary/Garden";
import { Counter } from "@/components/ui/Counter";
import { useState, type ReactNode } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Beef, CalendarDays, Coffee, Droplet, Flame, Moon, Plus, Sun, Sunrise, Sunset, Target, Utensils, Wheat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { WaterTracker } from "@/components/diary/WaterTracker";
import { BudgetCard } from "@/components/budget/BudgetCard";
import { DishImage, PhotoPicker, PhotoToggle, useDishPhoto } from "@/components/meals/DishPhoto";
import { diaryApi, profileApi, statsApi, type DiaryEntry, type Macros, type Profile, type StatsDay } from "@/lib/api";
import { dishes, slotDish } from "@/lib/dishes";
import { aggregateKnownCosts, MEAL_SLOT_IDS, slotTotals } from "@/lib/mealSlots";
import { cn, formatNumber, formatPLN, shiftDay, shortDate, shortWeekday, todayISO } from "@/lib/utils";

export function DashboardPage() {
  const today = todayISO();
  const from = shiftDay(today, -6);
  const themeToggle = useOutletContext<ReactNode>();
  const diary = useQuery({ queryKey: ["diary", today], queryFn: () => diaryApi.get(today) });
  const profile = useQuery({ queryKey: ["profile"], queryFn: profileApi.get });
  const stats = useQuery({ queryKey: ["stats", from, today], queryFn: () => statsApi.macros(from, today) });
  const entries = diary.data?.entries ?? [];
  const labels = new Set<string>([...MEAL_SLOT_IDS, ...entries.map(e => e.mealLabel || "Pozostałe")]);
  const slots = [...labels].map(label => ({
    label, entries: entries.filter(e => (e.mealLabel || "Pozostałe") === label),
  })).filter(slot => slot.entries.length > 0);
  const name = profile.data?.name;
  const {prefs}=usePreferences();
  const visible = prefs.order.filter(k=>!prefs.hidden.includes(k) && (k!=="garden" || prefs.awards));
  const cards: Record<Block,ReactNode> = {
    balance: diary.data ? <Balance totals={diary.data.totals.macros} profile={profile.data} /> :
      <section className="food-card p-6">{diary.isError ? "Nie udało się pobrać dziennika." : "Ładowanie bilansu…"}</section>,
    budget: <BudgetCard date={today}/>,
    water: <WaterTracker date={today}/>,
    meals: <section>
        <div className="mb-3 flex items-center justify-between gap-1 md:mb-4 ">
          <h2 className="text-[17px] font-bold tracking-tight min-[360px]:text-[19px] md:text-[22px]">Dzisiejsze posiłki</h2>
          <div className="flex items-center gap-2 sm:gap-4">
            <PhotoToggle />
            <Link to="/diary" className="flex items-center gap-1 text-xs font-bold text-primary hover:underline sm:text-sm">
              <span className="hidden sm:inline">Otwórz dziennik</span><span className="sm:hidden">Dziennik</span><ArrowRight size={16} />
            </Link>
          </div>
        </div>
        <div className={cn("day-meals", slots.length > 4 && "day-meals-many")}>
          {slots.map(slot => <MealTile key={slot.label} {...slot} />)}
        </div>
        {diary.data && slots.length === 0 && (
          <Link className="food-card flex items-center justify-center gap-2 border-dashed p-6 text-sm hover:bg-accent" to="/diary?action=add">
            <Plus size={18} /> Dodaj pierwszy posiłek
          </Link>
        )}
      </section>,
    garden: <Garden today={today} meals={slots.length}/>,
    week: stats.data ? <Week days={stats.data.days}/> : stats.isError ? <p>Nie udało się pobrać statystyk.</p> : null,
  };
  return (
    <>
      <header className="mb-5 flex items-center justify-between gap-2 md:mb-7">
        <div className="min-w-0">
          <h1 className="break-words text-[26px] font-extrabold leading-tight tracking-[-.045em] md:text-[clamp(28px,2.4vw,36px)]">
            {prefs.avatar && prefs.avatar+" "}{prefs.greeting.trim() || <Sky />}{name && ", " + name}
          </h1>
          <div className="mt-1.5 flex items-center gap-2 text-[13px] font-medium text-muted-foreground md:text-sm">
            <CalendarDays size={16} /><span className="first-letter:uppercase">{new Date(today + "T12:00").toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long" })}</span>
          </div>
        </div>
        <div className="flex shrink-0 gap-3">
          {themeToggle}
          <Button asChild className="hidden h-11 rounded-2xl px-5 md:inline-flex">
            <Link to={"/diary?date=" + today + "&action=add&slot=Śniadanie"}><Plus size={18} /> Dodaj posiłek</Link>
          </Button>
        </div>
      </header>

      <div className="dashboard-layout">
        {visible.map((key,i) => {
          if (key==="balance" && ["budget","water"].includes(visible[i+1])) {
            const stack=visible.slice(i+1,i+3).filter(k=>k==="budget"||k==="water");
            return <div key={key} className="daily-overview">{cards.balance}<div className={cn("daily-stack",stack.length===1 && "single-widget")}>{stack.map(k=><div className="contents" key={k}>{cards[k]}</div>)}</div></div>;
          }
          if ((key==="budget"||key==="water") && (visible[i-1]==="balance" || (visible[i-2]==="balance" && ["budget","water"].includes(visible[i-1])))) return null;
          return <div key={key} className="min-w-0">{cards[key]}</div>;
        })}
        {!visible.length && <Link className="text-primary" to="/settings">Wybierz karty na ekranie Dzisiaj</Link>}
      </div>
    </>
  );
}

function Balance({ totals, profile }: { totals: Macros; profile?: Profile }) {
  const goal = profile?.calorieGoal;
  const over = goal && totals.calories > goal;
  const pct = goal ? Math.min(totals.calories / goal * 100, 100) : 0;
  const amount = formatNumber(goal ? Math.abs(goal - totals.calories) : totals.calories, 0);
  const macros = [
    { label: "Białko", icon: Beef, key: "protein", goal: profile?.proteinGoal },
    { label: "Tłuszcz", icon: Droplet, key: "fat", goal: profile?.fatGoal },
    { label: "Węglowodany", icon: Wheat, key: "carbs", goal: profile?.carbsGoal },
  ] as const;
  return (
    <section className="food-card balance">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[15px] font-bold tracking-tight sm:text-[19px]"><Flame className="size-5 text-primary" />Bilans dnia</h2>
        <Link to="/goals" className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground hover:text-primary sm:text-[13px]">
          <Target size={15} />{goal ? "Cel " + formatNumber(goal, 0) + " kcal" : "Ustaw cel"}
        </Link>
      </div>
      <div className="measurements">
        <div className="gauge">
          <svg viewBox="0 0 240 240" aria-hidden="true" fill="none" className="absolute inset-0 size-full -rotate-90">
            <defs><linearGradient id="lime" x1="0" x2="1" y1="0" y2="1"><stop stopColor="var(--start)" /><stop offset="1" stopColor="var(--end)" /></linearGradient></defs>
            <circle cx="120" cy="120" r="105" stroke="hsl(var(--muted))" strokeWidth="14" />
            <circle cx="120" cy="120" r="105" stroke={over ? "hsl(var(--destructive))" : "url(#lime)"} strokeWidth="14" pathLength="100"
              strokeDasharray="100" strokeDashoffset={100 - pct} strokeLinecap={pct ? "round" : "butt"} className="gauge-progress" />
            <circle cx="120" cy="120" r="90" pathLength="360" stroke="currentColor" opacity=".55" strokeWidth="5" strokeDasharray=".7 4.3" />
          </svg>
          <span className="text-muted-foreground">{goal ? over ? "Ponad cel" : "Pozostało" : "Zjedzono"}</span>
          <strong className={cn( amount.length > 3 && "long")}><Counter value={goal ? Math.abs(goal - totals.calories) : totals.calories} initial={goal ?? 0} /></strong>
          <b className={over ? "text-destructive" : "text-primary"}>kcal</b>
        </div>
        <div className="nutrients">
          {macros.map(m => {
            const value = totals[m.key];
            const color = "hsl(var(--macro-" + m.key + "))";
            return (
              <div key={m.key} title={m.goal ? formatNumber(Math.abs(m.goal - value)) + (m.goal >= value ? " g do celu" : " g ponad cel") : "Bez celu"}>
                <div className="flex flex-wrap items-center justify-between gap-x-1">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <m.icon size={17} color={color} className="hidden sm:block" />
                    {m.key === "carbs" ? <><span className="sm:hidden">Węglow.</span><span className="hidden sm:inline">Węglowodany</span></> : m.label}
                  </span>
                  <b className="whitespace-nowrap tabular-nums"><Counter value={value} /> <small>{m.goal ? "/ " + formatNumber(m.goal, 0) : ""} g</small></b>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted sm:mt-2 sm:h-2">
                  <div className="h-full rounded-full transition-all duration-500" style={{ backgroundColor: color, width: (m.goal ? Math.min(value / m.goal * 100, 100) : 0) + "%" }} />
                </div>
              </div>
            );
          })}
          <div className="flex flex-wrap items-center justify-between gap-1 border-t pt-2 sm:pt-4">
            <span className="text-muted-foreground">Zjedzono</span><b><Counter value={totals.calories} /> kcal</b>
          </div>
        </div>
      </div>
    </section>
  );
}

function MealTile({ label, entries }: { label: string; entries: DiaryEntry[] }) {
  const [open, setOpen] = useState(false);
  const match = slotDish(entries);
  const state = useDishPhoto(match.key, match.dish);
  const title = state.selected && !match.key.startsWith("meal-") ? dishes[state.selected] : match.title || label;
  const macros = slotTotals(entries);
  const cost = aggregateKnownCosts(entries).display;
  const Icon = [Sunrise, Coffee, Sun, Sunset, Utensils, Moon][MEAL_SLOT_IDS.findIndex(slot => slot === label)] ?? Utensils;
  return (
    <>
      <button className="food-card day-meal lift text-left" onClick={() => setOpen(true)}>
        <span className={state.visible ? "meal-hero" : "meal-compact"}>
          {state.visible && <DishImage dish={state.photo} className="size-full" />}
          <span><Icon size={14} />{label}</span>
        </span>
        <span className="block p-3 sm:p-4">
          <strong className="block truncate text-[13px] tracking-tight sm:text-base" title={title}>{title}</strong>
          <span className="meal-numbers mt-2 flex flex-wrap items-center justify-between gap-1 text-[11px] sm:text-[13px]">
            <b className="flex items-center gap-1"><Flame size={14} className="text-primary" />{formatNumber(macros.calories, 0)} kcal</b>
            <span className="text-muted-foreground">{cost ?? "Brak ceny"}</span>
          </span>
          {!state.visible && <span className="mt-3 flex flex-wrap justify-between gap-1 border-t pt-2 text-[10px] font-bold sm:text-xs">
            <span className="text-macro-protein">B {formatNumber(macros.protein, 0)} g</span>
            <span className="text-macro-fat">T {formatNumber(macros.fat, 0)} g</span>
            <span className="text-macro-carbs">W {formatNumber(macros.carbs, 0)} g</span>
          </span>}
        </span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{label}</DialogTitle><DialogDescription>{title} · {formatNumber(macros.calories, 0)} kcal</DialogDescription></DialogHeader>
          <PhotoPicker state={state} label={label} className="h-40 w-full" />
          {entries.map(e => <div key={e.id} className="flex items-center justify-between gap-3 border-t pt-3 text-sm">
            <div className="min-w-0 break-words">
              <b>{e.meal?.name ?? e.items.map(i => i.product.name).join(", ")}</b>
              <p className="text-xs text-muted-foreground">{formatNumber(e.totals.macros.calories, 0)} kcal · B {formatNumber(e.totals.macros.protein)} g · T {formatNumber(e.totals.macros.fat)} g · W {formatNumber(e.totals.macros.carbs)} g</p>
            </div>
            <span className="shrink-0">{formatPLN(e.totals.cost)}</span>
          </div>)}
          <Button asChild><Link to="/diary">Otwórz dziennik <ArrowRight size={16} /></Link></Button>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Week({ days }: { days: StatsDay[] }) {
  const [metric, setMetric] = useState<"calories" | "cost">("calories");
  const values = days.map(d => d[metric]).filter((n): n is number => n !== null);
  const max = Math.max(1, ...values);
  const cost = metric === "cost";
  const average = values.reduce((a, b) => a + b, 0) / values.length;
  return (
    <section className="food-card mt-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <div>
          <h2 className="font-bold tracking-tight sm:text-xl">Ostatnie 7 dni</h2>
          <p className="mt-1 text-xs text-muted-foreground">{values.length ? "Średnio " + (cost ? formatPLN(average) : formatNumber(average, 0) + " kcal") + " dziennie" : "Brak wyceny"}</p>
        </div>
        <div className="flex rounded-xl bg-background p-1">
          {(["calories", "cost"] as const).map(key => (
            <button key={key} className="rounded-lg px-2 py-1.5 text-xs font-bold text-muted-foreground aria-pressed:bg-muted aria-pressed:text-foreground sm:px-4"
              aria-pressed={metric === key} onClick={() => setMetric(key)}>{key === "cost" ? "Koszt" : "Kalorie"}</button>
          ))}
        </div>
      </div>
      <div className="mt-5 grid grid-cols-7 bg-[repeating-linear-gradient(0deg,transparent_0_38px,hsl(var(--border))_39px)]">
        {days.map(day => {
          const value = day[metric];
          return (
            <Link to={"/diary?date=" + day.date} key={day.date} title={shortDate(day.date)} className="group flex min-w-0 flex-col items-center justify-end gap-2 text-[10px] text-muted-foreground sm:text-xs">
              <b>{formatNumber(value, cost ? 2 : 0)}</b>
              <span className={cn("w-1/2 rounded-t-md bg-primary/40 transition-all group-hover:bg-primary", day.date === todayISO() && "bg-primary")}
                style={{ height: 120 * (value ?? 0) / max }} />
              {shortWeekday(day.date)}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
