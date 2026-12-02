import { describe, expect, it } from "vitest";
import { cn } from "../utils";

describe("cn", () => {
  it("resolves Tailwind class-override conflicts via tailwind-merge", () => {
    expect(cn("h-8 w-8", "h-9 w-9")).toBe("h-9 w-9");
    expect(cn("h-9 w-9", "size-8")).toBe("size-8");
    expect(cn("min-h-8 px-2", "min-h-11 px-4")).toBe("min-h-11 px-4");
  });
});
