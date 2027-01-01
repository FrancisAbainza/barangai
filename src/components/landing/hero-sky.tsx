import { cn } from "@/lib/utils";
import styles from "./hero-animations.module.css";

// The birds and clouds that cross the landing page's hero, behind its text and the seal, and the
// portal's welcome banner, which has its own, smaller ones.
// Each starts partway through its flight (a negative delay), so the sky is never empty at first.
// Durations and delays are in seconds.

export type SkyBird = {
  top: string;
  width: number;
  duration: number;
  delay: number;
  flaps: number;
  flight: number;
};

export type SkyCloud = { top: string; width: number; duration: number; delay: number };

// The first two fly near the top, and the other three above the town. Each flaps a few times, then
// glides, and "flight" is how long that takes.
const heroBirds: SkyBird[] = [
  { top: "1%", width: 30, duration: 48, delay: -30, flaps: 4, flight: 4.6 },
  { top: "3.5%", width: 23, duration: 48, delay: -28.6, flaps: 5, flight: 5.3 },
  { top: "71%", width: 36, duration: 38, delay: -14, flaps: 4, flight: 5 },
  { top: "75%", width: 28, duration: 38, delay: -12.4, flaps: 5, flight: 5.6 },
  { top: "68%", width: 25, duration: 38, delay: -11.6, flaps: 3, flight: 4.1 },
];

const heroClouds: SkyCloud[] = [
  { top: "6%", width: 220, duration: 110, delay: -20 },
  { top: "22%", width: 160, duration: 140, delay: -95 },
  { top: "40%", width: 180, duration: 125, delay: -65 },
];

const birdBody = "M11 -1.2Q8.5 -2.8 5 -1.9L-5 -.3L-12 .3L-11 1.3L-12 2.6L-4 1.5Q4 1.4 8 -.2Z";

// The bird's wings in each pose, seen at an angle: the near one reaches back, and the far one
// forward. Every pose has the same points, so one can turn into the next. The tips trail behind the
// rest of the wing: still up as it comes down, and hanging as it goes back up.
type Pose = "glide" | "up" | "comingDown" | "down" | "goingUp";

const nearWing: Record<Pose, string> = {
  glide: "M4 -1.5Q0 -5 -5 -6Q-11 -8 -18 -7Q-12 -4 -9 -3Q-6 -1 -3 .5Z",
  up: "M4 -1.5Q1 -6 -3 -9Q-7 -13 -14 -15Q-9 -10 -7 -6Q-5 -2 -3 .5Z",
  comingDown: "M4 -1.5Q-1 -3 -5 -2Q-11 -3 -17 -7Q-12 -1 -9 1Q-6 2 -3 .5Z",
  down: "M4 -1.5Q2 4 -1 7Q-4 11 -10 15Q-8 9 -6 6Q-5 3 -3 .5Z",
  goingUp: "M4 -1.5Q1 -5 -4 -6Q-9 -6 -13 0Q-9 -2 -7 -2Q-5 -1 -3 .5Z",
};

const farWing: Record<Pose, string> = {
  glide: "M5 -1.5Q7 -5 8 -8Q10 -12 11 -15Q6 -11 4 -7Q1 -4 -1 -1Z",
  up: "M5 -1.5Q6 -7 5 -10Q5 -14 3 -18Q1 -13 0 -9Q-1 -4 -1 -1Z",
  comingDown: "M5 -1.5Q8 -4 9 -5Q12 -8 13 -12Q8 -9 5 -6Q2 -3 -1 -1Z",
  down: "M5 -1.5Q8 -1 10 1Q12 4 12 8Q8 4 6 2Q3 1 -1 -1Z",
  goingUp: "M5 -1.5Q7 -6 10 -7Q14 -7 16 -3Q12 -5 9 -4Q4 -2 -1 -1Z",
};

// The share of each flight spent flapping. The rest is the glide.
const FLAPPING = 0.6;

function Bird({ width, flaps, flight }: { width: number; flaps: number; flight: number }) {
  const strokes = Array.from({ length: flaps }, (): Pose[] => ["up", "comingDown", "down", "goingUp"]).flat();
  const poses: Pose[] = ["glide", ...strokes, "glide", "glide"];
  const times = [...poses.slice(1).map((_, index) => (index / (strokes.length + 1)) * FLAPPING), 1];
  const timing = { dur: `${flight}s`, repeatCount: "indefinite" };
  return (
    <svg viewBox="-20 -18 40 36" width={width} className="block overflow-visible fill-white">
      {/* Faded as a whole, so the overlapping wings don't show through each other. */}
      <g opacity={0.8}>
        {/* Climbs while flapping and sinks while gliding. */}
        <animateTransform
          attributeName="transform"
          type="translate"
          values="0 5;0 -5;0 5"
          keyTimes={`0;${FLAPPING};1`}
          calcMode="spline"
          keySplines=".4 0 .6 1;.4 0 .6 1"
          {...timing}
        />
        <path d={birdBody} />
        {[farWing, nearWing].map((wing) => (
          <path key={wing.glide} d={wing.glide}>
            <animate
              attributeName="d"
              values={poses.map((pose) => wing[pose]).join(";")}
              keyTimes={times.map((time) => time.toFixed(4)).join(";")}
              {...timing}
            />
          </path>
        ))}
      </g>
    </svg>
  );
}

interface HeroSkyProps {
  birds?: SkyBird[];
  clouds?: SkyCloud[];
  cloudClassName?: string;
}

export default function HeroSky({
  birds = heroBirds,
  clouds = heroClouds,
  cloudClassName = "fill-white/7",
}: HeroSkyProps) {
  return (
    // A container, since the flights are as long as its width.
    <div aria-hidden className="@container pointer-events-none absolute inset-0">
      {clouds.map(({ top, width, duration, delay }) => (
        <div key={top} className={styles.fly} style={{ top, animationDuration: `${duration}s`, animationDelay: `${delay}s` }}>
          <svg viewBox="0 0 200 60" width={width} className={cn("block overflow-visible", cloudClassName)}>
            <path d="M30 60a22 22 0 0 1 4-43 36 36 0 0 1 66-4 28 28 0 0 1 46 14 17 17 0 0 1 24 33Z" />
          </svg>
        </div>
      ))}
      {birds.map(({ top, duration, delay, ...bird }) => (
        <div key={top} className={styles.fly} style={{ top, animationDuration: `${duration}s`, animationDelay: `${delay}s` }}>
          <Bird {...bird} />
        </div>
      ))}
    </div>
  );
}
