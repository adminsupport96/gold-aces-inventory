import { PageHeader } from "@/components/layout/page-header";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description="From Gold Aces' own records: the cars added in Add a car and kept in Car Inventory. It is up to date each time you open it; nothing is typed here." />
      {children}
    </div>
  );
}
