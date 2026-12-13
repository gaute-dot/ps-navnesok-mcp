import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { trademarkNotes, type TrademarkHit } from "@navnesok/core";
import { MARK_TYPE_LABEL, statusLabel } from "@navnesok/core/labels";
import { extractCases, mapTrademark } from "@navnesok/mcp-servers";
import { markType } from "../packages/mcp-servers/src/servers/patentstyret";

describe("merketyper", () => {
  it("leser ST.97-kategorien, og beskrivelsen bare når kategorien mangler", () => {
    const cases: [Record<string, unknown>, string][] = [
      [{ markFeatureCategory: "Word" }, "ord"],
      [{ markFeatureCategory: "Stylized characters" }, "figur"],
      [{ markFeatureCategory: "Figurative" }, "figur"],
      [{ markFeatureCategory: "Combined" }, "kombinert"],
      [{ markFeatureDescription: "Combined/figurative mark" }, "kombinert"],
      [{ markFeatureCategory: "3-D" }, "form"],
      [{ markFeatureCategory: "Three dimensional" }, "form"],
      [{ markFeatureCategory: "Colour" }, "farge"],
      [{ markFeatureCategory: "Sound" }, "lyd"],
      [{ markFeatureCategory: "Position" }, "posisjon"],
      [{ markFeatureCategory: "Pattern" }, "monster"],
      [{ markFeatureCategory: "Motion" }, "bevegelse"],
      [{ markFeatureCategory: "Multimedia" }, "multimedia"],
      [{ markFeatureCategory: "Hologram" }, "hologram"],
      [{ markFeatureCategory: "Other" }, "annet"],
      [{ markFeatureCategory: "Lydmerke" }, "lyd"],
      [{ markFeatureCategory: "Word", markFeatureDescription: "Merket består av fargen rød" }, "ord"],
      [{}, ""],
    ];
    for (const [tm, want] of cases) expect([tm, markType(tm as never)]).toEqual([tm, want]);
  });

  it("har norsk etikett for alle typer", () => {
    expect(MARK_TYPE_LABEL.lyd).toBe("Lydmerke");
    expect(MARK_TYPE_LABEL.kombinert).toBe("Kombinert merke");
    expect(Object.keys(MARK_TYPE_LABEL)).toHaveLength(12);
  });

  it("et lydmerke fra registeret får typen og en merknad", () => {
    const raw = readFileSync("tests/fixtures/patentstyret-trademark-example.json", "utf8").replace(
      '"markFeatureDescription": "Combined/figurative mark"',
      '"markFeatureCategory": "Sound"',
    );
    const [c] = extractCases(JSON.parse(raw));
    const hit = mapTrademark(c!);
    expect(hit?.markType).toBe("lyd");
    expect(trademarkNotes(hit as TrademarkHit).map((n) => n.kind)).toContain("sound_mark");
  });
});

describe("status på norsk", () => {
  it("oversetter kjente koder og viser ukjente som de er", () => {
    expect(statusLabel("Registered")).toBe("Registrert");
    expect(statusLabel("Pending")).toBe("Under behandling");
    expect(statusLabel("Expired")).toBe("Utløpt");
    expect(statusLabel("Noe nytt")).toBe("Noe nytt");
    expect(statusLabel(undefined)).toBeUndefined();
  });
});

describe("registrert status", () => {
  it("et registrert merke uten registreringsnummer får ikke merknaden om søknad under behandling", () => {
    const hit = { source: "patentstyret", id: "x", name: "STRATOS", status: "Registered", active: true } as TrademarkHit;
    expect(trademarkNotes(hit).map((n) => n.kind)).not.toContain("pending");
    const pending = { ...hit, status: undefined } as TrademarkHit;
    expect(trademarkNotes(pending).map((n) => n.kind)).toContain("pending");
  });
});
