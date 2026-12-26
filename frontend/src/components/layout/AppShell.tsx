import { palettes, usePreferences } from "@/lib/preferences";
import { GlobalSearch } from "./GlobalSearch";
import { Fragment, useEffect, useLayoutEffect, useState } from "react";
import { Link, NavLink, Outlet, useMatch, useSearchParams } from "react-router-dom";
import {
  LayoutDashboard, Apple, Utensils, BookOpen, CalendarDays, ShoppingBasket, ChartNoAxesCombined,
  FileText, Target, UserCircle2, Moon, Sun, MoreHorizontal, PanelLeftClose, PanelLeftOpen,
  Settings, Search, Plus, PackageOpen, TrendingUp,
} from "lucide-react";
import { cn, todayISO } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

const NAV = [
  { to: "/", label: "Dzisiaj", icon: LayoutDashboard, group: "Na co dzień" },
  { to: "/diary", label: "Dziennik", icon: BookOpen },
  { to: "/planner", label: "Planer", icon: CalendarDays },
  { to: "/meals", label: "Posiłki", icon: Utensils, group: "Kuchnia" },
  { to: "/products", label: "Produkty", icon: Apple },
  { to: "/pantry", label: "Spiżarnia", icon: PackageOpen },
  { to: "/shopping-list", label: "Lista zakupów", icon: ShoppingBasket },
  { to: "/stats", label: "Statystyki", icon: ChartNoAxesCombined, group: "Analiza" },
  { to: "/progress", label: "Postępy", icon: TrendingUp },
  { to: "/reports", label: "Raporty", icon: FileText },
  { to: "/settings", label: "Ustawienia", icon: Settings, group: "Aplikacja" },
  { to: "/goals", label: "Cele", icon: Target },
];
const profile = { to: "/profile", label: "Profil", icon: UserCircle2 };

function useSetting(key: string, initial: string) {
  const [value, setValue] = useState(() => {
    try { return localStorage.getItem(key) ?? initial; } catch { return initial; }
  });
  useEffect(() => {
    try { localStorage.setItem(key, value); } catch { /* Optional persistence. */ }
  }, [key, value]);
  return [value, setValue] as const;
}

export function AppShell() {
  const [theme, setTheme] = useSetting("theme", "dark");
  const [collapsed, setCollapsed] = useSetting("sidebarCollapsed", "false");
  const [moreOpen, setMoreOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const { prefs } = usePreferences();
  useLayoutEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setMoreOpen(false);
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  const diary = useMatch("/diary");
  const planner = useMatch("/planner");
  const [params] = useSearchParams();
  const date = (diary || planner) && params.get("date") || todayISO();
  const small = collapsed === "true";
  const dark = theme === "dark";
  useLayoutEffect(() => { document.documentElement.classList.toggle("dark", dark); }, [dark]);
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.palette = prefs.palette;
    root.classList.toggle("compact", prefs.compact);
    root.classList.toggle("flat", !prefs.gradients);
    root.style.setProperty("--tone", palettes[prefs.palette][dark ? 2 : 1]);
  }, [dark, prefs.palette, prefs.compact, prefs.gradients]);
  const themeToggle = (
    <Button size="icon" variant="outline" aria-label={dark ? "Tryb jasny" : "Tryb ciemny"}
      className="size-11 shrink-0 rounded-2xl bg-card" onClick={() => setTheme(dark ? "light" : "dark")}>
      {dark ? <Sun size={18} /> : <Moon size={18} />}
    </Button>
  );

  return (
    <div className="flex min-h-screen">
      <aside className={cn("app-side sticky top-0 hidden h-dvh shrink-0 flex-col self-start overflow-y-auto border-r bg-secondary/50 px-3 py-4 md:flex", small && "is-small")}>
        <Link to="/" className="mb-1 flex items-center gap-2 whitespace-nowrap px-2 py-1 text-[23px] font-extrabold tracking-tighter" aria-label="Food App">
          <img alt="" src="/favicon.svg" className="size-9 shrink-0" /><span>Food App</span>
        </Link>
        <button type="button" className="nav-item mt-3 bg-muted/50" aria-label="Szukaj w aplikacji" title="Szukaj (⌘ K / Ctrl K)" onClick={()=>setSearchOpen(true)}>
          <Search size={18}/><span>Szukaj</span><span className="ml-auto text-xs">⌘ K</span>
        </button>
        <nav id="desktop-navigation" aria-label="Nawigacja boczna" className="mb-6">
          {NAV.map(item => (
            <Fragment key={item.to}>
              {item.group && <div className="nav-section">{item.group}</div>}
              <NavLink to={item.to} end aria-label={item.label} title={item.label}
                className={({ isActive }) => cn("nav-item", isActive && "selected")}>
                <item.icon size={18} /><span>{item.label}</span>
              </NavLink>
            </Fragment>
          ))}
        </nav>
        <div className={cn("mt-auto flex flex-wrap items-center justify-between gap-2", small && "justify-center")}>
          <NavLink to="/profile" aria-label="Profil" title="Profil" className="nav-item">
            <UserCircle2 size={21} /><span>Mój profil</span>
          </NavLink>
          <Button type="button" variant="ghost" size="icon" className="sidebar-toggle text-muted-foreground"
            aria-label={small ? "Rozwiń pasek boczny" : "Zwiń pasek boczny"} aria-expanded={!small}
            aria-controls="desktop-navigation" onClick={() => setCollapsed(String(!small))}>
            {small ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </Button>
        </div>
      </aside>

      <main onPointerMove={event => {
        if (event.pointerType !== "mouse") return;
        const style = event.currentTarget.style;
        style.setProperty("--glow-x", event.clientX + "px");
        style.setProperty("--glow-y", event.clientY + "px");
      }} className="ambient mx-auto min-w-0 max-w-[1320px] flex-1 px-4 pb-28 pt-5 md:px-6 md:py-8 xl:px-[3.2vw] 2xl:px-12">
        <Outlet context={themeToggle} />
      </main>

      <nav aria-label="Nawigacja mobilna" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-card/95 px-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur md:hidden">
        {NAV.slice(0, 3).map((item, index) => (
          <Fragment key={item.to}>
            {index === 2 && (
              <Link to={"/diary?date=" + date + "&action=add&slot=Śniadanie"} aria-label="Dodaj posiłek do dziennika"
                className="grid h-12 w-[52px] place-items-center self-center justify-self-center rounded-2xl bg-primary text-primary-foreground">
                <Plus />
              </Link>
            )}
            <NavLink to={item.to} end className={({ isActive }) => cn("mobile-item", isActive && "text-primary")}>
              <item.icon size={20} />{item.label}
            </NavLink>
          </Fragment>
        ))}
        <button type="button" className="mobile-item" onClick={() => setMoreOpen(true)} aria-label="Otwórz pozostałe sekcje">
          <MoreHorizontal size={20} />Więcej
        </button>
      </nav>
      {searchOpen && <GlobalSearch close={()=>setSearchOpen(false)} links={[...NAV,profile]} />}
      <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Więcej sekcji</DialogTitle>
          <Button variant="outline" onClick={()=>{setMoreOpen(false); setSearchOpen(true);}}><Search size={16}/> Szukaj w aplikacji</Button>
          <div className="grid grid-cols-2 gap-1 [&_.nav-item]:px-1">
            {[...NAV.slice(3), profile].map(item => (
              <NavLink key={item.to} to={item.to} onClick={() => setMoreOpen(false)}
                className={({ isActive }) => cn("nav-item", isActive && "selected")}>
                <item.icon size={17} />{item.label}
              </NavLink>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
