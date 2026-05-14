import { createBrowserRouter } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { DashboardPage } from "@/routes/DashboardPage";
import { ProductsPage } from "@/routes/ProductsPage";
import { MealsPage } from "@/routes/MealsPage";
import { DiaryPage } from "@/routes/DiaryPage";
import { GoalsPage } from "@/routes/GoalsPage";
import { ProfilePage } from "@/routes/ProfilePage";
import { StatsPage } from "@/routes/StatsPage";
import { PlannerPage } from "@/routes/PlannerPage";
import { ShoppingListPage } from "@/routes/ShoppingListPage";
import { ReportsPage } from "@/routes/ReportsPage";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <AppShell />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: "products", element: <ProductsPage /> },
      { path: "meals", element: <MealsPage /> },
      { path: "diary", element: <DiaryPage /> },
      { path: "planner", element: <PlannerPage /> },
      { path: "shopping-list", element: <ShoppingListPage /> },
      { path: "stats", element: <StatsPage /> },
      { path: "reports", element: <ReportsPage /> },
      { path: "goals", element: <GoalsPage /> },
      { path: "profile", element: <ProfilePage /> },
    ],
  },
]);
