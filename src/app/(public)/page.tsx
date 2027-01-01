import type { ComponentType } from "react";
import Image from "next/image";
import Link from "next/link";
import { SignInButton, SignUpButton } from "@clerk/nextjs";
import {
  ArrowRight,
  Eye,
  Flag,
  MapPin,
  Target,
} from "lucide-react";
import { getBarangaySettings } from "@/actions/settings";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Carousel, CarouselContent, CarouselItem } from "@/components/ui/carousel";
import { Separator } from "@/components/ui/separator";
import { ReducedMotionConfig, Reveal, RevealGroup, RevealItem } from "@/components/landing/animations";
import CarouselArrows from "@/components/landing/carousel-arrows";
import GetStarted from "@/components/landing/get-started";
import HeroSky from "@/components/landing/hero-sky";
import HeroSkyline from "@/components/landing/hero-skyline";
import NewsCarousel from "@/components/landing/news-carousel";
import OfficialsShowcase from "@/components/landing/officials-showcase";
import PrivacyTerms from "@/components/landing/privacy-terms";
import SectionIntro from "@/components/landing/section-intro";
import {
  AyudaIllustration,
  CommunityIllustration,
  ComplaintIllustration,
  CourtIllustration,
  DocumentIllustration,
  TransparencyIllustration,
} from "@/components/landing/service-illustrations";
import { barangayCity, barangayLogoSrc, barangayName } from "@/lib/barangay-data";
import { cn, toTelHref } from "@/lib/utils";

type Service = {
  illustration: ComponentType;
  title: string;
  description: string;
  cta: string;
  href: string;
  // Open to everyone, so its card is a plain link. The other cards open the log in window.
  isPublic?: boolean;
};

const services: Service[] = [
  {
    illustration: DocumentIllustration,
    title: "Document request",
    description:
      "Apply online for a barangay clearance, a certificate of residency or indigency, and other documents, then follow your request until it's ready.",
    cta: "Log in to request",
    href: "/portal/document-request",
  },
  {
    illustration: ComplaintIllustration,
    title: "Complaint reporting",
    description: "Report noise, sanitation, safety and other concerns to the barangay, and follow each report's progress.",
    cta: "Log in to file a report",
    href: "/portal/complaint",
  },
  {
    illustration: CourtIllustration,
    title: "Court reservation",
    description: "Book the barangay court and see which times are already taken.",
    cta: "Log in to book",
    href: "/portal/court-reservation",
  },
  {
    illustration: AyudaIllustration,
    title: "Ayuda distribution",
    description: "See the ayuda you, your family or your household is listed for, and when and where to claim it.",
    cta: "Log in to view",
    href: "/portal/ayuda-distribution",
  },
  {
    illustration: CommunityIllustration,
    title: "Community hub",
    description: "Discover and support local businesses in our business directory.",
    cta: "Log in to browse",
    href: "/portal/community-hub",
  },
  {
    illustration: TransparencyIllustration,
    title: "Transparency",
    description: "Browse the barangay's projects and programs, with their budgets and locations.",
    cta: "View projects",
    href: "/transparency",
    isPublic: true,
  },
];

const footerLinks = [
  { href: "/", label: "Home" },
  { href: "/news", label: "News" },
  { href: "/transparency", label: "Transparency" },
  { href: "/how-to", label: "How-To Guide" },
  { href: "/about-us", label: "About Us" },
];

// Same width and side padding as the News and About Us pages.
const containerClassName = "mx-auto w-full px-6 md:container";
const sectionClassName = cn(containerClassName, "py-20 lg:py-22");

function ServiceCard({ service }: { service: Service }) {
  const { illustration: Illustration, title, description, cta, href, isPublic } = service;
  // Stretched over the whole card, so clicking anywhere on it works.
  const ctaClassName =
    "mt-auto inline-flex items-center gap-2 self-start pt-1 text-left text-[1.0625rem] font-bold text-primary outline-none after:absolute after:inset-0 after:rounded-xl";
  const ctaContent = (
    <>
      {cta}
      <ArrowRight className="size-5 transition-transform group-hover:translate-x-0.5" />
    </>
  );

  return (
    <RevealItem className="h-full">
      <Card className="group relative flex h-full flex-col overflow-hidden shadow-none outline-offset-2 transition duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-lg hover:shadow-primary-deep/10 has-focus-visible:outline-3 has-focus-visible:outline-yellow-500">
        <div className="overflow-hidden">
          <div className="transition-transform duration-500 group-hover:scale-105 motion-reduce:transform-none">
            <Illustration />
          </div>
        </div>
        <div className="flex flex-1 flex-col gap-2.5 p-6">
          <h3 className="text-2xl font-bold">{title}</h3>
          <p className="text-[1.0625rem] leading-relaxed text-foreground/70">{description}</p>
          {isPublic ? (
            <Link href={href} className={ctaClassName}>
              {ctaContent}
            </Link>
          ) : (
            // Goes on to the service after logging in. New accounts go to /verification, as from the header.
            <SignInButton mode="modal" forceRedirectUrl={href}>
              <button type="button" className={ctaClassName}>
                {ctaContent}
              </button>
            </SignInButton>
          )}
        </div>
      </Card>
    </RevealItem>
  );
}

