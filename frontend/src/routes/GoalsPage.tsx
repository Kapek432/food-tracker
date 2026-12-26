import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Save, Wand2 } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { profileApi, getErrorMessage } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { formatNumber } from "@/lib/utils";

export function GoalsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const profileQ = useQuery({ queryKey: ["profile"], queryFn: profileApi.get });

  const [form, setForm] = useState({
    calorieGoal: "",
    proteinGoal: "",
    fatGoal: "",
    carbsGoal: "",
    mealsPerDay: "",
    waterGoalMl: "",
    budgetDaily: "",
    budgetWeekly: "",
    budgetMonthly: "",
    targetWeightKg: "",
    targetWeeklyChangeKg: "",
  });

  useEffect(() => {
    if (!profileQ.data) return;
    const p = profileQ.data;
    setForm({
      calorieGoal: p.calorieGoal != null ? String(p.calorieGoal) : "",
      proteinGoal: p.proteinGoal != null ? String(p.proteinGoal) : "",
      fatGoal: p.fatGoal != null ? String(p.fatGoal) : "",
      carbsGoal: p.carbsGoal != null ? String(p.carbsGoal) : "",
      mealsPerDay: p.mealsPerDay != null ? String(p.mealsPerDay) : "",
      waterGoalMl: p.waterGoalMl != null ? String(p.waterGoalMl) : "",
      budgetDaily: p.budgetDaily != null ? String(p.budgetDaily) : "",
      budgetWeekly: p.budgetWeekly != null ? String(p.budgetWeekly) : "",
      budgetMonthly: p.budgetMonthly != null ? String(p.budgetMonthly) : "",
      targetWeightKg: p.targetWeightKg != null ? String(p.targetWeightKg) : "",
      targetWeeklyChangeKg: p.targetWeeklyChangeKg != null ? String(p.targetWeeklyChangeKg) : "",
    });
  }, [profileQ.data]);

  const save = useMutation({
    mutationFn: () =>
      profileApi.update({
        calorieGoal: form.calorieGoal ? Number(form.calorieGoal) : null,
        proteinGoal: form.proteinGoal ? Number(form.proteinGoal) : null,
        fatGoal: form.fatGoal ? Number(form.fatGoal) : null,
        carbsGoal: form.carbsGoal ? Number(form.carbsGoal) : null,
        mealsPerDay: form.mealsPerDay ? Number(form.mealsPerDay) : null,
        waterGoalMl: form.waterGoalMl ? Number(form.waterGoalMl) : null,
        budgetDaily: form.budgetDaily ? Number(form.budgetDaily) : null,
        budgetWeekly: form.budgetWeekly ? Number(form.budgetWeekly) : null,
        budgetMonthly: form.budgetMonthly ? Number(form.budgetMonthly) : null,
        targetWeightKg: form.targetWeightKg ? Number(form.targetWeightKg) : null,
        targetWeeklyChangeKg: form.targetWeeklyChangeKg ? Number(form.targetWeeklyChangeKg) : null,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["profile"] });
      toast({ title: "Zapisano cele" });
    },
    onError: (err) => toast({ title: "Błąd", description: getErrorMessage(err), variant: "destructive" }),
  });

  const useTDEE = () => {
    const tdee = profileQ.data?.tdee;
    if (!tdee) {
      toast({
        title: "Brak danych",
        description: "Uzupełnij profil (płeć, wzrost, waga, aktywność, data urodzenia).",
      });
      return;
    }
    setForm((f) => ({ ...f, calorieGoal: String(tdee) }));
  };

  const usePerKg = (gPerKg: number) => {
    const weight = profileQ.data?.weightKg;
    if (!weight) {
      toast({ title: "Brak wagi", description: "Uzupełnij wagę w profilu." });
      return;
    }
    setForm((f) => ({ ...f, proteinGoal: String(Math.round(weight * gPerKg)) }));
  };

  const macroSplit = (kcalPct: { p: number; f: number; c: number }) => {
    const kcal = Number(form.calorieGoal);
    if (!kcal) {
      toast({ title: "Ustaw najpierw cel kaloryczny" });
      return;
    }
    setForm((f) => ({
      ...f,
      proteinGoal: String(Math.round((kcal * kcalPct.p) / 4)),
      fatGoal: String(Math.round((kcal * kcalPct.f) / 9)),
      carbsGoal: String(Math.round((kcal * kcalPct.c) / 4)),
    }));
  };

  return (
    <>
      <PageHeader title="Cele" description="Twoje cele kaloryczne i makroskładnikowe." />

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5">
        <Card>
          <CardHeader>
            <CardTitle>Cele dzienne</CardTitle>
            <CardDescription>Cele na ekranie Dzisiaj i w dzienniku.</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate();
              }}
            >
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5 col-span-2 sm:col-span-3">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="calGoal">Kalorie</Label>
                    <Button type="button" variant="ghost" size="sm" onClick={useTDEE}>
                      <Wand2 className="h-3.5 w-3.5" />
                      Użyj TDEE ({profileQ.data?.tdee ? `${formatNumber(profileQ.data.tdee, 0)} kcal` : "—"})
                    </Button>
                  </div>
                  <Input
                    id="calGoal"
                    type="number"
                    min="0"
                    value={form.calorieGoal}
                    onChange={(e) => setForm({ ...form, calorieGoal: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pGoal" style={{ color: "hsl(var(--macro-protein))" }}>
                    Białko (g)
                  </Label>
                  <Input
                    id="pGoal"
                    type="number"
                    min="0"
                    value={form.proteinGoal}
                    onChange={(e) => setForm({ ...form, proteinGoal: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="fGoal" style={{ color: "hsl(var(--macro-fat))" }}>
                    Tłuszcz (g)
                  </Label>
                  <Input
                    id="fGoal"
                    type="number"
                    min="0"
                    value={form.fatGoal}
                    onChange={(e) => setForm({ ...form, fatGoal: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cGoal" style={{ color: "hsl(var(--macro-carbs))" }}>
                    Węglow. (g)
                  </Label>
                  <Input
                    id="cGoal"
                    type="number"
                    min="0"
                    value={form.carbsGoal}
                    onChange={(e) => setForm({ ...form, carbsGoal: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="meals">Posiłki / dzień</Label>
                  <Input
                    id="meals"
                    type="number"
                    min="1"
                    max="10"
                    value={form.mealsPerDay}
                    onChange={(e) => setForm({ ...form, mealsPerDay: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5 col-span-2 sm:col-span-2">
                  <Label htmlFor="water">Cel nawodnienia (ml)</Label>
                  <Input
                    id="water"
                    type="number"
                    min="0"
                    step="100"
                    value={form.waterGoalMl}
                    onChange={(e) => setForm({ ...form, waterGoalMl: e.target.value })}
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-border">
                <p className="text-sm font-medium mb-1">Cel masy ciała</p>
                <p className="text-xs text-muted-foreground mb-3">Służy wyłącznie do wizualizacji postępu; aplikacja nie wylicza porad medycznych.</p>
                <div className="grid grid-cols-2 gap-3 mb-4">
                  <div className="space-y-1.5"><Label htmlFor="targetWeight">Docelowa waga (kg)</Label><Input id="targetWeight" type="number" min="1" step="0.1" value={form.targetWeightKg} onChange={(e) => setForm({ ...form, targetWeightKg: e.target.value })} /></div>
                  <div className="space-y-1.5"><Label htmlFor="targetRate">Planowana zmiana (kg/tydz.)</Label><Input id="targetRate" type="number" min="-2" max="2" step="0.1" value={form.targetWeeklyChangeKg} onChange={(e) => setForm({ ...form, targetWeeklyChangeKg: e.target.value })} /></div>
                </div>
              </div>

              <div className="pt-3 border-t border-border">
                <p className="text-sm font-medium mb-1">Budżet (zł)</p>
                <p className="text-xs text-muted-foreground mb-3">Limity wydatków na jedzenie. Po przekroczeniu pojawi się alert w dzienniku.</p>
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="budD">Dziennie</Label>
                    <Input
                      id="budD"
                      type="number"
                      min="0"
                      step="1"
                      value={form.budgetDaily}
                      onChange={(e) => setForm({ ...form, budgetDaily: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="budW">Tygodniowo</Label>
                    <Input
                      id="budW"
                      type="number"
                      min="0"
                      step="1"
                      value={form.budgetWeekly}
                      onChange={(e) => setForm({ ...form, budgetWeekly: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="budM">Miesięcznie</Label>
                    <Input
                      id="budM"
                      type="number"
                      min="0"
                      step="1"
                      value={form.budgetMonthly}
                      onChange={(e) => setForm({ ...form, budgetMonthly: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={save.isPending}>
                  <Save className="h-4 w-4" />
                  {save.isPending ? "Zapisywanie…" : "Zapisz cele"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <aside className="space-y-3">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Szybkie presety</CardTitle>
              <CardDescription>Automatyczne wypełnianie celów.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Białko</p>
              <div className="grid grid-cols-3 gap-1">
                <Button size="sm" variant="outline" onClick={() => usePerKg(1.6)}>
                  1.6 g/kg
                </Button>
                <Button size="sm" variant="outline" onClick={() => usePerKg(2.0)}>
                  2.0 g/kg
                </Button>
                <Button size="sm" variant="outline" onClick={() => usePerKg(2.4)}>
                  2.4 g/kg
                </Button>
              </div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide pt-2">
                Podział makro
              </p>
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={() => macroSplit({ p: 0.3, f: 0.3, c: 0.4 })}>
                Standard (30 / 30 / 40)
              </Button>
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={() => macroSplit({ p: 0.4, f: 0.3, c: 0.3 })}>
                Wysoko-białkowy (40 / 30 / 30)
              </Button>
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={() => macroSplit({ p: 0.25, f: 0.5, c: 0.25 })}>
                Keto (25 / 50 / 25)
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Aktualnie</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5 text-sm">
              <Row label="BMR" value={profileQ.data?.bmr} suffix=" kcal" />
              <Row label="TDEE" value={profileQ.data?.tdee} suffix=" kcal" />
              <Row label="Waga" value={profileQ.data?.weightKg} suffix=" kg" />
            </CardContent>
          </Card>
        </aside>
      </div>
    </>
  );
}

function Row({ label, value, suffix = "" }: { label: string; value: number | null | undefined; suffix?: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium tabular-nums">
        {value != null ? `${formatNumber(value, 1)}${suffix}` : "—"}
      </span>
    </div>
  );
}
