"use client";

import { useRef } from "react";
import { motion, useInView, useReducedMotion } from "motion/react";
import { RevealGroup, RevealItem } from "@/components/landing/animations";
import SectionIntro from "@/components/landing/section-intro";
import { cn } from "@/lib/utils";

const steps = [
  {
    title: "Create an account",
    description: "Register with the email the barangay has on record for you.",
  },
  {
    title: "Verify your identity",
    description:
      "Enter your name and upload a valid ID. They're checked against the barangay's registry of residents (RBIM).",
  },
  {
    title: "Use the services",
    description: "Request documents, report complaints and book the court online.",
  },
];

// One loop: each step lights up, then the line to the next one fills. Once the last step is lit,
// everything stays lit for a moment, then fades and starts again. Times are fractions of the loop.
const LOOP_SECONDS = 7;
const STEP_INTERVAL = 0.32;
const LIGHT_UP = 0.05;
const FADE_START = 0.92;

const loop = (times: number[]) => ({ duration: LOOP_SECONDS, times, ease: "easeInOut" as const, repeat: Infinity });

type Playback = "playing" | "waiting" | "still";

function StepNumber({ index, playback }: { index: number; playback: Playback }) {
  const start = index * STEP_INTERVAL;
  const lit = start + LIGHT_UP;
  const isPlaying = playback === "playing";

  return (
    <motion.span
      aria-hidden
      className="relative flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/15 text-2xl font-bold text-primary-deep lg:size-16"
      animate={{ scale: isPlaying ? [1, 1, 1.15, 1, 1] : 1 }}
      transition={isPlaying ? loop([0, start, lit, lit + LIGHT_UP, 1]) : { duration: 0 }}
    >
      <motion.span
        className="absolute inset-0 bg-yellow-400"
        initial={{ opacity: 0 }}
        animate={{ opacity: isPlaying ? [0, 0, 1, 1, 0] : playback === "still" ? 1 : 0 }}
        transition={isPlaying ? loop([0, start, lit, FADE_START, 1]) : { duration: 0 }}
      />
      <span className="relative">{index + 1}</span>
    </motion.span>
  );
}

// The dotted line from one step to the next, with yellow dots uncovered over the pale ones.
function StepLine({
  index,
  playback,
  direction,
  className,
}: {
  index: number;
  playback: Playback;
  direction: "across" | "down";
  className: string;
}) {
  const start = index * STEP_INTERVAL + LIGHT_UP;
  const end = (index + 1) * STEP_INTERVAL;
  const isPlaying = playback === "playing";
  const empty = direction === "across" ? "inset(0% 100% 0% 0%)" : "inset(0% 0% 100% 0%)";
  const full = "inset(0% 0% 0% 0%)";
  // "round" fits whole dots to the line's length, so none is cut off at the end.
  const dots = cn(
    "absolute inset-0 bg-[radial-gradient(circle,currentColor_3.5px,transparent_4px)] bg-repeat-round",
    direction === "across" ? "bg-size-[22px_10px]" : "bg-size-[10px_16px]",
  );

  return (
    <span aria-hidden className={cn("absolute", className)}>
      <span className={cn(dots, "text-primary/20")} />
      <motion.span
        className={cn(dots, "text-yellow-400")}
        initial={{ clipPath: empty, opacity: 1 }}
        animate={
          isPlaying
            ? { clipPath: [empty, empty, full, full], opacity: [1, 1, 1, 0] }
            : { clipPath: playback === "still" ? full : empty, opacity: 1 }
        }
        transition={
          isPlaying
            ? { clipPath: loop([0, start, end, 1]), opacity: loop([0, end, FADE_START, 1]) }
            : { duration: 0 }
        }
      />
    </span>
  );
}

// How a new resident gets into the portal, which stays closed until their identity is verified.
export default function GetStarted() {
  const listRef = useRef<HTMLOListElement>(null);
  const isInView = useInView(listRef, { amount: 0.3 });
  const prefersReducedMotion = useReducedMotion();
  // Starts from step 1 each time it scrolls into view. With reduced motion, everything is simply lit.
  const playback: Playback = prefersReducedMotion ? "still" : isInView ? "playing" : "waiting";

  return (
    <div className="flex flex-col gap-10 lg:gap-14">
      <SectionIntro
        eyebrow="Get started"
        title="Three Steps to Use the Portal"
        className="lg:items-center lg:text-center"
      />

      <RevealGroup stagger={0.15}>
        <ol ref={listRef} className="grid gap-10 lg:grid-cols-3 lg:gap-0">
          {steps.map(({ title, description }, index) => (
            <li key={title} className="relative">
              {index < steps.length - 1 && (
                <>
                  <StepLine
                    index={index}
                    playback={playback}
                    direction="down"
                    className="top-16 -bottom-8 left-7 w-2.5 -translate-x-1/2 lg:hidden"
                  />
                  <StepLine
                    index={index}
                    playback={playback}
                    direction="across"
                    className="top-8 left-[calc(50%+3.5rem)] hidden h-2.5 w-[calc(100%-7rem)] -translate-y-1/2 lg:block"
                  />
                </>
              )}
              <RevealItem className="flex gap-4.5 lg:flex-col lg:items-center lg:gap-6 lg:px-8 lg:text-center">
                <StepNumber index={index} playback={playback} />
                <div className="flex min-w-0 flex-col gap-1.5 lg:max-w-88 lg:gap-2.5">
                  <h3 className="text-[1.375rem] leading-tight font-bold">{title}</h3>
                  <p className="text-[1.0625rem] leading-relaxed text-pretty text-foreground/70">{description}</p>
                </div>
              </RevealItem>
            </li>
          ))}
        </ol>
      </RevealGroup>
    </div>
  );
}
