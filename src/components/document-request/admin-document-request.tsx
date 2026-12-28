"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpDown, FileCheck, FileText, Hourglass, ListFilter, Search } from "lucide-react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import NextSubmissionDialog from "@/components/next-submission-dialog";
import StatCard from "@/components/stat-card";
import SubmissionQueueBanner from "@/components/submission-queue-banner";
import DocumentRequestActionsMenu from "@/components/document-request/document-request-actions-menu";
import ViewDocumentRequestDialog from "@/components/document-request/dialogs/view-document-request-dialog";
import { useViewParam } from "@/hooks/use-view-param";
import { getDocumentRequestById, getDocumentRequestQueue, getDocumentRequests } from "@/actions/document-requests";
import {
  formatReferenceNumber,
  nextRequestLabel,
  ONLINE_SOFT_COPY_DELIVERY_METHOD,
  PICKUP_DELIVERY_METHOD,
  statusBadgeVariant,
} from "@/lib/pages/document-requests";
import { documentRequestStatusEnum, documentRequestTypeEnum, type DocumentRequest } from "@/db/schema";

const DOCUMENT_TYPE_FILTERS = [
  ...documentRequestTypeEnum.enumValues.map((type) => ({ value: type, label: type })),
];

const STATUS_FILTERS = [
  ...documentRequestStatusEnum.enumValues.map((status) => ({ value: status, label: status })),
];

