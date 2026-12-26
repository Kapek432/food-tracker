import * as React from "react";
import * as ToastPrimitive from "@radix-ui/react-toast";
import { Trophy, X } from "lucide-react";
import { cn } from "@/lib/utils";

type ToastVariant = "default" | "destructive" | "achievement";
interface ToastItem {
  id: number;
  title?: string;
  description?: string;
  variant?: ToastVariant;
  undo?: () => void;
}

interface ToastContextValue {
  toast: (input: Omit<ToastItem, "id">) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

export function useToast() {
  const ctx = React.useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([]);
  const counter = React.useRef(0);

  const toast = React.useCallback((input: Omit<ToastItem, "id">) => {
    counter.current += 1;
    const id=counter.current;
    setItems((s) => [...s.filter(item=>!input.undo || !item.undo), { id, ...input }]);
  }, []);

  const remove = (id: number) => setItems((s) => s.filter((i) => i.id !== id));

  return (
    <ToastContext.Provider value={{ toast }}>
      <ToastPrimitive.Provider swipeDirection="right" duration={4000}>
        {children}
        {items.map((item) => (
          <ToastPrimitive.Root
            key={item.id}
            duration={item.undo ? 9000 : undefined}
            onOpenChange={(open) => {
              if (!open) remove(item.id);
            }}
            className={cn(
              "data-[state=open]:animate-fade-in pointer-events-auto relative flex w-full items-start justify-between gap-3 overflow-hidden rounded-md border p-4 pr-8 shadow-lg",
              item.variant === "achievement" && "achievement",
              item.variant === "destructive"
                ? "border-destructive bg-destructive text-destructive-foreground"
                : "border-border bg-card text-card-foreground",
            )}
          >
            {item.variant === "achievement" && <Trophy aria-hidden className="shrink-0 text-primary" />}
            <div className="flex-1">
              {item.title && <ToastPrimitive.Title className="text-sm font-semibold">{item.title}</ToastPrimitive.Title>}
              {item.description && (
                <ToastPrimitive.Description className="text-sm opacity-90 mt-0.5">
                  {item.description}
                </ToastPrimitive.Description>
              )}
            </div>
            {item.undo && <ToastPrimitive.Action className="self-center rounded-lg px-2 py-2 text-sm font-bold text-primary hover:bg-muted" altText="Cofnij" onClick={item.undo}>Cofnij</ToastPrimitive.Action>}
            <ToastPrimitive.Close className="absolute right-2 top-2 rounded-md p-1 opacity-70 hover:opacity-100">
              <X className="h-4 w-4" />
            </ToastPrimitive.Close>
          </ToastPrimitive.Root>
        ))}
        <ToastPrimitive.Viewport className="fixed bottom-0 right-0 z-[100] flex max-h-screen w-full flex-col-reverse gap-2 p-4 sm:bottom-4 sm:right-4 sm:top-auto sm:max-w-[420px]" />
      </ToastPrimitive.Provider>
    </ToastContext.Provider>
  );
}
