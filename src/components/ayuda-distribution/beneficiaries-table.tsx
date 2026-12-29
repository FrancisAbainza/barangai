"use client";

import { useEffect, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Search, Users } from "lucide-react";
import { getAyudaBeneficiaries } from "@/actions/ayuda";
import BeneficiaryActions from "@/components/ayuda-distribution/beneficiary-actions";
import EmptyState from "@/components/empty-state";
import LoadMoreTrigger from "@/components/load-more-trigger";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { AyudaBeneficiary, AyudaProgram } from "@/db/schema";
import {
  beneficiaryStatusBadgeVariant,
  formatBeneficiaryName,
  formatAllMembers,
  formatRecipientName,
  formatStubNumber,
  parseStubSearch,
} from "@/lib/pages/ayuda";
import { cn } from "@/lib/utils";

const COLUMN_COUNT = 5;

const STATUS_FILTERS = [
  { value: "listed", label: "Everyone listed" },
  { value: "Unclaimed", label: "Unclaimed" },
  { value: "Claimed", label: "Claimed" },
  { value: "Removed", label: "Removed" },
] as const;

type StatusFilter = (typeof STATUS_FILTERS)[number]["value"];

function RowSkeleton() {
  return (
    <TableRow>
      {Array.from({ length: COLUMN_COUNT }, (_, index) => (
        <TableCell key={index} className={cn([0, 2, 3].includes(index) && "hidden md:table-cell")}>
          <Skeleton className="h-5 w-24" />
        </TableCell>
      ))}
    </TableRow>
  );
}

function StubNumber({
  program,
  beneficiary: { stubNumber, previousStubNumbers },
  searchedStub,
}: {
  program: AyudaProgram;
  beneficiary: AyudaBeneficiary;
  searchedStub: number | null;
}) {
  return (
    <div>
      {stubNumber === null ? (
        <span className="text-muted-foreground">—</span>
      ) : (
        formatStubNumber(program.id, stubNumber)
      )}
      {searchedStub !== null && previousStubNumbers.includes(searchedStub) && (
        <p className="text-xs font-normal text-destructive">
          {formatStubNumber(program.id, searchedStub)} was cancelled
        </p>
      )}
    </div>
  );
}

export default function BeneficiariesTable({ program }: { program: AyudaProgram }) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("listed");

  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timeout);
  }, [search]);

  const { data, isLoading, isLoadingError, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ["ayuda", "beneficiaries", program.id, { search: debouncedSearch, status }],
    queryFn: ({ pageParam }) =>
      getAyudaBeneficiaries({ programId: program.id, offset: pageParam, search: debouncedSearch, status }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.nextOffset,
  });

  const beneficiaries = data?.pages.flatMap((page) => page.items) ?? [];
  const searchedStub = parseStubSearch(program.id, debouncedSearch);
  const isGrouped = program.givenTo !== "Person";

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by stub number or name…"
            aria-label="Search the masterlist"
            className="pl-8"
          />
        </div>
        <Select value={status} onValueChange={(value) => setStatus(value as StatusFilter)}>
          <SelectTrigger className="w-full sm:w-44" aria-label="Status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_FILTERS.map((filter) => (
              <SelectItem key={filter.value} value={filter.value}>
                {filter.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoadingError ? (
        <EmptyState
          icon={Users}
          title="The masterlist couldn't be loaded"
          description="Check your connection and refresh the page."
        />
      ) : !isLoading && beneficiaries.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No beneficiaries found"
          description={
            debouncedSearch || status !== "listed"
              ? "No one on this masterlist matches your search and filter."
              : "Add residents from the RBIM to start the masterlist."
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card shadow-sm [&_thead]:bg-muted/50 [&_th]:text-muted-foreground">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="hidden md:table-cell">Stub No.</TableHead>
                <TableHead>{isGrouped ? program.givenTo : "Name"}</TableHead>
                <TableHead className="hidden md:table-cell">{isGrouped ? "Members" : "Sector"}</TableHead>
                <TableHead className="hidden md:table-cell">Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <>
                  <RowSkeleton />
                  <RowSkeleton />
                  <RowSkeleton />
                </>
              ) : (
                <>
                  {beneficiaries.map((beneficiary) => (
                    <TableRow key={beneficiary.id}>
                      <TableCell className="hidden font-medium tabular-nums md:table-cell">
                        <StubNumber program={program} beneficiary={beneficiary} searchedStub={searchedStub} />
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <p className="font-medium">{formatRecipientName(program.givenTo, beneficiary)}</p>
                        <p className="text-xs text-muted-foreground">{beneficiary.address}</p>
                        {isGrouped && (
                          <p className="text-xs text-muted-foreground">Members: {formatAllMembers(beneficiary)}</p>
                        )}
                        {/* For when another member comes after someone already claimed. */}
                        {beneficiary.status === "Claimed" && isGrouped && (
                          <p className="text-xs font-medium">
                            Claimed by{" "}
                            {beneficiary.representativeName ??
                              beneficiary.claimedByMember ??
                              formatBeneficiaryName(beneficiary)}
                          </p>
                        )}
                        {/* Phones have no room for the other columns beside the Release button. */}
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm font-medium tabular-nums md:hidden">
                          <StubNumber program={program} beneficiary={beneficiary} searchedStub={searchedStub} />
                          <Badge variant={beneficiaryStatusBadgeVariant(beneficiary.status)}>{beneficiary.status}</Badge>
                        </div>
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground md:table-cell">{isGrouped ? beneficiary.members.length + 1 : beneficiary.sectorCode || "—"}</TableCell>
                      <TableCell className="hidden md:table-cell">
                        <Badge variant={beneficiaryStatusBadgeVariant(beneficiary.status)}>{beneficiary.status}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <BeneficiaryActions program={program} beneficiary={beneficiary} />
                      </TableCell>
                    </TableRow>
                  ))}
                  {hasNextPage && (
                    <LoadMoreTrigger
                      colSpan={COLUMN_COUNT}
                      onIntersect={fetchNextPage}
                      disabled={isFetchingNextPage}
                    />
                  )}
                  {isFetchingNextPage && <RowSkeleton />}
                </>
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
