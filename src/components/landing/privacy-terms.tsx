import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check, Scale, ScrollText, ShieldCheck, type LucideIcon } from "lucide-react";
import { Reveal, RevealGroup, RevealItem } from "@/components/landing/animations";
import SectionIntro from "@/components/landing/section-intro";
import { cn } from "@/lib/utils";

type Policy = {
  icon: LucideIcon;
  title: string;
  lead: string;
  points: string[];
  cta: string;
  href: string;
  external?: boolean;
};

const dataPrivacyAct: Policy = {
  icon: Scale,
  title: "Data Privacy Act of 2012",
  lead: "Republic Act No. 10173 gives you the right to:",
  points: [
    "Know how your information is used",
    "See and correct it",
    "File a complaint with the National Privacy Commission",
  ],
  cta: "Read the law",
  href: "https://privacy.gov.ph/data-privacy-act/",
  external: true,
};

const privacyPolicy: Policy = {
  icon: ShieldCheck,
  title: "Privacy Policy",
  lead: "How the portal handles your information:",
  points: ["What it collects", "Who can see it and how long it's kept", "How to use your rights under the law"],
  cta: "Read the Privacy Policy",
  href: "/privacy",
};

const termsOfService: Policy = {
  icon: ScrollText,
  title: "Terms of Service",
  lead: "The rules for using the portal:",
  points: ["Your account and resident profile", "Fees and payments", "Posting comments"],
  cta: "Read the Terms of Service",
  href: "/terms",
};

function PolicyCard({
  policy,
  className,
  iconClassName,
}: {
  policy: Policy;
  className?: string;
  iconClassName?: string;
}) {
  const { icon: Icon, title, lead, points, cta, href, external } = policy;
  const CtaIcon = external ? ArrowUpRight : ArrowRight;

  return (
    <Link
      href={href}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
      className={cn(
        "group flex h-full flex-col gap-5 rounded-xl p-7 outline-offset-2 transition duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-primary-deep/10 focus-visible:outline-3 focus-visible:outline-yellow-500 sm:p-8",
        className,
      )}
    >
      <div className="flex items-center gap-4">
        <span className={cn("flex size-13 shrink-0 items-center justify-center rounded-xl", iconClassName)}>
          <Icon className="size-6.5" />
        </span>
        <h3 className="text-2xl leading-tight font-bold">{title}</h3>
      </div>
      <div className="flex flex-col gap-3 text-[1.0625rem]">
        <p>{lead}</p>
        <ul className="flex flex-col gap-2">
          {points.map((point) => (
            <li key={point} className="flex items-start gap-2.5">
              <Check aria-hidden className="mt-1 size-4.5 shrink-0" />
              {point}
            </li>
          ))}
        </ul>
      </div>
      <span className="mt-auto inline-flex items-center gap-2 pt-1 text-[1.0625rem] font-bold">
        {cta}
        {external && <span className="sr-only">(opens in a new tab)</span>}
        <CtaIcon className="size-5 transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

export default function PrivacyTerms() {
  return (
    <div className="flex flex-col gap-5">
      {/* Column-reversed below lg so the heading comes before the first card. */}
      <div className="flex flex-col-reverse gap-8 lg:flex-row lg:items-center lg:gap-10">
        <Reveal effect="left" className="flex flex-1 lg:justify-end">
          <PolicyCard
            policy={dataPrivacyAct}
            className="w-full bg-primary text-primary-foreground lg:w-[86%]"
            iconClassName="bg-background text-primary"
          />
        </Reveal>
        <SectionIntro
          eyebrow="Your data, protected"
          title="Privacy and Terms"
          description="How the portal handles your personal information, and the rules for using it."
          className="flex-1"
        />
      </div>
      <RevealGroup stagger={0.15} className="grid gap-5 lg:grid-cols-2">
        <RevealItem>
          <PolicyCard
            policy={privacyPolicy}
            className="bg-primary-deep text-primary-foreground"
            iconClassName="bg-background text-primary-deep"
          />
        </RevealItem>
        <RevealItem>
          <PolicyCard
            policy={termsOfService}
            className="bg-primary/15 text-primary-deep"
            iconClassName="bg-primary text-primary-foreground"
          />
        </RevealItem>
      </RevealGroup>
    </div>
  );
}
