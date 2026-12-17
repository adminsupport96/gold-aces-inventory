import { z } from "zod";
import { usernameSchema } from "@/lib/username";

/**
 * Checks the forms run in the browser before anything is sent. The server actions repeat the same
 * checks, so these only give faster, friendlier feedback; they are not a security boundary.
 */
export const loginSchema = z.object({
  username: z.string().trim().min(1, "Enter your username."),
  password: z.string().min(1, "Enter your password."),
});

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(72, "Password is too long.");

const sameAs = (d: { password: string; confirm: string }) => d.password === d.confirm;
const SAME = { path: ["confirm"], message: "The two passwords are not the same." };

export const createUserSchema = z.object({
  fullName: z.string().trim().min(1, "Enter the person's name.").max(100, "That name is too long."),
  username: usernameSchema,
  password: passwordSchema,
  confirm: z.string().min(1, "Type the password again."),
  role: z.enum(["sales", "sales_manager", "buying", "documentation", "marketing", "marketing_manager", "admin", "super_admin"]),
}).refine(sameAs, SAME);

export const resetPasswordSchema = z.object({ password: passwordSchema, confirm: z.string().min(1, "Type the password again.") }).refine(sameAs, SAME);

/** A person changing their own password: the current one first, so an open phone left lying around cannot be taken over. */
export const changePasswordSchema = z.object({
  current: z.string().min(1, "Enter your current password."),
  password: passwordSchema,
  confirm: z.string().min(1, "Type the password again."),
}).refine(sameAs, SAME).refine((d) => d.password !== d.current, { path: ["password"], message: "Choose a password different from the current one." });
