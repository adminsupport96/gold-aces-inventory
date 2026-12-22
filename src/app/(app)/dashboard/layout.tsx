import { PageHeader } from "@/components/layout/page-header";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description="Live numbers from Add a car and Car Inventory." />
      {children}
    </div>
  );
}
