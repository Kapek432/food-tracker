import { createBrowserRouter } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { RouteErrorPage } from "@/components/layout/RouteErrorPage";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <AppShell />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, lazy: async () => ({ Component: (await import("@/routes/DashboardPage")).DashboardPage }) },
      { path: "products", lazy: async () => ({ Component: (await import("@/routes/ProductsPage")).ProductsPage }) },
      { path: "meals", lazy: async () => ({ Component: (await import("@/routes/MealsPage")).MealsPage }) },
      { path: "diary", lazy: async () => ({ Component: (await import("@/routes/DiaryPage")).DiaryPage }) },
      { path: "planner", lazy: async () => ({ Component: (await import("@/routes/PlannerPage")).PlannerPage }) },
      { path: "shopping-list", lazy: async () => ({ Component: (await import("@/routes/ShoppingListPage")).ShoppingListPage }) },
      { path: "pantry", lazy: async () => ({ Component: (await import("@/routes/PantryPage")).PantryPage }) },
      { path: "stats", lazy: async () => ({ Component: (await import("@/routes/StatsPage")).StatsPage }) },
      { path: "progress", lazy: async () => ({ Component: (await import("@/routes/ProgressPage")).ProgressPage }) },
      { path: "reports", lazy: async () => ({ Component: (await import("@/routes/ReportsPage")).ReportsPage }) },
      { path: "goals", lazy: async () => ({ Component: (await import("@/routes/GoalsPage")).GoalsPage }) },
      { path: "settings", lazy: async () => ({ Component: (await import("@/routes/SettingsPage")).SettingsPage }) },
      { path: "profile", lazy: async () => ({ Component: (await import("@/routes/ProfilePage")).ProfilePage }) },
    ],
  },
]);
