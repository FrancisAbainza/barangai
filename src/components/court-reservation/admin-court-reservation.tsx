"use client";

import { useEffect, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ArrowUpDown, CalendarCheck, Clock, Hourglass, ListFilter, Search, SportShoe, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import DatePicker from "@/components/date-picker";
import EmptyState from "@/components/empty-state";
import LoadMoreTrigger from "@/components/load-more-trigger";
import MultiSelect from "@/components/multi-select";
import StatCard from "@/components/stat-card";
import SubmissionQueueBanner from "@/components/submission-queue-banner";
import CourtReservationActionsMenu from "@/components/court-reservation/court-reservation-actions-menu";
import CourtReservationDialog from "@/components/court-reservation/dialogs/court-reservation-dialog";
import CourtAvailabilityDialog from "@/components/court-reservation/dialogs/court-availability-dialog";
import { useDialogParam } from "@/hooks/use-dialog-param";
import ViewCourtReservationDialog from "@/components/court-reservation/dialogs/view-court-reservation-dialog";
import { latestCopy, useReviewQueue } from "@/hooks/use-review-queue";
import { useViewParam } from "@/hooks/use-view-param";
import { getCourtReservationById, getCourtReservations, getCourtReservationQueue } from "@/actions/court-reservations";
import {
  statusBadgeVariant,
  formatReferenceNumber,
  formatReservationTime,
  formatReservationDate,
  nextReservationLabel,
} from "@/lib/pages/court-reservations";
import { courtReservationStatusEnum, type CourtReservation } from "@/db/schema";

const STATUS_FILTERS = [
  ...courtReservationStatusEnum.enumValues.map((status) => ({ value: status, label: status })),
];

const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
] as const;

function useDebouncedValue<T>(value: T, delayMs: number) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timeout = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timeout);
  }, [value, delayMs]);

  return debounced;
}

function ReservationRowSkeleton() {
  return (
    <TableRow>
      <TableCell>
        <Skeleton className="h-4 w-20" />
      </TableCell>
      <TableCell>
        <div className="space-y-1.5">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-3 w-40" />
        </div>
      </TableCell>
      <TableCell>
        <div className="space-y-1.5">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-3 w-32" />
        </div>
      </TableCell>
      <TableCell>
        <Skeleton className="h-4 w-28" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-5 w-20 rounded-full" />
      </TableCell>
      <TableCell className="text-right">
        <Skeleton className="h-8 w-8 rounded-md ml-auto" />
      </TableCell>
    </TableRow>
  );
}

