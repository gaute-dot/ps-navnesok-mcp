import { describe, expect, it } from "vitest";
import { classRelation, relatedClasses } from "@navnesok/core/nice";
import { compareHits, groupHits, reassess } from "@navnesok/core/results";
import type { CompanyHit, ScoredHit, Similarity, TrademarkHit } from "@navnesok/core";

const sim = (kind: Similarity["kind"], score: number): Similarity => ({ kind, score, reason: "" });

type TM = ScoredHit & TrademarkHit;
type CO = ScoredHit & CompanyHit;

function tm(id: string, classes: number[], o: Partial<TM> = {}): TM {
  const user = [30];
  return {
    source: "patentstyret",
    id,
    name: id.toUpperCase(),
    active: true,
    classes,
    similarity: sim("similar", 0.8),
    risk: "medium",
    matchedQuery: "x",
    classRelation: classRelation(user, classes),
    ...o,
  };
}

function co(id: string, industryCode: string | undefined, o: Partial<CO> = {}): CO {
  return {
    source: "brreg",
    id,
    name: id.toUpperCase(),
    orgnr: "123456789",
    industryCode,
    active: true,
    status: "aktiv",
    subunit: false,
    url: "https://virksomhet.brreg.no/",
    similarity: sim("similar", 0.8),
    risk: "medium",
    matchedQuery: "x",
    ...o,
  };
}

// En klasse som er nært beslektet med 30, og en som ikke er det.
const close30 = relatedClasses(30).find((r) => r.strength === "close")!.class;
const unrelated30 = [...Array(45).keys()].map((i) => i + 1).find((c) => classRelation([30], [c]) === "unrelated")!;

describe("groupHits", () => {
  const hits = [
    tm("andre", [unrelated30]),
    tm("samme", [30]),
    tm("beslektet", [close30]),
    tm("uten", []),
    tm("utlopt", [30], { active: false, risk: "none" }),
    tm("ulik", [30], { similarity: sim("different", 0.1) }),
  ];

  it("ordner aktive i samme, beslektet, uten og andre klasser, og ikke aktive til sist", () => {
    const groups = groupHits(hits, { classes: [30], onlyActive: false, onlyRelevant: false });
    expect(groups.map((g) => g.key)).toEqual(["same", "related", "unknown", "unrelated", "inactive"]);
    expect(groups.find((g) => g.key === "same")!.hits.map((h) => h.id)).toEqual(["samme", "ulik"]);
    expect(groups.find((g) => g.key === "unrelated")!.collapsed).toBe(true);
    expect(groups.filter((g) => g.collapsed).map((g) => g.key)).toEqual(["unrelated"]);
  });

  it("«Bare aktive» og «Skjul helt ulike» filtrerer bort treff", () => {
    const groups = groupHits(hits, { classes: [30], onlyActive: true, onlyRelevant: true });
    const ids = groups.flatMap((g) => g.hits.map((h) => h.id));
    expect(ids).not.toContain("utlopt");
    expect(ids).not.toContain("ulik");
    expect(groups.map((g) => g.key)).not.toContain("inactive");
  });

  it("uten valgte klasser blir alle aktive én gruppe", () => {
    const groups = groupHits(hits, { classes: [], onlyActive: false, onlyRelevant: true });
    expect(groups.map((g) => g.key)).toEqual(["active", "inactive"]);
    expect(groups[0]!.title).toBe("Aktive");
  });

  it("bruker bransjetitler for foretak", () => {
    const groups = groupHits([co("a", undefined), co("b", "56.101", { active: false, status: "slettet" })], {
      classes: [43],
      onlyActive: false,
      onlyRelevant: false,
    });
    expect(groups[0]!.title).toBe("Aktive med ukjent bransje");
    expect(groups.at(-1)!.title).toMatch(/^Ikke aktive/);
  });

  it("gir tomme grupper ikke med", () => {
    expect(groupHits([], { classes: [30], onlyActive: true, onlyRelevant: true })).toEqual([]);
  });
});

describe("compareHits", () => {
  it("sorterer etter risiko, så likhet, så navn", () => {
    const list = [
      tm("b", [30], { risk: "medium", similarity: sim("similar", 0.7) }),
      tm("a", [30], { risk: "medium", similarity: sim("similar", 0.7) }),
      tm("c", [30], { risk: "medium", similarity: sim("similar", 0.9) }),
      tm("d", [30], { risk: "high", similarity: sim("similar", 0.5) }),
    ];
    expect(list.sort(compareHits).map((h) => h.id)).toEqual(["d", "c", "a", "b"]);
  });
});

describe("reassess", () => {
  it("vurderer klasseforhold og risiko på nytt mot nye klasser", () => {
    const hit = tm("x", [unrelated30], { similarity: sim("identical", 1) });
    const before = reassess(hit, [30]);
    const after = reassess(hit, [unrelated30]);
    expect(before.classRelation).toBe("unrelated");
    expect(after.classRelation).toBe("same");
    expect(after.risk).toBe("high");
    expect(["low", "medium", "none"]).toContain(before.risk);
  });
  it("gir foretak bransjeforhold ut fra næringskoden", () => {
    // 56 (servering) svarer til klasse 43.
    expect(reassess(co("kafe", "56.101"), [43]).classRelation).toBe("same");
    expect(reassess(co("kafe", "56.101"), []).classRelation).toBe("unknown");
  });
  it("endrer ikke treffet det får inn", () => {
    const hit = tm("x", [30]);
    reassess(hit, [1]);
    expect(hit.classRelation).toBe("same");
  });
});
