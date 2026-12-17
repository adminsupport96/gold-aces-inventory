import { describe, expect, it } from "vitest";
import { loginEmail, usernameOf, usernameSchema } from "@/lib/username";

describe("logging in with a username", () => {
  it("a username is kept as name@users.mad.invalid; a typed email still works as it is", () => {
    expect(loginEmail(" Shyne ")).toBe("shyne@users.mad.invalid");
    expect(loginEmail("admin.support@dryve.ph")).toBe("admin.support@dryve.ph");
    expect(loginEmail("Rochelle@Gmail.com")).toBe("rochelle@gmail.com");
  });
  it("shows the username of a username account, and the email of an older one", () => {
    expect(usernameOf("jade@users.mad.invalid")).toBe("jade");
    expect(usernameOf("rochellegoldaces@gmail.com")).toBe("rochellegoldaces@gmail.com");
  });
  it("a username is 3 to 30 letters, digits, dots, dashes or underscores, saved in small letters", () => {
    expect(usernameSchema.parse(" Franceska ")).toBe("franceska");
    expect(usernameSchema.parse("rochelle.docs")).toBe("rochelle.docs");
    for (const bad of ["ab", "has space", "x@y", ".dot", "a".repeat(31)]) expect(usernameSchema.safeParse(bad).success).toBe(false);
  });
});
