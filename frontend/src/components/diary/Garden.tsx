import { useEffect, useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { MoonStar, Sprout, Sun, Sunrise, Sunset } from "lucide-react";
import { statsApi } from "@/lib/api";
import { cn, formatDateHuman, shiftDay, shortDate } from "@/lib/utils";

export function Sky() {
  const [hour, setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    const interval = setInterval(() => setHour(new Date().getHours()), 60000);
    return () => clearInterval(interval);
  }, []);
  const night = hour < 5 || hour >= 21;
  const evening = hour >= 17 || night;
  const Icon = night ? MoonStar : evening ? Sunset : hour < 10 ? Sunrise : Sun;
  return <><Icon aria-hidden className={cn("sky", night ? "night" : evening && "sunset")} />{evening ? "Dobry wieczór" : "Dzień dobry"}</>;
}

function Plant({ meals }: { meals: number }) {
  const id = useId();
  return (<svg className="sprout" viewBox="0 0 180 170" aria-hidden="true">
<defs>
<linearGradient id={id + "pot"}><stop stopColor="#899e91"/><stop offset=".18" stopColor="#e0e9ce"/><stop offset=".56" stopColor="#b9cbb4"/><stop offset="1" stopColor="#637c70"/></linearGradient>
<linearGradient id={id + "green"} x2="1" y2=".6"><stop stopColor="#dfff86"/><stop offset=".42" stopColor="#a9e85e"/><stop offset="1" stopColor="#388151"/></linearGradient>
<linearGradient id={id + "teal"} x2=".8" y2="1"><stop stopColor="#acf68d"/><stop offset="1" stopColor="#217853"/></linearGradient>
<g id={id + "leaf"}><path d="M0 0Q-5-40-57-40Q-52 2 0 0" fill={"url(#" + id + "green)"}/><path d="M0 0Q-15-6-57-40Q-53 1 0 0" fill="#115838" opacity=".23"/><path d="M0 0Q-25-15-43-30" stroke="#ebffba" opacity=".62" strokeWidth="1.2" fill="none"/></g>
<g id={id + "low"}><path d="M0 0Q-15-32-53-16Q-36 11 0 0" fill={"url(#" + id + "teal)"}/><path d="M0 0Q-19-10-42-14" stroke="#cbffac" strokeWidth="1.2" opacity=".55" fill="none"/></g>
</defs>
<ellipse cx="92" cy="156" rx="45" ry="5" fill="#0c140e" opacity=".48"/>
<path d="M56 108H124L118 147Q117 157 90 157T62 147Z" fill={"url(#" + id + "pot)"}/>
<ellipse cx="90" cy="108" rx="34" ry="6" fill="#d0dfc7"/>
<ellipse cx="90" cy="109" rx="30" ry="4" fill="#493529"/>
<g className="tree"><path d="M90 110Q90 100 89 92" fill="none" stroke="#89c565" strokeWidth="4"/>
<g className={cn("leaves", meals < 1 && "closed")}><path d="M90 110Q86 91 90 77" stroke="#80b353" fill="none" strokeWidth="4"/><use href={"#" + id + "low"} transform="translate(89 98) rotate(7)"/><use href={"#" + id + "leaf"} transform="translate(89 86) scale(-.86 .9)"/></g>
<g className={cn("leaves", meals < 2 && "closed")}><path d="M89 88Q93 70 88 53" stroke="#96d261" fill="none" strokeWidth="3.5"/><use href={"#" + id + "leaf"} transform="translate(90 76) rotate(3)"/><use href={"#" + id + "low"} transform="translate(90 62) scale(-.8 .8) rotate(12)"/></g>
<g className={cn("leaves", meals < 3 && "closed")}><path d="M88 58L90 38" stroke="#bce16b" fill="none" strokeWidth="3"/><use href={"#" + id + "leaf"} transform="translate(88 56) scale(.62 .72) rotate(16)"/><use href={"#" + id + "leaf"} transform="translate(89 46) scale(-.75 .75) rotate(7)"/></g>
</g>
</svg>);
}

export function Garden({ today, meals }: { today: string; meals: number }) {
  const { data } = useQuery({ queryKey: ["stats", "activity", today], queryFn: statsApi.activity });
  const awards=useQuery({queryKey:["stats","insights",today],queryFn:statsApi.insights});
  if (!data) return null;
  const weeks = Array.from({ length: 14 }, (_, week) => {
    const dates = Array.from({ length: 7 }, (_, day) => shiftDay(data.from, week * 7 + day));
    return dates.filter(date => date <= data.to);
  });
  const active = Object.keys(data.counts).length;
  return (
    <section className="food-card garden mt-5">
      <div className="plant-panel">
        <div>
          <h2 className="flex items-center gap-2 font-bold"><Sprout size={19} className="text-primary" /> Roślina dnia</h2>
          <p className="mt-2 text-sm">Posiłki dzisiaj: <b>{meals}</b></p>
          <p className="mt-1 text-xs text-muted-foreground">Każdy z pierwszych trzech posiłków daje parę liści.</p>
        </div>
        <Plant meals={meals} />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="font-bold">Mój ogród <span className="ml-1 text-xs font-medium text-muted-foreground">Dni z wpisami: {active}</span></h2>
        <div className="weeks">
          {weeks.map(dates => {
            const days = dates.filter(date => data.counts[date]).length;
            return <div key={dates[0]} className="week-growth">
              <span title={"Dni z wpisami: " + days}><Sprout size={18} style={{ transform: "scale(" + (0.45 + days / 13) + ")", opacity: days ? 1 : 0.15 }} /></span>
              {dates.map(date => {
                const count = data.counts[date] ?? 0;
                const label = formatDateHuman(date) + ", posiłki: " + count;
                return <Link key={date} to={"/diary?date=" + date} title={label} aria-label={label}
                  className={cn(date === today && "ring-1 ring-primary ring-offset-1 ring-offset-card")}
                  style={{ backgroundColor: count ? "hsl(var(--primary) / " + Math.min(1, 0.14 + count * 0.14) + ")" : undefined }} />;
              })}
            </div>;
          })}
        </div>
        {awards.data && <div className="mt-3 flex flex-wrap gap-2">
          {([["Własny przepis",awards.data.recipes,1],["Dni z wpisami",awards.data.activeDays,30],["Różne dania",awards.data.uniqueMeals,20]] as const).map(([label,n,goal])=>
            <span key={label} className={cn("rounded-lg px-2 py-1 text-xs font-semibold",n>=goal?"bg-primary/10 text-primary":"bg-muted text-muted-foreground")}>{n>=goal?"🏆 ":""}{label} · {Math.min(n,goal)}/{goal}</span>)}
        </div>}
        <div className="mt-2 flex justify-between gap-2 text-center text-[11px] text-muted-foreground">
          <span>{shortDate(data.from)}</span><span>Kolor według liczby posiłków</span><span>{shortDate(data.to)}</span>
        </div>
      </div>
    </section>
  );
}
