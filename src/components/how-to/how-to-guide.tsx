import { HandHeart, HeartHandshake, Megaphone, Phone, ShieldCheck, type LucideIcon } from "lucide-react";
import { getBarangaySettings } from "@/actions/settings";
import GoldTrim from "@/components/about-us/gold-trim";
import SectionHeading from "@/components/about-us/section-heading";
import { GuideAccordion, RequirementsSlip, StepList, WalkInLabel } from "@/components/how-to/guide-parts";
import { Button } from "@/components/ui/button";
import { barangayName } from "@/lib/barangay-data";
import {
  AYUDA_NOTES,
  AYUDA_REQUIREMENTS,
  AYUDA_STEPS,
  BPO_STEPS,
  DOCUMENT_GUIDES,
  SERVICE_GUIDES,
  SOLO_PARENT_REQUIREMENTS,
  SOLO_PARENT_STEPS,
  VAWC_REPORT_STEPS,
  VAWC_REQUIREMENTS,
  VAWC_WHO_CAN_FILE,
} from "@/lib/pages/how-to";
import { toTelHref } from "@/lib/utils";

const sections = [
  { id: "documents", label: "Clearances & certificates" },
  { id: "solo-parent", label: "Solo Parent ID renewal" },
  { id: "ayuda", label: "Ayuda distribution" },
  { id: "services", label: "Other services" },
  { id: "vawc", label: "VAWC & protection" },
];

// Clears the sticky header when a link above jumps to the section.
const sectionClassName = "scroll-mt-24 space-y-8 py-8";

