import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { profileApi, getErrorMessage } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { formatNumber } from "@/lib/utils";

const ACTIVITY_OPTIONS = [
  { value: "SEDENTARY", label: "Siedzący tryb życia (×1.2)" },
  { value: "LIGHT", label: "Lekka aktywność, 1-3 dni/tydz. (×1.375)" },
  { value: "MODERATE", label: "Umiarkowana, 3-5 dni/tydz. (×1.55)" },
  { value: "ACTIVE", label: "Aktywny, 6-7 dni/tydz. (×1.725)" },
  { value: "VERY_ACTIVE", label: "Bardzo aktywny, sportowiec (×1.9)" },
] as const;

export function ProfilePage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const profileQ = useQuery({ queryKey: ["profile"], queryFn: profileApi.get });

  const [form, setForm] = useState({
    name: "",
    sex: "" as "MALE" | "FEMALE" | "",
    birthDate: "",
    heightCm: "",
    weightKg: "",
    activityLevel: "" as typeof ACTIVITY_OPTIONS[number]["value"] | "",
  });

  useEffect(() => {
    if (!profileQ.data) return;
    const p = profileQ.data;
    setForm({
      name: p.name ?? "",
      sex: (p.sex ?? "") as any,
      birthDate: p.birthDate ? p.birthDate.slice(0, 10) : "",
      heightCm: p.heightCm != null ? String(p.heightCm) : "",
      weightKg: p.weightKg != null ? String(p.weightKg) : "",
      activityLevel: (p.activityLevel ?? "") as any,
    });
  }, [profileQ.data]);

  const save = useMutation({
    mutationFn: () =>
      profileApi.update({
        name: form.name || null,
        sex: form.sex || null,
        birthDate: form.birthDate ? new Date(form.birthDate).toISOString() : null,
        heightCm: form.heightCm ? Number(form.heightCm) : null,
        weightKg: form.weightKg ? Number(form.weightKg) : null,
        activityLevel: form.activityLevel || null,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["profile"] });
      toast({ title: "Zapisano profil" });
    },
    onError: (err) => toast({ title: "Błąd", description: getErrorMessage(err), variant: "destructive" }),
  });

  return (
    <>
      <PageHeader title="Profil" description="Dane wpływające na kalkulację BMR i TDEE." />
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5">
        <Card>
          <CardHeader>
            <CardTitle>Dane osobowe</CardTitle>
            <CardDescription>Imię, płeć, data urodzenia, wzrost i waga.</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="grid grid-cols-1 sm:grid-cols-2 gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate();
              }}
            >
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="name">Imię</Label>
                <Input id="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sex">Płeć</Label>
                <select
                  id="sex"
                  value={form.sex}
                  onChange={(e) => setForm({ ...form, sex: e.target.value as any })}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">—</option>
                  <option value="MALE">Mężczyzna</option>
                  <option value="FEMALE">Kobieta</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="birth">Data urodzenia</Label>
                <Input
                  id="birth"
                  type="date"
                  value={form.birthDate}
                  onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="height">Wzrost (cm)</Label>
                <Input
                  id="height"
                  type="number"
                  min="50"
                  max="250"
                  value={form.heightCm}
                  onChange={(e) => setForm({ ...form, heightCm: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="weight">Waga (kg)</Label>
                <Input
                  id="weight"
                  type="number"
                  min="20"
                  max="300"
                  step="0.1"
                  value={form.weightKg}
                  onChange={(e) => setForm({ ...form, weightKg: e.target.value })}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="activity">Aktywność</Label>
                <select
                  id="activity"
                  value={form.activityLevel}
                  onChange={(e) => setForm({ ...form, activityLevel: e.target.value as any })}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">—</option>
                  {ACTIVITY_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2 flex justify-end">
                <Button type="submit" disabled={save.isPending}>
                  <Save className="h-4 w-4" />
                  {save.isPending ? "Zapisywanie…" : "Zapisz profil"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <aside className="space-y-3">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Kalkulator BMR/TDEE</CardTitle>
              <CardDescription>Mifflin-St Jeor</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Metric label="BMR" value={profileQ.data?.bmr} suffix=" kcal" />
              <Metric label="TDEE" value={profileQ.data?.tdee} suffix=" kcal" />
              <p className="text-xs text-muted-foreground">
                BMR — podstawowa przemiana materii. TDEE — całkowite zapotrzebowanie z uwzględnieniem aktywności.
                Ustaw cele w zakładce „Cele”.
              </p>
            </CardContent>
          </Card>
        </aside>
      </div>
    </>
  );
}

function Metric({ label, value, suffix = "" }: { label: string; value: number | null | undefined; suffix?: string }) {
  return (
    <div className="flex items-baseline justify-between">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-2xl font-bold tabular-nums">
        {value != null ? formatNumber(value, 0) : "—"}
        {value != null && <span className="text-sm font-normal text-muted-foreground">{suffix}</span>}
      </span>
    </div>
  );
}
