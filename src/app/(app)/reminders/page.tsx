import { Suspense } from "react";
import Link from "next/link";
import { CircleCheck, Clock, FileText, ShieldCheck, TriangleAlert, X } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { Button } from "@/components/ui/button";
import { requireModule } from "@/lib/auth";
import { answersFinancing, cancelsDeals, isSuper } from "@/lib/roles";
import { remindersFor } from "@/lib/data";
import { manilaToday } from "@/lib/dates";
import { loadFinancing } from "@/lib/deal/financing-server";
import type { Notification } from "@/lib/deal/status";
import { CardIcon } from "../documents/[plate]/card-icon";
import { Financing } from "./financing";
import { SendReminderButton } from "./send-buttons";

const ICONS = { warn: TriangleAlert, clock: Clock, file: FileText, shield: ShieldCheck, x: X } as const;
const TONE = { red: "bg-red-600", amber: "bg-orange-600" } as const;

export default function RemindersPage() {
  return <Suspense fallback={<PageSkeleton />}><Content /></Suspense>;
}

function Group({ title, items }: { title: string; items: Notification[] }) {
  if (!items.length) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-base font-medium">{title}</h2>
      <div className="overflow-hidden rounded-xl ring-1 ring-foreground/10">
        {items.map((n) => {
          const Icon = ICONS[n.icon];
          return (
            <div key={n.key} className="flex items-center gap-3 border-t p-4 first:border-t-0 max-sm:flex-wrap">
              <CardIcon tint={TONE[n.level]}><Icon /></CardIcon>
              <div className="min-w-0 flex-1 max-sm:basis-[calc(100%-3rem)]"><p className="font-medium">{n.title}</p><p className="text-sm text-muted-foreground">{n.detail}</p></div>
              <div className="flex items-center gap-1.5 max-sm:pl-11"><SendReminderButton itemKey={n.key} /><Button size="sm" variant="ghost" nativeButton={false} render={<Link href={`/documents/${n.dealId}?tab=sale`} />}>Open car</Button></div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

async function Content() {
  const user = await requireModule("reminders");
  const [list, financing] = await Promise.all([remindersFor(), answersFinancing(user.role) && cancelsDeals(user.role) && user.modules.includes("deals") ? loadFinancing() : []]);
  return (
    <div className="space-y-6">
      <PageHeader title="Reminders" description="What needs a follow-up. Also sent to your Telegram at 8:00 every morning."
        actions={list.length > 0 ? <SendReminderButton label="Send all to my Telegram" /> : undefined} />
      <div className="space-y-6">
        <Financing rows={financing} today={manilaToday()} />
        {list.length === 0 ? !financing.length && <EmptyState icon={CircleCheck} title="Nothing needs attention" description="Overdue balances, balances due soon and sales waiting for financing show here." /> : (
          <>
            <Group title="Needs action now" items={list.filter((n) => n.level === "red")} />
            <Group title="Coming up" items={list.filter((n) => n.level === "amber")} />
          </>
        )}
        {isSuper(user.role) && <p className="text-sm text-muted-foreground">The Super Admin sets when reminders go out in <Link href="/settings" className="underline">Settings</Link>.</p>}
      </div>
    </div>
  );
}
