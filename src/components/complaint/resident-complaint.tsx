"use client";

import { Button } from "@/components/ui/button";
import ReportComplaintDialog from "@/components/complaint/dialogs/report-complaint-dialog";
import MyComplaintsTable from "@/components/complaint/my-complaints-table";
import { useDialogParam } from "@/hooks/use-dialog-param";
import { MessageSquareWarning, Plus } from "lucide-react";

export default function ResidentComplaint() {
  const [isReportDialogOpen, setIsReportDialogOpen] = useDialogParam("report-complaint");

  return (
    <>
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-6 shadow-sm sm:flex-row md:items-center">
        <div className="flex items-center gap-4">
          <div className="flex size-12 shrink-0 items-center justify-center self-center rounded-xl bg-primary/10 text-primary">
            <MessageSquareWarning className="size-6" />
          </div>
          <div>
            <p className="font-semibold leading-tight">Have a concern to report?</p>
            <p className="text-sm text-muted-foreground">
              Let us know about incidents in your community so we can take action.
            </p>
            <p className="text-xs text-muted-foreground">
              Note: This is not a blotter. Use this form only for reporting non-emergency community concerns.
            </p>
          </div>
        </div>
        <Button onClick={() => setIsReportDialogOpen(true)} className="gap-2">
          <Plus className="size-4" />
          File a Complaint
        </Button>
      </div>

      <MyComplaintsTable />

      <ReportComplaintDialog open={isReportDialogOpen} onOpenChange={setIsReportDialogOpen} />
    </>
  );
}
