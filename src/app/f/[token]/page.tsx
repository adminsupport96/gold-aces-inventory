import type { Metadata } from "next";
import { Suspense } from "react";
import { ownersOnCr, SELLER_KEYS } from "@/lib/docs/seller";
import { plateOfSellerToken, sellerSecret } from "@/lib/docs/seller-link";
import { loadAbout, loadSeller } from "@/lib/docs/seller-server";
import { loadCar } from "@/lib/docs/service";
import { SellerAnswersForm } from "./form";

// The seller's page (18 Dec 2026): opened from the seller's link, no login, and nothing on it names the company or the app.
export const metadata: Metadata = { title: { absolute: "Your details" }, description: null, applicationName: null, icons: null, manifest: null, appleWebApp: null, robots: { index: false, follow: false } };

function Note({ title, text }: { title: string; text: string }) {
  return <Shell><h1 className="text-xl font-semibold">{title}</h1><p className="text-sm text-muted-foreground">{text}</p></Shell>;
}
function Shell({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto w-full max-w-md space-y-4 px-5 py-10">{children}</main>;
}

type Params = { params: Promise<{ token: string }> };
export default function SellerPage({ params }: Params) {
  return <Suspense><Content params={params} /></Suspense>;
}

async function Content({ params }: Params) {
  const { token } = await params;
  const plate = plateOfSellerToken(token, sellerSecret());
  const car = plate ? await loadCar(plate).catch(() => null) : null;
  if (!car) return <Note title="Link not valid" text="This link has expired or is not valid. Ask for a new one." />;
  const [view, about] = await Promise.all([loadSeller(car), loadAbout(plate!)]);
  if (!view.hasRecord) return <Note title="Link not valid" text="This link has expired or is not valid. Ask for a new one." />;
  const second = ownersOnCr(view.start.name)[1]; // the CR names two owners: the second is offered
  const carLine = [view.car.make_type, view.car.plate_no].filter(Boolean).join(" · ");
  return (
    <Shell>
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">Your details</h1>
        <p className="text-sm text-muted-foreground">For the sale of your car{carLine ? `: ${carLine}` : ""}. Please check each detail and fill in what is missing.</p>
        {view.start.name && <p className="pt-2 text-sm">Registered owner: <b>{view.start.name}</b></p>}
      </div>
      <SellerAnswersForm token={token} who={view.who} co={view.co ?? (second ? { name: second } : null)} coKnown={!!view.co} asked={SELLER_KEYS} start={{ ...view.start, ...(view.answers ?? {}) }} about={{ ...about, note: "", ...(view.answers?.about ?? {}) }} /* the staff's own note is never shown to the seller */ />
    </Shell>
  );
}