export default async function Home() {
  const { goal, mission, vision, hotline1, hotline2, email, address } = await getBarangaySettings();
  const hotlines = [hotline1, hotline2].filter(Boolean);
  const statements = [
    { icon: Flag, label: "Goal", statement: goal },
    { icon: Target, label: "Mission", statement: mission },
    { icon: Eye, label: "Vision", statement: vision },
  ];

  return (
    <main>
      <ReducedMotionConfig>
        {/* ── Hero ── */}
        <section className="relative overflow-hidden bg-linear-100 from-primary-deep to-primary to-75% text-primary-foreground">
          <HeroSky />
          <HeroSkyline />
          {/* The bottom padding keeps the text and seal above the skyline. */}
          <div
            className={cn(
              containerClassName,
              "relative flex flex-col gap-10 pt-14 pb-46 lg:flex-row lg:items-center lg:gap-12 lg:pt-18 lg:pb-44 2xl:pb-54",
            )}
          >
            <RevealGroup className="flex min-w-0 flex-1 flex-col gap-6">
              <RevealItem>
                <p className="flex items-center gap-2 text-[0.8125rem] font-bold tracking-widest text-yellow-400 uppercase">
                  <MapPin aria-hidden className="size-4 shrink-0" />
                  {barangayCity}
                </p>
              </RevealItem>
              <RevealItem>
                <h1 className="text-4xl leading-[1.08] font-bold tracking-tight text-balance sm:text-5xl lg:text-[3.5rem]">
                  Welcome to {barangayName}
                </h1>
              </RevealItem>
              <RevealItem>
                <p className="max-w-140 text-lg leading-relaxed text-pretty text-primary-foreground/80 sm:text-[1.1875rem]">
                  Request documents, report concerns and book the barangay court online, and keep up with news from your
                  community.
                </p>
              </RevealItem>
              <RevealItem className="flex flex-wrap gap-3">
                <SignInButton mode="modal">
                  <Button
                    size="lg"
                    className="h-auto min-h-13 max-w-full rounded-xl bg-background px-6 py-2 whitespace-normal text-[1.0625rem] font-bold text-primary-deep hover:bg-background/90"
                  >
                    Log in to access services
                    <ArrowRight className="size-5" />
                  </Button>
                </SignInButton>
                <SignUpButton mode="modal">
                  <Button
                    variant="outline"
                    size="lg"
                    className="h-auto min-h-13 max-w-full rounded-xl border-primary-foreground/50 bg-transparent px-6 py-2 whitespace-normal text-[1.0625rem] font-semibold text-primary-foreground shadow-none hover:bg-primary-foreground/10 hover:text-primary-foreground"
                  >
                    Register as a resident
                  </Button>
                </SignUpButton>
              </RevealItem>
              <RevealItem>
                <p className="text-[0.9375rem] text-primary-foreground/80">
                  Emergency? Call the barangay hotline at{" "}
                  <a href={toTelHref(hotline1)} className="font-semibold whitespace-nowrap text-primary-foreground underline">
                    {hotline1}
                  </a>
                </p>
              </RevealItem>
            </RevealGroup>

            <Reveal effect="zoom" delay={0.3} className="self-center lg:shrink-0">
              <Image
                src={barangayLogoSrc}
                alt={`${barangayName} logo`}
                width={352}
                height={352}
                preload
                className="size-56 drop-shadow-2xl sm:size-72 lg:size-80 xl:size-88"
              />
            </Reveal>
          </div>
        </section>

        {/* ── Services ── */}
        <section id="services" className="bg-primary/5">
          <div className={cn(sectionClassName, "flex flex-col gap-10")}>
            <SectionIntro
              eyebrow="Community services"
              title="Access Essential Barangay Resources"
              description="Barangay projects are open to everyone. Log in to use the other services."
            />

            <RevealGroup stagger={0.1}>
              <Carousel opts={{ align: "start", slidesToScroll: "auto" }} aria-label="Barangay services" className="flex flex-col gap-2">
                {/* The vertical padding keeps a hovered card's shadow inside the carousel's clipping box. */}
                <CarouselContent className="-ml-4 pt-2 pb-6 sm:-ml-6">
                  {services.map((service) => (
                    // On phones the next card peeks in, to show there are more.
                    <CarouselItem key={service.title} className="basis-[88%] pl-4 sm:basis-1/2 sm:pl-6 lg:basis-1/3">
                      <ServiceCard service={service} />
                    </CarouselItem>
                  ))}
                </CarouselContent>
                <CarouselArrows className="justify-center" />
              </Carousel>
            </RevealGroup>
          </div>
        </section>

        {/* ── Get started ── */}
        <section id="get-started">
          <div className={sectionClassName}>
            <GetStarted />
          </div>
        </section>

        {/* ── News ── */}
        <section id="news" className="scroll-mt-24 overflow-hidden bg-primary/15">
          <div className={cn(sectionClassName, "flex flex-col gap-10")}>
            <div className="flex flex-wrap items-end justify-between gap-5">
              <SectionIntro
                eyebrow="News & announcements"
                title="Latest News and Announcements"
                description={`Stay informed with the latest updates from ${barangayName}.`}
              />
              <Reveal delay={0.3}>
                <Button asChild variant="link" className="h-auto px-0 text-base font-semibold">
                  <Link href="/news">
                    See all news
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
              </Reveal>
            </div>
            <Reveal delay={0.2}>
              <NewsCarousel />
            </Reveal>
          </div>
        </section>

        {/* ── Goal, Mission, Vision ── */}
        <section>
          <div className={cn(sectionClassName, "flex flex-col gap-10")}>
            <SectionIntro
              eyebrow="Who we are"
              title="Our Goal, Mission and Vision"
              className="items-center text-center"
            />
            <RevealGroup stagger={0.15} className="grid gap-6 lg:grid-cols-3">
              {statements.map(({ icon: Icon, label, statement }) => (
                <RevealItem key={label}>
                  <Card className="flex h-full flex-col gap-4 border-0 bg-primary/8 p-8 shadow-none">
                    <span className="flex size-13 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                      <Icon className="size-6.5" />
                    </span>
                    <h3 className="text-2xl font-bold">{label}</h3>
                    <p className="text-[1.0625rem] leading-relaxed text-pretty text-foreground/80">{statement}</p>
                  </Card>
                </RevealItem>
              ))}
            </RevealGroup>
          </div>
        </section>

        {/* ── Officials ── */}
        <section id="officials" className="bg-primary/5">
          <div className={cn(sectionClassName, "flex flex-col gap-10")}>
            <SectionIntro
              eyebrow="Sangguniang Barangay"
              title="Barangay Officials"
              description={`Meet the current leaders who serve and support the ${barangayName} community.`}
            />
            <OfficialsShowcase />
          </div>
        </section>

        {/* ── Privacy and Terms ── */}
        {/* Clipped sideways so the card sliding in doesn't widen the page. */}
        <section className="overflow-x-clip">
          <div className={sectionClassName}>
            <PrivacyTerms />
          </div>
        </section>

        {/* ── Footer ── */}
        <footer className="bg-primary-deep text-[0.9375rem] text-primary-foreground/80">
          <div className={cn(containerClassName, "flex flex-col gap-10 pt-16 pb-8")}>
            <Reveal className="flex flex-wrap gap-x-14 gap-y-10">
              <div className="flex min-w-0 flex-[2_1_18rem] flex-col gap-4">
                <div className="flex items-center gap-3.5">
                  <Image src={barangayLogoSrc} alt="" width={56} height={56} />
                  <span className="text-[1.375rem] font-bold text-primary-foreground">{barangayName}</span>
                </div>
                <p className="leading-relaxed">{address}</p>
              </div>

              <div className="flex min-w-0 flex-[1_1_12rem] flex-col gap-2.5">
                <h2 className="text-sm font-bold tracking-wider text-primary-foreground uppercase">Contact</h2>
                {hotlines.map((hotline) => (
                  <a key={hotline} href={toTelHref(hotline)} className="self-start hover:text-primary-foreground">
                    {hotline}
                  </a>
                ))}
                <a href={`mailto:${email}`} className="self-start break-all hover:text-primary-foreground">
                  {email}
                </a>
              </div>

              <nav aria-label="Footer" className="flex min-w-0 flex-[1_1_12rem] flex-col gap-2.5">
                <h2 className="text-sm font-bold tracking-wider text-primary-foreground uppercase">Explore</h2>
                {footerLinks.map(({ href, label }) => (
                  <Link key={href} href={href} className="self-start hover:text-primary-foreground">
                    {label}
                  </Link>
                ))}
                <SignInButton mode="modal">
                  <button type="button" className="self-start hover:text-primary-foreground">
                    Log in / Register
                  </button>
                </SignInButton>
              </nav>
            </Reveal>

            <Separator className="bg-primary-foreground/15" />

            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm">
              <p>
                © {new Date().getFullYear()} {barangayName}, {barangayCity}
              </p>
              <div className="flex gap-5">
                <Link href="/terms" className="hover:text-primary-foreground">
                  Terms of Service
                </Link>
                <Link href="/privacy" className="hover:text-primary-foreground">
                  Privacy Policy
                </Link>
              </div>
            </div>
          </div>
        </footer>
      </ReducedMotionConfig>
    </main>
  );
}
