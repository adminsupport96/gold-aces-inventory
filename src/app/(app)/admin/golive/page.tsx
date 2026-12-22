import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requireSuper, requireModule } from "@/lib/auth";
import { ChecksPanel } from "./checks-panel";

export default function GoLivePage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Go-live check" description="Checks the settings, the database and the Drive folders. It changes nothing." />
      <Suspense fallback={<PageSkeleton />}><Content /></Suspense>
    </div>
  );
}

async function Content() {
  await requireSuper();
  await requireModule("sync");
  return <ChecksPanel />;
}
