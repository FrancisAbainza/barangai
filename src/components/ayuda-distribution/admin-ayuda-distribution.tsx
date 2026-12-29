"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, HandHeart, MapPin, Search } from "lucide-react";
import { getAyudaPrograms } from "@/actions/ayuda";
import CreateAyudaProgramDialog from "@/components/ayuda-distribution/dialogs/create-ayuda-program-dialog";
import EmptyState from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatRecipientCount, formatSchedule, programStatusBadgeVariant } from "@/lib/pages/ayuda";
import { AYUDA_PROGRAM_STATUSES } from "@/schemas/ayuda-schema";

export default function AdminAyudaDistribution() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  const {
    data: programs,
    isLoading,
    isLoadingError,
  } = useQuery({
    queryKey: ["ayuda", "programs"],
    queryFn: () => getAyudaPrograms(),
  });

  const shown = (programs ?? []).filter(
    (program) =>
      (status === "all" || program.status === status) &&
      program.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-4 rounded-xl bg-nameplate p-6 text-primary-foreground shadow-sm [--ring:white] sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <HandHeart aria-hidden className="size-6" />
          </div>
          <div>
            <p className="font-semibold leading-tight">Planning an ayuda distribution?</p>
            <p className="text-sm">
              Create a program, then add its beneficiaries from the RBIM.
            </p>
          </div>
        </div>
        <CreateAyudaProgramDialog />
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by program name…"
            aria-label="Search programs"
            className="pl-8"
          />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-full sm:w-44" aria-label="Status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {AYUDA_PROGRAM_STATUSES.map((option) => (
              <SelectItem key={option} value={option}>
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
        </div>
      ) : isLoadingError ? (
        <EmptyState
          icon={HandHeart}
          title="The programs couldn't be loaded"
          description="Check your connection and refresh the page."
        />
      ) : shown.length === 0 ? (
        <EmptyState
          icon={HandHeart}
          title={programs?.length ? "No programs found" : "No ayuda programs yet"}
          description={
            programs?.length
              ? "No program matches your search and filter."
              : "Create a program to start its masterlist and schedule."
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {shown.map((program) => (
            <Link
              key={program.id}
              href={`/portal/ayuda-distribution/${program.id}`}
              className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm outline-none transition-colors hover:border-primary/40 focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-semibold break-words">{program.name}</h2>
                  <p className="text-sm text-muted-foreground">{program.assistance}</p>
                </div>
                <Badge variant={programStatusBadgeVariant(program.status)} className="shrink-0">
                  {program.status}
                </Badge>
              </div>
              <div className="space-y-1 text-sm text-muted-foreground">
                <p className="flex items-center gap-2">
                  <CalendarDays className="size-4 shrink-0" />
                  {formatSchedule(program)}
                </p>
                {program.venue && (
                  <p className="flex items-center gap-2">
                    <MapPin className="size-4 shrink-0" />
                    {program.venue}
                  </p>
                )}
              </div>
              <div className="mt-auto space-y-1.5 pt-1">
                <p className="text-sm">
                  {program.status === "Draft"
                    ? `${formatRecipientCount(program.givenTo, program.listed)} listed`
                    : `${program.claimed} of ${formatRecipientCount(program.givenTo, program.listed)} claimed`}
                </p>
                {program.status !== "Draft" && program.listed > 0 && (
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${(program.claimed / program.listed) * 100}%` }}
                    />
                  </div>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
