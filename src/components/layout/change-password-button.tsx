"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/shared/form-field";
import { PasswordInput } from "@/components/shared/password-input";
import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { Button } from "@/components/ui/button";
import { changeMyPassword } from "@/lib/auth-actions";
import { changePasswordSchema } from "@/lib/forms";
import { useActionForm } from "@/lib/use-action-form";

/** Change my password: an icon in the side menu; the phone's More draws its own row (`trigger`). */
export function ChangePasswordButton({ trigger }: { trigger?: (open: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const { form, onSubmit, serverError, pending } = useActionForm({
    schema: changePasswordSchema,
    defaultValues: { current: "", password: "", confirm: "" },
    run: changeMyPassword,
    onSuccess: (message) => {
      toast.success(message);
      form.reset();
      setOpen(false);
    },
  });
  const { register, formState: { errors } } = form;

  return (
    <>
      {trigger
        ? trigger(() => setOpen(true))
        : <Button type="button" variant="ghost" size="icon" aria-label="Change my password" title="Change my password" onClick={() => setOpen(true)}><KeyRound /></Button>}
      <ResponsiveDialog open={open} onOpenChange={setOpen} title="Change my password" description="Type your current password, then the new one twice.">
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <FormField id="my-pw-current" label="Current password" error={errors.current?.message}>
            <PasswordInput id="my-pw-current" autoComplete="current-password" aria-invalid={!!errors.current} {...register("current")} />
          </FormField>
          <FormField id="my-pw-new" label="New password" error={errors.password?.message} hint="At least 8 characters. Keep it to yourself.">
            <PasswordInput id="my-pw-new" autoComplete="new-password" aria-invalid={!!errors.password} {...register("password")} />
          </FormField>
          <FormField id="my-pw-confirm" label="Confirm new password" error={errors.confirm?.message}>
            <PasswordInput id="my-pw-confirm" autoComplete="new-password" aria-invalid={!!errors.confirm} {...register("confirm")} />
          </FormField>
          {serverError && <p role="alert" className="text-sm text-destructive">{serverError}</p>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Change password"}</Button>
          </div>
        </form>
      </ResponsiveDialog>
    </>
  );
}