const RECEIVE_VIA_FILTERS = [
  ...[PICKUP_DELIVERY_METHOD, ONLINE_SOFT_COPY_DELIVERY_METHOD].map((method) => ({ value: method, label: method })),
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

function requestCount(count: number) {
  if (count === 0) return "No requests";
  return count === 1 ? "1 request" : `${count} requests`;
}

function formatSubmittedDate(date: Date) {
  return new Date(date).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
}

function RequestRowSkeleton() {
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
        <Skeleton className="h-4 w-28" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-4 w-20" />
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

export default function AdminDocumentRequest() {
  const [search, setSearch] = useState("");
  const [documentTypes, setDocumentTypes] = useState<DocumentRequest["documentType"][]>([]);
  const [statuses, setStatuses] = useState<DocumentRequest["status"][]>([]);
  const [receiveVia, setReceiveVia] = useState<string[]>([]);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [handledByMe, setHandledByMe] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const debouncedSearch = useDebouncedValue(search, 300);

  const activeFilterCount = [
    documentTypes.length > 0,
    statuses.length > 0,
    receiveVia.length > 0,
    dateFrom !== "",
    dateTo !== "",
    handledByMe,
  ].filter(Boolean).length;

  function clearFilters() {
    setDocumentTypes([]);
    setStatuses([]);
    setReceiveVia([]);
    setDateFrom("");
    setDateTo("");
    setHandledByMe(false);
  }

  // `?view=<id>` (set by clicking a row, or by links like the home page's Needs Attention queue)
  // opens that record's Submission Info dialog. It's fetched by id since it may not be in the
  // loaded/filtered list.
  const [viewId, setViewId] = useViewParam();
  const { data: fetchedRequest } = useQuery({
    queryKey: ["document-requests", "admin", "view", viewId],
    queryFn: () => getDocumentRequestById(viewId!),
    enabled: viewId !== null,
  });

  const queryClient = useQueryClient();
  // The requests skipped or saved this round, which lasts until the admin stops. Review next in the
  // banner always starts a new one, from the beginning of the queue.
  const seenIds = useRef<number[]>([]);
  const {
    data: queue,
    dataUpdatedAt: queueUpdatedAt,
    refetch: refetchQueue,
  } = useQuery({
    queryKey: ["document-requests", "admin", "queue"],
    queryFn: () => getDocumentRequestQueue(seenIds.current),
    refetchInterval: 60_000,
  });

  // The request opened from the queue. Saving its status asks whether to go on with the next one.
  const [queuedId, setQueuedId] = useState<number | null>(null);
  const [isOpeningNext, setIsOpeningNext] = useState(false);
  // When that status was saved, while the admin is being asked. The queue still has the request
  // until it's loaded again.
  const [savedAt, setSavedAt] = useState<number | null>(null);

  async function reviewNext() {
    setIsOpeningNext(true);
    // Loaded again so that it's still the next one, in case another admin has handled it.
    const { data: latestQueue, isError } = await refetchQueue();
    setIsOpeningNext(false);
    if (isError) {
      toast.error("Failed to load the next request. Please try again.");
      return;
    }
    const next = latestQueue?.next;
    if (!next) return;

    queryClient.setQueryData(["document-requests", "admin", "view", next.id], next);
    setSavedAt(null);
    setQueuedId(next.id);
    setViewId(next.id);
  }

  function reviewFromBanner() {
    seenIds.current = [];
    reviewNext();
  }

  function skip(id: number) {
    seenIds.current.push(id);
    reviewNext();
  }

  function handleStatusSaved(id: number) {
    seenIds.current.push(id);
    setSavedAt(Date.now());
    refetchQueue();
  }

  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: [
      "document-requests",
      "admin",
      { search: debouncedSearch, documentTypes, statuses, receiveVia, dateFrom, dateTo, sortOrder, handledByMe },
    ],
    queryFn: ({ pageParam }) =>
      getDocumentRequests({
        offset: pageParam,
        search: debouncedSearch,
        documentTypes,
        statuses,
        receiveVia,
        dateFrom,
        dateTo,
        sortOrder,
        handledByMe,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.nextOffset,
  });

  const requests = data?.pages.flatMap((page) => page.items) ?? [];
  // A clicked row is already loaded, so its dialog opens without waiting on that fetch. The fetched
  // copy replaces it if the request has changed since the table was loaded.
  const clickedRequest = requests.find((request) => request.id === viewId);
  const isRowOutdated =
    clickedRequest && fetchedRequest && fetchedRequest.updatedAt > clickedRequest.updatedAt;
  const viewedRequest = isRowOutdated ? fetchedRequest : (clickedRequest ?? fetchedRequest);

  return (
    <div className="space-y-4">
      <SubmissionQueueBanner
        icon={FileCheck}
        title={`${requestCount(queue?.open ?? 0)} to review`}
        next={queue?.first ? nextRequestLabel(queue.first) : undefined}
        isLoading={!queue}
        onReviewNext={reviewFromBanner}
        isOpening={isOpeningNext}
      />

      <div className="grid gap-4 grid-cols-2">
        <StatCard
          label="Pending"
          value={queue?.pending ?? 0}
          description="Not reviewed yet"
          icon={Hourglass}
          isLoading={!queue}
          iconClassName="bg-amber-500/10 text-amber-600"
        />
        <StatCard
          label="Total Requests"
          value={queue?.total ?? 0}
          description="All requests in system"
          icon={FileText}
          isLoading={!queue}
        />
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
            <DialogContent className="max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Filter Requests</DialogTitle>
                <DialogDescription>
                  Narrow down document requests by type, status, receiving method, or date range.
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Document Type</Label>
                  <MultiSelect
                    options={DOCUMENT_TYPE_FILTERS}
                    value={documentTypes}
                    onChange={setDocumentTypes}
                    placeholder="All Types"
                    aria-label="Document Type"
                  />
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

                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Receive Document Via</Label>
                  <MultiSelect
                    options={RECEIVE_VIA_FILTERS}
                    value={receiveVia}
                    onChange={setReceiveVia}
                    placeholder="All Methods"
                    aria-label="Receive Document Via"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="date-from">From</Label>
                  <DatePicker id="date-from" value={dateFrom} onChange={setDateFrom} />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="date-to">To</Label>
                  <DatePicker id="date-to" value={dateTo} onChange={setDateTo} />
                </div>

                <div className="flex items-center gap-2 sm:col-span-2">
                  <Checkbox
                    id="handled-by-me-requests"
                    checked={handledByMe}
                    onCheckedChange={(checked) => setHandledByMe(checked === true)}
                  />
                  <Label htmlFor="handled-by-me-requests" className="font-normal">
                    Only show requests I&apos;m handling
                  </Label>
                </div>
              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={clearFilters}
                  disabled={activeFilterCount === 0}
                >
                  Clear filters
                </Button>
                <Button onClick={() => setFiltersOpen(false)}>Done</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {!isLoading && requests.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No requests found"
          description="Document requests that match your search and filters will appear here."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card shadow-sm [&_thead]:bg-muted/50 [&_th]:text-muted-foreground">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Reference No.</TableHead>
                <TableHead>Requester</TableHead>
                <TableHead>Document Type</TableHead>
                <TableHead>Submission Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <>
                  <RequestRowSkeleton />
                  <RequestRowSkeleton />
                  <RequestRowSkeleton />
                </>
              ) : (
                <>
                  {requests.map((request) => (
                    <TableRow key={request.id} className="cursor-pointer" onClick={() => setViewId(request.id)}>
                      <TableCell className="font-medium">{formatReferenceNumber(request.id)}</TableCell>
                      <TableCell>
                        <p className="font-medium truncate">{request.requesterName}</p>
                        <p className="text-xs text-muted-foreground truncate">{request.requesterEmail}</p>
                      </TableCell>
                      <TableCell>{request.documentType}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatSubmittedDate(request.createdAt)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusBadgeVariant(request.status)}>{request.status}</Badge>
                      </TableCell>
                      {/* Clicks in the menu (and its portaled dialogs) bubble to the row, which would open its dialog too. */}
                      <TableCell className="text-right" onClick={(event) => event.stopPropagation()}>
                        <DocumentRequestActionsMenu request={request} />
                      </TableCell>
                    </TableRow>
                  ))}
                  {hasNextPage && (
                    <LoadMoreTrigger colSpan={6}onIntersect={fetchNextPage} disabled={isFetchingNextPage} />
                  )}
                  {isFetchingNextPage && <RequestRowSkeleton />}
                </>
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {viewedRequest && viewId !== null && (
        <ViewDocumentRequestDialog
          request={viewedRequest}
          open
          onOpenChange={(open) => {
            if (open) return;
            setViewId(null);
            setQueuedId(null);
          }}
          onStatusSaved={() => viewId === queuedId && handleStatusSaved(viewId)}
          onSkip={viewId === queuedId && queue && queue.left > 1 ? () => skip(viewId) : undefined}
          isSkipping={isOpeningNext}
        />
      )}

      <NextSubmissionDialog
        open={savedAt !== null}
        onOpenChange={(open) => !open && setSavedAt(null)}
        isLoading={savedAt !== null && queueUpdatedAt < savedAt}
        title={`${requestCount(queue?.left ?? 0)} left to review`}
        next={queue?.next ? nextRequestLabel(queue.next) : undefined}
        lastDescription={
          queue?.open
            ? `Unfinished requests (${queue.open}) will come up again the next time you click Review next.`
            : "That was the last one."
        }
        onReviewNext={reviewNext}
        isOpening={isOpeningNext}
      />
    </div>
  );
}
