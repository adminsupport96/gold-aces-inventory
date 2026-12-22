import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { navGroups } from "@/lib/navigation";

/** Everyone lands on the first page of their menu: Car Inventory, or the next one when it is hidden from them on the Users page. */
export default async function StartPage() {
  const user = await requireUser();
  redirect(navGroups(user.role, user.modules)[0]?.items[0]?.href ?? "/telegram");
}
