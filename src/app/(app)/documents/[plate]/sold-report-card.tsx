import { Tags } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatManilaDateTime } from "@/lib/dates";
import { movesSoldUnits, type Role } from "@/lib/roles";
import { openReportOf } from "@/lib/sold/to-move-server";
import { ReportSoldForm, WithdrawSoldReport } from "../../sold/sold-report-buttons";

/** "Sold: request the releasing docs" (19 Dec 2026; "Tell the Sales Manager it's sold" since 17 Dec): one press tells the document officer and the Sales Manager.
 *  Who asked and when are kept and shown, then when the document officer gave the papers. */
export async function SoldReportCard({ plate, me }: { plate: string; me: { id: string; role: Role } }) {
  const report = await openReportOf(plate).catch(() => null);
  return (
    <Card id="sold-report">
      <CardHeader><CardTitle className="flex items-center gap-2"><Tags className="size-5" aria-hidden /> Sold: request the releasing docs</CardTitle></CardHeader>
      <CardContent className="space-y-2 text-sm">
        {report ? (
          <>
            <p>Asked by <b>{report.reportedBy}</b> on <b>{formatManilaDateTime(report.reportedAt)}</b>.</p>
            {report.releasedAt ? <p className="rounded-lg bg-emerald-50 p-2.5 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200">Papers given to <b>{report.reportedBy}</b> on <b>{formatManilaDateTime(report.releasedAt)}</b>{report.releasedBy && <> by {report.releasedBy}</>}.</p>
              : <p className="text-muted-foreground">Waiting for the document officer to give the papers. The Sales Manager takes the car off PRICELIST and puts it on the sold units sheet.</p>}
            {report.note && <p className="text-muted-foreground">Note: {report.note}</p>}
            {!report.releasedAt && (report.reportedById === me.id || movesSoldUnits(me.role)) && <WithdrawSoldReport id={report.id} plate={plate} />}
          </>
        ) : (
          <>
            <p className="text-muted-foreground">When this car is sold, ask here: the document officer gets the request for the papers, and the Sales Manager moves the car to the sold units sheet.</p>
            <ReportSoldForm plate={plate} />
          </>
        )}
      </CardContent>
    </Card>
  );
}
