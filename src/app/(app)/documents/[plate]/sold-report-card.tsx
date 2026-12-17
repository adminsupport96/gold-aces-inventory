import { Tags } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatManilaDateTime } from "@/lib/dates";
import { movesSoldUnits, type Role } from "@/lib/roles";
import { openReportOf } from "@/lib/sold/to-move-server";
import { ReportSoldForm, WithdrawSoldReport } from "../../sold/sold-report-buttons";

/** "Tell the Sales Manager it's sold" (17 Dec 2026): who told and when, kept and shown; the Sales Manager moves the car between the sheets. */
export async function SoldReportCard({ plate, me }: { plate: string; me: { id: string; role: Role } }) {
  const report = await openReportOf(plate).catch(() => null);
  return (
    <Card id="sold-report">
      <CardHeader><CardTitle className="flex items-center gap-2"><Tags className="size-5" aria-hidden /> Sold? Tell the Sales Manager</CardTitle></CardHeader>
      <CardContent className="space-y-2 text-sm">
        {report ? (
          <>
            <p>Told the Sales Manager on <b>{formatManilaDateTime(report.reportedAt)}</b> by <b>{report.reportedBy}</b>. The Sales Manager takes it off PRICELIST and puts it on the sold units sheet.</p>
            {report.note && <p className="text-muted-foreground">Note: {report.note}</p>}
            {(report.reportedById === me.id || movesSoldUnits(me.role)) && <WithdrawSoldReport id={report.id} plate={plate} />}
          </>
        ) : (
          <>
            <p className="text-muted-foreground">When this car is sold, tell the Sales Manager here: they get a Telegram message with your name and the time, and take the car off PRICELIST and onto the sold units sheet.</p>
            <ReportSoldForm plate={plate} />
          </>
        )}
      </CardContent>
    </Card>
  );
}
