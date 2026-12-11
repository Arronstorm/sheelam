import { describe, expect, it } from "vitest";
import { suggestEmail } from "./email";

describe("suggestEmail", () => {
  it("catches typos in common providers", () => {
    expect(suggestEmail("riya@gmai.com")).toBe("riya@gmail.com");
    expect(suggestEmail("riya@gmial.com")).toBe("riya@gmail.com");
    expect(suggestEmail("riya@gmail.con")).toBe("riya@gmail.com");
    expect(suggestEmail("riya@g.com")).toBeNull(); // too far from anything to guess
    expect(suggestEmail("Riya@Hotmial.com")).toBe("Riya@hotmail.com");
    expect(suggestEmail("x@outlok.com")).toBe("x@outlook.com");
    expect(suggestEmail("x@yaho.com")).toBe("x@yahoo.com");
  });
  it("leaves real addresses alone", () => {
    expect(suggestEmail("riya@gmail.com")).toBeNull();
    expect(suggestEmail("me@company.in")).toBeNull();
    expect(suggestEmail("me@example.org")).toBeNull();
    expect(suggestEmail("me@me.com")).toBeNull();
    expect(suggestEmail("not-an-email")).toBeNull();
    expect(suggestEmail("@gmai.com")).toBeNull();
  });
});
