import { describe, expect, it } from "vitest";
import { disclaimerBeforeSearch, disclaimerParts, disclaimerText } from "@navnesok/core/labels";

describe("forbeholdet", () => {
  it("sier KI når den utvidede vurderingen er brukt", () => {
    const t = disclaimerText(true);
    expect(t).toContain("kunstig intelligens (KI)");
    expect(t).toContain("bare veiledende og ikke bindende");
    expect(t).toContain("profesjonell rådgiver");
    expect(t).toContain("send en søknad om registrering til Patentstyret");
  });

  it("sier faste regler, ikke KI, når bare regelvurderingen er brukt", () => {
    const t = disclaimerText(false);
    expect(t).toContain("faste regler");
    expect(t).not.toContain("KI");
    expect(t).toContain("ikke bindende");
  });

  it("lenketeksten er en del av setningen", () => {
    const p = disclaimerParts(true);
    expect(`${p.lead} ${p.body} ${p.link}${p.end}`).toBe(disclaimerText(true));
  });

  it("forsiden bruker framtid og følger valget av utvidet vurdering", () => {
    expect(disclaimerBeforeSearch(true).lead).toContain("lages automatisk med kunstig intelligens");
    expect(disclaimerBeforeSearch(false).lead).toContain("faste regler");
  });
});
