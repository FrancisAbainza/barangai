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
      <div className="flex flex-col justify-between gap-4 rounded-xl bg-nameplate p-6 text-primary-foreground shadow-sm [--ring:white] sm:flex-row md:items-center">
        <div className="flex items-center gap-4">
          <div className="flex size-12 shrink-0 items-center justify-center self-center rounded-xl bg-white/15">
            <MessageSquareWarning className="size-6" />
          </div>
          <div>
            <p className="font-semibold leading-tight">Have a concern to report?</p>
            <p className="text-sm">
              Let us know about incidents in your community so we can take action.
            </p>
            <p className="text-xs">
              Note: This is not a blotter. Use this form only for reporting non-emergency community concerns.
            </p>
          </div>
        </div>
        <Button
          onClick={() => setIsReportDialogOpen(true)}
          className="gap-2 bg-white text-primary-deep hover:bg-white/90"
        >
          <Plus className="size-4" />
          File a Complaint
        </Button>
      </div>

      <MyComplaintsTable />

      <ReportComplaintDialog open={isReportDialogOpen} onOpenChange={setIsReportDialogOpen} />
    </>
  );
}
