import { describe, expect, it } from "vitest";
import { clampDescription, DESCRIPTION_MAX, fitTitle, shortPlaceName, TITLE_MAX } from "./meta";

describe("fitTitle", () => {
  it("keeps the first wording that fits with the site suffix", () => {
    expect(fitTitle(["Rooms for Rent in Pune"])).toBe("Rooms for Rent in Pune");
    expect(
      fitTitle([
        "Rooms for Rent in Greater Noida West, Gautam Buddha Nagar (Noida)",
        "Rooms for Rent in Greater Noida West, Noida",
      ]),
    ).toBe("Rooms for Rent in Greater Noida West, Noida");
  });

  it("cuts the last wording at a word when nothing fits", () => {
    const title = fitTitle(["A very long listing title that keeps going and going and going forever"]);
    expect(title.length + " | RoomBazar".length).toBeLessThanOrEqual(TITLE_MAX);
    expect(title.endsWith("…")).toBe(true);
    expect(title).not.toMatch(/\s…$/);
  });
});

describe("clampDescription", () => {
  it("leaves short text alone and cuts long text to the limit", () => {
    expect(clampDescription("Short.")).toBe("Short.");
    const long = clampDescription("word ".repeat(60));
    expect(long.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    expect(long.endsWith("word…")).toBe(true);
  });
});

describe("shortPlaceName", () => {
  it("swaps a long district name for its bracketed city and keeps short ones", () => {
    expect(shortPlaceName("Gautam Buddha Nagar (Noida)")).toBe("Noida");
    expect(shortPlaceName("Gurugram (Gurgaon)")).toBe("Gurugram");
    expect(shortPlaceName("Pune")).toBe("Pune");
  });
});
