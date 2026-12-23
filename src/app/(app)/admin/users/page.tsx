import { Suspense } from "react";
import { Users } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { Pill, type Tone } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModule } from "@/lib/auth";
import { ROLE_LABELS, isAdmin as adminRole, isSuper, roleFromDb, type Role } from "@/lib/roles";

const PILL_TONE: Partial<Record<Role, Tone>> = { buying: "blue", documentation: "emerald", marketing: "purple", marketing_manager: "purple" };
import { canManageUser } from "@/lib/user-rules";
import { createAdminClient } from "@/lib/supabase/admin";
import { CardIcon } from "../../documents/[plate]/card-icon";
import { AccessDialog } from "./access-dialog";
import { ActiveToggle } from "./active-toggle";
import { AddUserButton } from "./add-user-button";
import { ResetPasswordDialog } from "./reset-password-dialog";
import { usernameOf } from "@/lib/username";
import { RoleSelect } from "./role-select";

export default function UsersPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Users" description="Create accounts, set roles and access, reset passwords." />
      <Suspense fallback={<PageSkeleton />}>
        <UsersContent />
      </Suspense>
    </div>
  );
}

/** An account is switched off while its ban date is in the future. */
const isBanned = (until?: string | null) => !!until && Date.parse(until) > Date.now();

async function UsersContent() {
  const me = await requireModule("users");
  const isAdmin = isSuper(me.role); // only a Super Admin makes or changes Admins and Super Admins

  const admin = createAdminClient();
  const [{ data: authUsers, error }, profiles] = await Promise.all([
    admin.auth.admin.listUsers({ perPage: 1000 }),
    admin.from("profiles").select("id, full_name, role, module_grants, module_denies"),
  ]);
  if (error || profiles.error) return <p className="text-destructive">Could not load users.</p>;

  const profileById = new Map((profiles.data ?? []).map((p) => [p.id, p]));
  const accessReady = true; // the access columns exist since migration 18
  const accessById = profileById;
  const users = authUsers.users
    .map((u) => {
      const profile = profileById.get(u.id), access = accessById.get(u.id);
      return {
        id: u.id, email: u.email ?? "", name: profile?.full_name ?? u.email ?? "", role: roleFromDb(profile?.role),
        grants: access?.module_grants ?? [], denies: access?.module_denies ?? [],
        disabled: isBanned(u.banned_until),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-3"><CardIcon tint="bg-blue-600"><Users /></CardIcon><span className="flex-1">All users ({users.length})</span><AddUserButton canMakeAdmin={isAdmin} /></CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <ul className="-my-2 divide-y">
          {users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-sm font-medium">{u.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}</span>
                <span className="min-w-0"><span className="block truncate font-medium">{u.name}</span><span className="block truncate text-sm text-muted-foreground">{usernameOf(u.email)}</span></span>
                <div className="flex flex-wrap gap-1.5">
                  {isSuper(u.role) ? <Badge>Super Admin</Badge> : adminRole(u.role) ? <Badge variant="secondary">Admin</Badge> : <Pill tone={PILL_TONE[u.role] ?? "grey"}>{ROLE_LABELS[u.role]}</Pill>}
                  {u.disabled && <Pill tone="red">Disabled</Pill>}
                </div>
              </div>
              {canManageUser(me.role, u.role) ? (
                <div className="flex flex-wrap items-center gap-2">
                  <RoleSelect userId={u.id} role={u.role} canMakeAdmin={isAdmin} />
                  {isAdmin && accessReady && <AccessDialog userId={u.id} name={u.name} role={u.role} grants={u.grants} denies={u.denies} locked={u.id === me.id} />}
                  <ResetPasswordDialog userId={u.id} name={u.name} />
                  <ActiveToggle userId={u.id} name={u.name} active={!u.disabled} self={u.id === me.id} />
                </div>
              ) : <p className="text-xs text-muted-foreground">Only an Admin can change an Admin.</p>}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
