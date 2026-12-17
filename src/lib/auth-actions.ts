"use server";

import { redirect } from "next/navigation";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { requireUser } from "@/lib/auth";
import { changePasswordSchema } from "@/lib/forms";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

/** Anyone signed in changes their own password, after typing the current one. */
export async function changeMyPassword(form: FormData): Promise<{ ok: boolean; message: string }> {
  const me = await requireUser();
  const parsed = changePasswordSchema.safeParse({ current: form.get("current"), password: form.get("password"), confirm: form.get("confirm") });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };

  // the login as it is now (a session from before a username change still carries the old email)
  const admin = createAdminClient();
  const email = (await admin.auth.admin.getUserById(me.id)).data.user?.email ?? me.email;
  // check the current password on a throwaway client, so the person's own session is left as it is
  const check = createPlainClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: wrong } = await check.auth.signInWithPassword({ email, password: parsed.data.current });
  if (wrong) return { ok: false, message: /rate|too many/i.test(wrong.message) ? "Too many tries. Wait a few minutes and try again." : "Your current password is not right." };
  await check.auth.signOut({ scope: "local" }); // drop the check's own sign-in

  const { error } = await admin.auth.admin.updateUserById(me.id, { password: parsed.data.password });
  if (error) return { ok: false, message: "Could not change the password. Try again." };
  await admin.from("audit_logs").insert({ actor_id: me.id, action: "user.change_password", entity: "user", entity_id: me.id });
  return { ok: true, message: "Your password is changed. Use the new one next time you log in." };
}
