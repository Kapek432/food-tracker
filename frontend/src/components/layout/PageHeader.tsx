import * as React from "react";
import { useOutletContext } from "react-router-dom";
import { cn } from "@/lib/utils";

interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({ title, description, actions, className }: PageHeaderProps) {
  const themeToggle = useOutletContext<React.ReactNode>();
  return (
    <div
      className={cn(
        "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 mb-6 xl:grid-cols-[minmax(0,1fr)_auto_auto]",
        className,
      )}
    >
      <div>
        <h1 className="text-[26px] leading-tight font-extrabold tracking-[-.04em] md:text-[32px]">{title}</h1>
        {description && (
          <p className="text-sm text-muted-foreground mt-1">{description}</p>
        )}
      </div>
      <div className="col-start-2 row-start-1 self-start print:hidden xl:col-start-3 xl:self-center">{themeToggle}</div>
      {actions && <div className="col-span-full flex flex-wrap gap-2 xl:col-span-1 xl:col-start-2 xl:row-start-1">{actions}</div>}
    </div>
  );
}
