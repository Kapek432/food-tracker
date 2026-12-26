import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface MealInstructionsProps {
  value: string;
  onChange: (value: string) => void;
  mode: string;
  onModeChange: (value: string) => void;
}

export function MealInstructions({ value, onChange, mode, onModeChange }: MealInstructionsProps) {
  return (
    <section className="min-w-0 space-y-2" aria-labelledby="meal-instructions-heading">
      <h3 id="meal-instructions-heading" className="text-sm font-medium">Instrukcja wykonania</h3>
      <Tabs value={mode} onValueChange={onModeChange}>
        <TabsList aria-label="Instrukcja wykonania">
          <TabsTrigger value="write">Markdown</TabsTrigger>
          <TabsTrigger value="preview">Podgląd</TabsTrigger>
        </TabsList>
        <TabsContent value="write">
          <textarea
            aria-labelledby="meal-instructions-heading"
            className="block min-h-32 w-full resize-y rounded-md border border-input bg-background px-3 py-2 font-mono text-sm leading-relaxed placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            maxLength={20_000}
            placeholder={"1. Pokrój składniki.\n2. Smaż przez **5 minut**."}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        </TabsContent>
        <TabsContent value="preview">
          <div className="meal-instructions rounded-md border border-border px-4 py-3 text-sm leading-relaxed">
            {value.trim() ? (
              <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml>{value}</ReactMarkdown>
            ) : (
              <p className="text-muted-foreground">Brak instrukcji wykonania.</p>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </section>
  );
}
