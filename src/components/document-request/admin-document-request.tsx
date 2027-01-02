"use client";

import { useEffect, useState } from "react";
import { ArrowUpDown, FileCheck, FileText, Hourglass, ListFilter, Search } from "lucide-react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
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
import StatCard from "@/components/stat-card";
import SubmissionQueueBanner from "@/components/submission-queue-banner";
import DocumentRequestActionsMenu from "@/components/document-request/document-request-actions-menu";
import { WalkInBadge } from "@/components/walk-in/walk-in-details";
import EncodeDocumentRequestDialog from "@/components/document-request/dialogs/encode-document-request-dialog";
import ViewDocumentRequestDialog from "@/components/document-request/dialogs/view-document-request-dialog";
import { latestCopy, useReviewQueue } from "@/hooks/use-review-queue";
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

  const { queue, bannerProps, dialogProps } = useReviewQueue({
    domain: "document-requests",
    loadQueue: getDocumentRequestQueue,
    viewId,
    setViewId,
  });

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
  const viewedRequest = latestCopy(
    requests.find(({ id }) => id === viewId),
    fetchedRequest
  );

  return (
    <div className="space-y-4">
      <SubmissionQueueBanner
        icon={FileCheck}
        singular="request"
        plural="requests"
        describe={nextRequestLabel}
        {...bannerProps}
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

          <EncodeDocumentRequestDialog />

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
                        <div className="flex items-center gap-2">
                          <p className="font-medium truncate">{request.requesterName}</p>
                          <WalkInBadge encodedBy={request.encodedBy} />
                        </div>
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
        <ViewDocumentRequestDialog request={viewedRequest} open {...dialogProps} />
      )}
    </div>
  );
}
