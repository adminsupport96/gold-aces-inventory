import { describe, expect, it } from "vitest";
import { changePasswordSchema } from "@/lib/forms";

const check = (current: string, password: string, confirm = password) => {
  const r = changePasswordSchema.safeParse({ current, password, confirm });
  return r.success ? "ok" : r.error.issues[0].message;
};

describe("changing my own password", () => {
  it("asks for the current password, a new one of 8 or more, typed twice, and different from the current one", () => {
    expect(check("12345678", "new-secret-1")).toBe("ok");
    expect(check("", "new-secret-1")).toBe("Enter your current password.");
    expect(check("12345678", "short")).toBe("Password must be at least 8 characters.");
    expect(check("12345678", "new-secret-1", "new-secret-2")).toBe("The two passwords are not the same.");
    expect(check("12345678", "12345678")).toBe("Choose a password different from the current one.");
  });
});
