import { NavLink, Outlet } from "react-router-dom";
import {
  LayoutDashboard,
  Apple,
  UtensilsCrossed,
  CalendarDays,
  CalendarRange,
  ShoppingCart,
  BarChart3,
  FileDown,
  Target,
  UserCircle2,
  Moon,
  Sun,
} from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/products", label: "Produkty", icon: Apple },
  { to: "/meals", label: "Posiłki", icon: UtensilsCrossed },
  { to: "/diary", label: "Dziennik", icon: CalendarDays },
  { to: "/planner", label: "Planer", icon: CalendarRange },
  { to: "/shopping-list", label: "Lista zakupów", icon: ShoppingCart },
  { to: "/stats", label: "Statystyki", icon: BarChart3 },
  { to: "/reports", label: "Raporty", icon: FileDown },
  { to: "/goals", label: "Cele", icon: Target },
  { to: "/profile", label: "Profil", icon: UserCircle2 },
];

function useTheme() {
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    if (typeof window === "undefined") return "dark";
    return (localStorage.getItem("theme") as "light" | "dark") ?? "dark";
  });
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
    localStorage.setItem("theme", theme);
  }, [theme]);
  return { theme, toggle: () => setTheme((t) => (t === "dark" ? "light" : "dark")) };
}

export function AppShell() {
  const { theme, toggle } = useTheme();
  return (
    <div className="min-h-screen flex">
      <aside className="hidden md:flex flex-col w-64 shrink-0 border-r border-border bg-card/50 px-4 py-6 gap-1">
        <div className="px-2 py-3 mb-2">
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-lg bg-primary/15 grid place-items-center">
              <Apple className="h-5 w-5 text-primary" />
            </div>
            <div>
              <div className="font-semibold leading-tight">Food App</div>
              <div className="text-xs text-muted-foreground">Posiłki & koszty</div>
            </div>
          </div>
        </div>
        <nav className="flex flex-col gap-0.5">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                )
              }
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto pt-4 border-t border-border">
          <Button variant="ghost" size="sm" onClick={toggle} className="w-full justify-start">
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            {theme === "dark" ? "Tryb jasny" : "Tryb ciemny"}
          </Button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="md:hidden flex items-center justify-between border-b border-border px-4 py-3 bg-card/50 backdrop-blur sticky top-0 z-30">
          <div className="flex items-center gap-2">
            <Apple className="h-5 w-5 text-primary" />
            <span className="font-semibold">Food App</span>
          </div>
          <Button variant="ghost" size="icon" onClick={toggle}>
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </header>
        <nav className="md:hidden flex overflow-x-auto gap-1 px-3 py-2 border-b border-border bg-card/30">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap",
                  isActive
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:bg-accent",
                )
              }
            >
              <item.icon className="h-3.5 w-3.5" />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <main className="flex-1 p-4 md:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
