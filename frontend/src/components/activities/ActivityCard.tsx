import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, Dumbbell, Footprints, Pencil, Plus, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { activitiesApi, getErrorMessage, type ActivityInput, type ActivityLog } from "@/lib/api";
import { formatNumber } from "@/lib/utils";

export function formatPace(durationSeconds: number, distanceKm: number): string {
  if (!Number.isFinite(durationSeconds) || !Number.isFinite(distanceKm) || durationSeconds <= 0 || distanceKm <= 0) return "-";
  const seconds = Math.round(durationSeconds / distanceKm);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} min/km`;
}

function formatDuration(seconds: number) {
  return `${Math.floor(seconds / 60)} min${seconds % 60 ? ` ${seconds % 60} s` : ""}`;
}

export function ActivityCard({ date }: { date: string }) {
  const [dialog, setDialog] = useState<{ activity?: ActivityLog } | null>(null);
  const qc = useQueryClient();
  const { toast } = useToast();
  const activitiesQ = useQuery({ queryKey: ["activities", date], queryFn: () => activitiesApi.list(date) });
  const remove = useMutation({
    mutationFn: activitiesApi.remove,
    onSuccess: () => { qc.invalidateQueries({queryKey:["stats"]}); qc.invalidateQueries({ queryKey: ["activities"] }); },
    onError: (error) => toast({ title: "Nie udało się usunąć aktywności", description: getErrorMessage(error), variant: "destructive" }),
  });

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm"><Activity className="h-4 w-4 text-primary" />Aktywność</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {activitiesQ.isLoading ? <p className="text-sm text-muted-foreground">Wczytywanie aktywności...</p>
          : activitiesQ.isError ? <div role="alert" className="space-y-2 text-sm"><p>{getErrorMessage(activitiesQ.error)}</p><Button variant="outline" size="sm" onClick={() => activitiesQ.refetch()}>Spróbuj ponownie</Button></div>
          : !activitiesQ.data?.length ? <p className="text-sm text-muted-foreground">Brak aktywności tego dnia. Dodaj trening siłowy lub bieg.</p>
          : <ul className="space-y-2">{activitiesQ.data.map((item) => (
            <li key={item.id} className="flex items-center gap-2 rounded-md border border-border p-2">
              {item.type === "RUN" ? <Footprints className="h-4 w-4 shrink-0 text-primary" /> : <Dumbbell className="h-4 w-4 shrink-0 text-primary" />}
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">{item.type === "RUN" ? "Bieganie" : item.gymSplit === "UPPER" ? "Siłownia - góra" : item.gymSplit === "LOWER" ? "Siłownia - dół" : "Siłownia"}</p>
                <p className="text-xs text-muted-foreground">{formatDuration(item.durationSeconds)}{item.type === "RUN" && item.distanceKm ? ` · ${formatNumber(item.distanceKm, 2)} km` : ""}</p>
                {item.type === "RUN" && item.distanceKm && <p className="text-xs font-medium tabular-nums">{formatPace(item.durationSeconds, item.distanceKm)}</p>}
              </div>
              <Button size="icon" variant="ghost" aria-label={`Edytuj ${item.type === "RUN" ? "bieg" : "trening siłowy"}`} onClick={() => setDialog({ activity: item })}><Pencil className="h-3.5 w-3.5" /></Button>
              <Button size="icon" variant="ghost" aria-label="Usuń aktywność" disabled={remove.isPending} onClick={() => { if (confirm("Usunąć tę aktywność?")) remove.mutate(item.id); }}><Trash2 className="h-3.5 w-3.5" /></Button>
            </li>
          ))}</ul>}
        <Button size="sm" variant="outline" className="w-full" onClick={() => setDialog({})}><Plus className="h-4 w-4" />Dodaj aktywność</Button>
      </CardContent>
      {dialog && <ActivityDialog date={date} activity={dialog.activity} onClose={() => setDialog(null)} />}
    </Card>
  );
}

function ActivityDialog({ date, activity, onClose }: { date: string; activity?: ActivityLog; onClose: () => void }) {
  const [type, setType] = useState<ActivityInput["type"]>(activity?.type ?? "GYM");
  const [gymSplit, setGymSplit] = useState<"" | "UPPER" | "LOWER">(activity?.gymSplit ?? "");
  const [day, setDay] = useState(activity?.date.slice(0, 10) ?? date);
  const [minutes, setMinutes] = useState(activity ? String(Math.floor(activity.durationSeconds / 60)) : "");
  const [seconds, setSeconds] = useState(String((activity?.durationSeconds ?? 0) % 60));
  const [distance, setDistance] = useState(activity?.distanceKm ? String(activity.distanceKm) : "");
  const qc = useQueryClient();
  const { toast } = useToast();
  const durationSeconds = Number(minutes) * 60 + Number(seconds);
  const distanceKm = Number(distance.replace(",", "."));
  const valid = Boolean(day) && minutes.trim() !== "" && Number.isInteger(Number(minutes)) && Number(minutes) >= 0
    && Number.isInteger(Number(seconds)) && Number(seconds) >= 0 && Number(seconds) < 60
    && durationSeconds > 0 && durationSeconds <= 604800
    && (type !== "RUN" || (Number.isFinite(distanceKm) && distanceKm > 0 && distanceKm <= 10000));
  const save = useMutation({
    mutationFn: () => {
      const data: ActivityInput = { date: day, type, durationSeconds, gymSplit: type === "GYM" ? gymSplit || null : null, distanceKm: type === "RUN" ? distanceKm : null };
      return activity ? activitiesApi.update(activity.id, data) : activitiesApi.create(data);
    },
    onSuccess: () => { qc.invalidateQueries({queryKey:["stats"]}); qc.invalidateQueries({ queryKey: ["activities"] }); onClose(); },
    onError: (error) => toast({ title: "Nie udało się zapisać aktywności", description: getErrorMessage(error), variant: "destructive" }),
  });
  return <Dialog open onOpenChange={(open) => { if (!open && !save.isPending) onClose(); }}>
    <DialogContent>
      <DialogHeader><DialogTitle>{activity ? "Edytuj aktywność" : "Dodaj aktywność"}</DialogTitle><DialogDescription>Zapisz czas treningu. Dla biegu podaj też dystans, aby obliczyć tempo.</DialogDescription></DialogHeader>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (valid && !save.isPending) save.mutate(); }}>
        <div className="space-y-1.5"><Label htmlFor="activity-type">Rodzaj aktywności</Label><select id="activity-type" value={type} onChange={(e) => setType(e.target.value as ActivityInput["type"])} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="GYM">Siłownia</option><option value="RUN">Bieganie</option></select></div>
        {type === "GYM" && <div className="space-y-1.5">
          <Label htmlFor="activity-gym-split">Partia treningu</Label>
          <select id="activity-gym-split" value={gymSplit} onChange={(e) => setGymSplit(e.target.value as typeof gymSplit)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
            <option value="">Bez podziału</option><option value="UPPER">Góra</option><option value="LOWER">Dół</option>
          </select>
        </div>}
        <div className="space-y-1.5"><Label htmlFor="activity-date">Data treningu</Label><Input id="activity-date" type="date" required value={day} onChange={(e) => setDay(e.target.value)} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5"><Label htmlFor="activity-minutes">Czas (minuty)</Label><Input id="activity-minutes" type="number" min="0" max="10080" step="1" required value={minutes} onChange={(e) => setMinutes(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="activity-seconds">Sekundy</Label><Input id="activity-seconds" type="number" min="0" max="59" step="1" value={seconds} onChange={(e) => setSeconds(e.target.value)} /></div>
        </div>
        {type === "RUN" && <>
          <div className="space-y-1.5"><Label htmlFor="activity-distance">Dystans (km)</Label><Input id="activity-distance" inputMode="decimal" required placeholder="np. 5,2" value={distance} onChange={(e) => setDistance(e.target.value)} /></div>
          <p aria-live="polite" className="rounded-md bg-muted p-3 text-sm">Tempo: <strong>{formatPace(durationSeconds, distanceKm)}</strong></p>
        </>}
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" disabled={save.isPending} onClick={onClose}>Anuluj</Button><Button type="submit" disabled={!valid || save.isPending}>{save.isPending ? "Zapisuję..." : "Zapisz aktywność"}</Button></div>
      </form>
    </DialogContent>
  </Dialog>;
}
