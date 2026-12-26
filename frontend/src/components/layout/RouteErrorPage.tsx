import { isRouteErrorResponse, useRouteError } from "react-router-dom";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export function RouteErrorPage() {
  const error = useRouteError();
  const description = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : "Wystąpił nieoczekiwany błąd.";
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <div className="max-w-md text-center">
        <AlertTriangle className="mx-auto h-10 w-10 text-destructive" />
        <h1 className="mt-4 text-xl font-semibold">Nie udało się wyświetlić tej sekcji</h1>
        <p className="mt-2 text-sm text-muted-foreground">{description}</p>
        <Button className="mt-5" onClick={() => window.location.reload()}><RefreshCw className="h-4 w-4" /> Odśwież aplikację</Button>
      </div>
    </main>
  );
}
