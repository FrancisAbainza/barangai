import { ChevronDown, Clock, Footprints, SquareCheck, Wallet } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { Guide, GuideRequirements, GuideStep } from "@/lib/pages/how-to";

export function StepList({ steps }: { steps: GuideStep[] }) {
  return (
    <ol>
      {steps.map(({ title, detail }, index) => (
        <li key={title} className="group/step relative flex gap-4 pb-6 last:pb-0">
          {/* The line down to the next step's number */}
          <span aria-hidden className="absolute top-8 bottom-0 left-4 w-px bg-primary/25 group-last/step:hidden" />
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
            {index + 1}
          </span>
          <div className="min-w-0 pt-1">
            <p className="font-semibold">{title}</p>
            {detail && <p className="mt-0.5 text-sm text-muted-foreground">{detail}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function WalkInLabel() {
  return (
    <p className="flex w-fit items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary dark:text-foreground">
      <Footprints className="size-4" />
      Walk-in steps
    </p>
  );
}

// Looks like a checklist slip to take along to the barangay hall.
export function RequirementsSlip({ requirements }: { requirements: GuideRequirements[] }) {
  return (
    <div className="h-fit space-y-4 rounded-lg border-2 border-dashed border-primary/30 bg-primary/5 p-5">
      <p className="font-bold">What to bring</p>
      {requirements.map(({ label, items }) => (
        <div key={items.join()}>
          {label && <p className="mb-2 text-sm font-medium text-muted-foreground">{label}</p>}
          <ul className="space-y-2">
            {items.map((item) => (
              <li key={item} className="flex gap-2 text-sm">
                <SquareCheck className="mt-0.5 size-4 shrink-0 text-primary" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

// <details> keeps the page free of client code.
export function GuideAccordion({ guides }: { guides: Guide[] }) {
  return (
    <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      {guides.map(({ icon: Icon, title, description, fee, time, requirements, steps, onlineHref }) => (
        <details key={title} className="group">
          <summary className="flex cursor-pointer list-none items-center gap-4 p-5 outline-none transition-colors hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary transition-colors group-open:bg-primary group-open:text-primary-foreground">
              <Icon className="size-5" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-2 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
              <span>
                <span className="block font-semibold sm:text-lg">{title}</span>
                <span className="block text-sm text-muted-foreground">{description}</span>
              </span>
              <span className="flex shrink-0 flex-wrap gap-x-4 gap-y-1 text-sm font-medium">
                <span className="flex items-center gap-1.5">
                  <Wallet aria-label="Fee" className="size-4 text-primary" />
                  {fee}
                </span>
                <span className="flex items-center gap-1.5">
                  <Clock aria-label="Processing time" className="size-4 text-primary" />
                  {time}
                </span>
              </span>
            </span>
            <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
          </summary>
          <div className="grid gap-6 px-5 pt-2 pb-6 md:grid-cols-[3fr_2fr] md:gap-8">
            <div className="space-y-6">
              <WalkInLabel />
              <StepList steps={steps} />
              {onlineHref && (
                <Button asChild>
                  <Link href={onlineHref}>Request online instead</Link>
                </Button>
              )}
            </div>
            <RequirementsSlip requirements={requirements} />
          </div>
        </details>
      ))}
    </div>
  );
}
