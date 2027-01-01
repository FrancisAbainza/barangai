"use client";

import { useEffect, useState } from "react";
import { useUser } from "@clerk/nextjs";
import { CalendarDays } from "lucide-react";
import HeroSky, { type SkyBird, type SkyCloud } from "@/components/landing/hero-sky";
import HeroSkyline from "@/components/landing/hero-skyline";
import styles from "@/components/landing/hero-animations.module.css";

interface WelcomeBannerProps {
  description?: string;
}

// The left of each sky stays dark enough for the white text on it.
const skies = {
  morning: "linear-gradient(100deg, #1d3f80 20%, #3f6fb8 60%, #e0a184)",
  afternoon: "linear-gradient(100deg, #1c4690 20%, #3b7cc9 65%, #6fb0e6)",
  evening: "linear-gradient(100deg, #0f1c3d 20%, #1f2f66 65%, #4a3f7d)",
};

const birds: SkyBird[] = [
  { top: "10%", width: 24, duration: 34, delay: -19, flaps: 4, flight: 4.6 },
  { top: "18%", width: 18, duration: 34, delay: -17.6, flaps: 5, flight: 5.3 },
  { top: "28%", width: 20, duration: 42, delay: -14, flaps: 3, flight: 4.1 },
];

// For phones, where they fly in the gap between the text and the town. The last is half a flight
// behind, so the sky is rarely empty.
const phoneBirds: SkyBird[] = [
  { top: "0%", width: 22, duration: 26, delay: -17, flaps: 4, flight: 4.6 },
  { top: "35%", width: 17, duration: 26, delay: -15.2, flaps: 5, flight: 5.3 },
  { top: "15%", width: 19, duration: 26, delay: -4, flaps: 3, flight: 4.1 },
];

const clouds: SkyCloud[] = [
  { top: "12%", width: 120, duration: 80, delay: -30 },
  { top: "34%", width: 90, duration: 100, delay: -75 },
];

// As [left %, top %, size in pixels].
const stars = [
  [8, 20, 2],
  [17, 46, 1.5],
  [26, 14, 2],
  [37, 34, 1.5],
  [45, 12, 2.5],
  [56, 28, 1.5],
  [63, 9, 2],
  [71, 40, 1.5],
  [93, 14, 2],
  [97, 38, 1.5],
];

// In Philippine time, since the server, which renders the banner first, is in another time zone.
function getTimeOfDay(now: Date): keyof typeof skies {
  const hour = Number(now.toLocaleString("en-US", { timeZone: "Asia/Manila", hour: "numeric", hourCycle: "h23" }));
  if (hour >= 5 && hour < 12) return "morning";
  return hour >= 12 && hour < 18 ? "afternoon" : "evening";
}

function NightSky() {
  return (
    <>
      {stars.map(([left, top, size]) => (
        <span
          key={left}
          className={`absolute rounded-full bg-white ${styles.star}`}
          style={{ left: `${left}%`, top: `${top}%`, width: size, height: size, animationDelay: `${-(left % 7)}s` }}
        />
      ))}
      <svg viewBox="0 0 24 24" className="absolute top-4 right-[12%] size-9 fill-yellow-100">
        <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" />
      </svg>
    </>
  );
}

// The top of the portal's home page: a greeting over the landing page's town, whose sky follows the
// time of day.
export default function WelcomeBanner({
  description = "Track your requests, stay updated with the latest news, and access barangay services all in one place.",
}: WelcomeBannerProps) {
  const { user, isLoaded } = useUser();
  const [now, setNow] = useState(() => new Date());

  // Keeps the greeting and date right on a page that's left open.
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(interval);
  }, []);

  const timeOfDay = getTimeOfDay(now);
  const today = now.toLocaleDateString("en-US", {
    timeZone: "Asia/Manila",
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="relative overflow-hidden rounded-xl text-white shadow-sm" style={{ background: skies[timeOfDay] }}>
      {/* Beside the text, fading out toward it. On phones, the town is below the text instead. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-0 w-full sm:w-3/5 sm:mask-[linear-gradient(to_right,transparent,black_35%)]"
      >
        {timeOfDay === "evening" && <NightSky />}
        <div className="max-sm:hidden">
          <HeroSky birds={birds} clouds={clouds} cloudClassName="fill-white/15" />
        </div>
        <div className="absolute inset-x-0 bottom-18 h-9 sm:hidden">
          <HeroSky birds={phoneBirds} clouds={[]} />
        </div>
        <HeroSkyline className="h-26 sm:h-38 2xl:h-38" />
      </div>
      <div className="relative flex flex-col justify-center p-6 pb-30 sm:min-h-48 sm:w-3/5 sm:p-8">
        <p className="flex items-center gap-2 text-[0.8125rem] font-bold tracking-widest text-yellow-400 uppercase">
          <CalendarDays aria-hidden className="size-4 shrink-0" />
          {today}
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-balance sm:text-3xl">
          {`Good ${timeOfDay}${isLoaded && user?.firstName ? `, ${user.firstName}` : ""}!`}
        </h1>
        <p className="mt-2 max-w-md text-sm text-pretty text-white/85">{description}</p>
      </div>
    </div>
  );
}