export default function AdminCourtReservation() {
  const [search, setSearch] = useState("");
  const [date, setDate] = useState("");
  const [statuses, setStatuses] = useState<CourtReservation["status"][]>([]);
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [handledByMe, setHandledByMe] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [availabilityOpen, setAvailabilityOpen] = useState(false);
  const [reserveOpen, setReserveOpen] = useDialogParam("court-reservation");
  const debouncedSearch = useDebouncedValue(search, 300);

  const activeFilterCount = [date !== "", statuses.length > 0, handledByMe].filter(Boolean).length;

  function clearFilters() {
    setDate("");
    setStatuses([]);
    setHandledByMe(false);
  }

  // `?view=<id>` (set by clicking a row, or by links like the home page's Needs Attention queue)
  // opens that record's Submission Info dialog. It's fetched by id since it may not be in the
  // loaded/filtered list.
  const [viewId, setViewId] = useViewParam();
  const { data: fetchedReservation } = useQuery({
    queryKey: ["court-reservations", "admin", "view", viewId],
    queryFn: () => getCourtReservationById(viewId!),
    enabled: viewId !== null,
  });

  const { queue, bannerProps, dialogProps } = useReviewQueue({
    domain: "court-reservations",
    loadQueue: getCourtReservationQueue,
    viewId,
    setViewId,
  });

  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: [
      "court-reservations",
      "admin",
      { search: debouncedSearch, date, statuses, sortOrder, handledByMe },
    ],
    queryFn: ({ pageParam }) =>
      getCourtReservations({
        offset: pageParam,
        search: debouncedSearch,
        date,
        statuses,
        sortOrder,
        handledByMe,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.nextOffset,
  });

  const reservations = data?.pages.flatMap((page) => page.items) ?? [];
  const viewedReservation = latestCopy(
    reservations.find(({ id }) => id === viewId),
    fetchedReservation
  );

  return (
    <div className="space-y-4">
      <SubmissionQueueBanner
        icon={CalendarCheck}
        singular="reservation"
        plural="reservations"
        describe={nextReservationLabel}
        {...bannerProps}
      />

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Pending"
          value={queue?.pending ?? 0}
          description="Not reviewed yet"
          icon={Hourglass}
          isLoading={!queue}
          iconClassName="bg-amber-500/10 text-amber-600"
        />
        <StatCard
          label="To Refund"
          value={queue ? queue.open - queue.pending : 0}
          description="Expired before review"
          icon={Undo2}
          isLoading={!queue}
          iconClassName="bg-blue-500/10 text-blue-600"
        />
        <div className="col-span-2 lg:col-span-1">
          <StatCard
            label="Total Reservations"
            value={queue?.total ?? 0}
            description="All reservations in system"
            icon={CalendarCheck}
            isLoading={!queue}
          />
        </div>
      </div>

      <div className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-6 shadow-sm sm:flex-row md:items-center">
        <div className="flex items-center gap-3">
          <CalendarCheck className="self-center size-8 shrink-0 text-muted-foreground" />
          <div>
            <p className="font-semibold leading-tight">Need to reserve the court?</p>
            <p className="text-sm text-muted-foreground">
              Create a reservation directly — it will be approved automatically.
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1 gap-2" onClick={() => setAvailabilityOpen(true)}>
            <Clock className="size-4" />
            Availability
          </Button>
          <Button className="flex-1 gap-2" onClick={() => setReserveOpen(true)}>
            <CalendarCheck className="size-4" />
            Reserve Court
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by requester or reference no.…"
            className="pl-8"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <Select value={sortOrder} onValueChange={(value) => setSortOrder(value as "newest" | "oldest")}>
            <SelectTrigger className="w-40 shrink-0">
              <ArrowUpDown className="size-4" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" className="shrink-0">
                <ListFilter />
                Filters
                {activeFilterCount > 0 && (
                  <Badge variant="secondary" className="rounded-full px-1.5">
                    {activeFilterCount}
                  </Badge>
                )}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Filter Reservations</DialogTitle>
                <DialogDescription>
                  Narrow down court reservations by reservation date or status.
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="reservation-date">Reservation Date</Label>
                  <DatePicker id="reservation-date" value={date} onChange={setDate} />
                </div>

                <div className="space-y-1.5">
                  <Label>Status</Label>
                  <MultiSelect
                    options={STATUS_FILTERS}
                    value={statuses}
                    onChange={setStatuses}
                    placeholder="All Statuses"
                    aria-label="Status"
                  />
                </div>

                <div className="flex items-center gap-2 sm:col-span-2">
                  <Checkbox
                    id="handled-by-me-reservations"
                    checked={handledByMe}
                    onCheckedChange={(checked) => setHandledByMe(checked === true)}
                  />
                  <Label htmlFor="handled-by-me-reservations" className="font-normal">
                    Only show reservations I&apos;m handling
                  </Label>
                </div>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={clearFilters} disabled={activeFilterCount === 0}>
                  Clear filters
                </Button>
                <Button onClick={() => setFiltersOpen(false)}>Done</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <CourtAvailabilityDialog open={availabilityOpen} onOpenChange={setAvailabilityOpen} />
      <CourtReservationDialog open={reserveOpen} onOpenChange={setReserveOpen} />

      {!isLoading && reservations.length === 0 ? (
        <EmptyState
          icon={SportShoe}
          title="No reservations found"
          description="Court reservations that match your search and filters will appear here."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card shadow-sm [&_thead]:bg-muted/50 [&_th]:text-muted-foreground">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Reference No.</TableHead>
                <TableHead>Requester</TableHead>
                <TableHead>Schedule</TableHead>
                <TableHead>Purpose</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <>
                  <ReservationRowSkeleton />
                  <ReservationRowSkeleton />
                  <ReservationRowSkeleton />
                </>
              ) : (
                <>
                  {reservations.map((reservation) => (
                    <TableRow key={reservation.id} className="cursor-pointer" onClick={() => setViewId(reservation.id)}>
                      <TableCell className="font-medium">{formatReferenceNumber(reservation.id)}</TableCell>
                      <TableCell>
                        <p className="font-medium truncate">{reservation.requesterName}</p>
                        <p className="text-xs text-muted-foreground truncate">{reservation.requesterEmail}</p>
                      </TableCell>
                      <TableCell>
                        <p className="truncate">{formatReservationDate(reservation.date)}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {formatReservationTime(reservation)}
                        </p>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{reservation.purpose}</TableCell>
                      <TableCell>
                        <Badge variant={statusBadgeVariant(reservation.status)}>{reservation.status}</Badge>
                      </TableCell>
                      {/* Clicks in the menu (and its portaled dialogs) bubble to the row, which would open its dialog too. */}
                      <TableCell className="text-right" onClick={(event) => event.stopPropagation()}>
                        <CourtReservationActionsMenu reservation={reservation} />
                      </TableCell>
                    </TableRow>
                  ))}
                  {hasNextPage && (
                    <LoadMoreTrigger colSpan={6} onIntersect={fetchNextPage} disabled={isFetchingNextPage} />
                  )}
                  {isFetchingNextPage && <ReservationRowSkeleton />}
                </>
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {viewedReservation && viewId !== null && (
        <ViewCourtReservationDialog reservation={viewedReservation} open {...dialogProps} />
      )}
    </div>
  );
}