// The guides that need more room than an accordion row, with the About Us page's plate and gold trim.
function FeatureCard({
  icon: Icon,
  title,
  facts,
  children,
}: {
  icon: LucideIcon;
  title: string;
  facts: { label: string; value: string }[];
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-xl bg-card shadow-sm outline -outline-offset-1 outline-black/10 dark:outline-white/10">
      <div className="flex flex-col gap-5 bg-nameplate p-6 text-primary-foreground lg:flex-row lg:items-center lg:justify-between">
        <h3 className="flex items-center gap-3 text-xl font-bold">
          <Icon className="size-6 shrink-0" />
          {title}
        </h3>
        <dl className="flex flex-wrap gap-x-8 gap-y-3">
          {facts.map(({ label, value }) => (
            <div key={label}>
              <dt className="text-xs text-primary-foreground/75">{label}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <GoldTrim />
      <div className="p-6">{children}</div>
    </div>
  );
}

export default async function HowToGuide() {
  const { hotline1, hotline2 } = await getBarangaySettings();
  const hotlines = [hotline1, hotline2].filter(Boolean);

  return (
    <>
      <section className="relative overflow-hidden rounded-xl bg-nameplate text-primary-foreground shadow-sm">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgb(255_255_255/0.16),transparent_65%)]"
        />
        <div className="relative flex flex-col items-center px-6 py-10 text-center sm:py-14">
          <h1 className="text-4xl font-black tracking-tight text-balance sm:text-5xl">How can we help you today?</h1>
          <p className="mt-3 max-w-xl text-pretty text-primary-foreground/85">
            A guide for walk-ins: what to bring, what to pay and where to go for {barangayName}&apos;s services.
          </p>
          <nav aria-label="Guides" className="mt-7 flex flex-wrap justify-center gap-2.5">
            {sections.map(({ id, label }) => (
              <a
                key={id}
                href={`#${id}`}
                className="rounded-full bg-white/15 px-4 py-2 text-sm font-semibold outline-none transition-colors hover:bg-white/25 focus-visible:ring-[3px] focus-visible:ring-white/60"
              >
                {label}
              </a>
            ))}
          </nav>
        </div>
        <GoldTrim className="h-1.5" />
      </section>

      <section id="documents" className={sectionClassName}>
        <SectionHeading
          title="Clearances &"
          highlight="Certificates"
          description="These steps, fees and times are for walk-ins at the Barangay Hall. Online requests may have different fees."
        />
        <GuideAccordion guides={DOCUMENT_GUIDES} />
      </section>

      <section id="solo-parent" className={sectionClassName}>
        <SectionHeading
          title="Solo Parent ID"
          highlight="Renewal"
          description="Renew in person each year. You can't apply for or renew the ID online."
        />
        <FeatureCard
          icon={HeartHandshake}
          title="Renew your Solo Parent ID"
          facts={[
            { label: "Fee", value: "Free" },
            { label: "Usual wait", value: "7 working days" },
            { label: "Valid for", value: "1 year" },
          ]}
        >
          <div className="grid gap-6 md:grid-cols-[3fr_2fr] md:gap-8">
            <div className="space-y-6">
              <WalkInLabel />
              <StepList steps={SOLO_PARENT_STEPS} />
              <p className="text-sm text-muted-foreground">
                The wait assumes complete documents. It can be as short as a day or as long as two weeks.
              </p>
            </div>
            <RequirementsSlip requirements={SOLO_PARENT_REQUIREMENTS} />
          </div>
        </FeatureCard>
      </section>

      <section id="ayuda" className={sectionClassName}>
        <SectionHeading
          title="Ayuda"
          highlight="Distribution"
          description="How to claim assistance if you're on the list. Details can vary by program, so confirm with the Barangay Hall."
        />
        <FeatureCard
          icon={HandHeart}
          title="Claim your ayuda"
          facts={[
            { label: "For", value: "Listed beneficiaries" },
            { label: "When and where", value: "As announced" },
          ]}
        >
          <div className="grid gap-6 md:grid-cols-[3fr_2fr] md:gap-8">
            <div className="space-y-6">
              <WalkInLabel />
              <StepList steps={AYUDA_STEPS} />
            </div>
            <div className="space-y-6">
              <RequirementsSlip requirements={AYUDA_REQUIREMENTS} />
              {AYUDA_NOTES.map(({ title, detail }) => (
                <div key={title}>
                  <p className="font-bold">{title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
                </div>
              ))}
            </div>
          </div>
        </FeatureCard>
      </section>

      <section id="services" className={sectionClassName}>
        <SectionHeading
          title="Other"
          highlight="Services"
          description="Walk in to settle a dispute, borrow equipment or ask for barangay records."
        />
        <GuideAccordion guides={SERVICE_GUIDES} />
      </section>

      <section id="vawc" className={sectionClassName}>
        <SectionHeading
          title="VAWC &"
          highlight="Protection"
          description="Help for women and their children who experience violence. Your report is confidential."
        />

        <div className="flex flex-col gap-4 rounded-xl border border-destructive/30 bg-destructive/5 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-lg font-bold">In danger right now? Call for help.</p>
            <p className="text-sm text-muted-foreground">
              Don&apos;t wait to complete your papers, and don&apos;t use the online complaint form for this.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button asChild size="lg" className="bg-red-700 text-white hover:bg-red-800">
              <a href="tel:911">
                <Phone />
                911
              </a>
            </Button>
            {hotlines.map((hotline) => (
              <Button key={hotline} asChild size="lg" variant="outline">
                <a href={toTelHref(hotline)}>
                  <Phone />
                  {hotline}
                </a>
              </Button>
            ))}
          </div>
        </div>

        <FeatureCard
          icon={Megaphone}
          title="Report violence"
          facts={[
            { label: "Fee", value: "Free" },
            { label: "Recorded", value: "Same day" },
          ]}
        >
          <div className="grid gap-6 md:grid-cols-[3fr_2fr] md:gap-8">
            <StepList steps={VAWC_REPORT_STEPS} />
            <div className="space-y-6">
              <RequirementsSlip requirements={VAWC_REQUIREMENTS} />
              <div>
                <p className="font-bold">Who can file</p>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm marker:text-primary">
                  {VAWC_WHO_CAN_FILE.map((person) => (
                    <li key={person}>{person}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </FeatureCard>

        <FeatureCard
          icon={ShieldCheck}
          title="Get a Barangay Protection Order (BPO)"
          facts={[
            { label: "Fee", value: "Free" },
            { label: "Issued", value: "Same day, if valid" },
            { label: "Effective for", value: "15 days" },
          ]}
        >
          <div className="grid gap-6 md:grid-cols-[3fr_2fr] md:gap-8">
            <StepList steps={BPO_STEPS} />
            <div className="h-fit rounded-lg bg-primary/5 p-5">
              <p className="font-bold">You can&apos;t be forced to settle</p>
              <p className="mt-1 text-sm text-muted-foreground">
                No one should pressure you to make up or settle a VAWC case. How long the full case takes depends on the
                police, MSWDO or court.
              </p>
            </div>
          </div>
        </FeatureCard>
      </section>

      <p className="border-t border-border pt-6 text-center text-sm text-pretty text-muted-foreground">
        Questions or suggestions? Talk to the Barangay Desk Officer, use the suggestion box at the Barangay Hall, or call{" "}
        {hotlines.map((hotline, index) => (
          <span key={hotline}>
            {index > 0 && " or "}
            <a href={toTelHref(hotline)} className="font-medium whitespace-nowrap text-primary hover:underline">
              {hotline}
            </a>
          </span>
        ))}
        . Based on the 2026 Citizen&apos;s Charter of {barangayName}.
      </p>
    </>
  );
}
