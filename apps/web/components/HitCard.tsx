import type { CompanyHit, DomainHit, RiskLevel, TrademarkHit } from "@navnesok/core";
import { GOODS_LABEL, LEVEL_LABEL, MARK_TYPE_LABEL, MATCH_LABEL, RISK_LABEL, STRENGTH_LABEL, statusLabel } from "@navnesok/core/labels";
import { signFactors, trademarkNotes } from "@navnesok/core/legal";
import { CLASS_RELATION_LABEL } from "@navnesok/core/nice";
import { BRREG_HOSTS, PATENTSTYRET_HOSTS, safeHttpsUrl } from "@navnesok/core/url";
import type { ConflictFactors } from "@navnesok/engine";
import type { Hit } from "./useSearch";

export function HitCard({
  hit,
  risk,
  reason,
  factors,
  query,
}: {
  hit: Hit;
  risk: RiskLevel;
  reason?: string;
  factors?: ConflictFactors;
  query?: string;
}) {
  const tag = (
    <span className={`tag tag--${risk}`}>{risk === "none" ? MATCH_LABEL[hit.similarity.kind] : RISK_LABEL[risk]}</span>
  );
  if (hit.source === "patentstyret") {
    const t = hit as Hit & TrademarkHit;
    return (
      <article className={`card card--${risk}`}>
        <div>
          <span className="tag tag--source">Varemerke</span>{" "}
          {t.markType && (
            <>
              <span className={`tag tag--marktype${t.markType === "lyd" ? " tag--sound" : ""}`}>{MARK_TYPE_LABEL[t.markType]}</span>{" "}
            </>
          )}
          {t.classRelation && t.classRelation !== "unknown" && (
            <>
              <span className={`tag ${t.classRelation === "same" || t.classRelation === "related" ? "tag--medium" : "tag--muted"}`}>
                {CLASS_RELATION_LABEL[t.classRelation]}
              </span>{" "}
            </>
          )}
          {hit.via === "ai" && <span className="tag tag--ai">Fra variantsøk</span>}
          <h3 style={{ marginTop: 8 }}>{t.name}</h3>
          <ul className="facts">
            <li>{MATCH_LABEL[t.similarity.kind]}</li>
            {t.status && <li>Status: {statusLabel(t.status)}</li>}
            {t.classes.length > 0 && <li>Klasse {t.classes.join(", ")}</li>}
            {t.owner && <li>Innehaver: {t.owner}</li>}
            {t.applicationNumber && <li>Søknadsnr. {t.applicationNumber}</li>}
          </ul>
          {reason && <p className="reason">{reason}</p>}
          <Factors hit={t} factors={factors} query={query} />
          {trademarkNotes(t).length > 0 && (
            <ul className="notes">
              {trademarkNotes(t).map((n) => (
                <li key={n.kind}>{n.text}</li>
              ))}
            </ul>
          )}
        </div>
        <div className="aside">
          {tag}
          {safeHttpsUrl(t.imageUrl, PATENTSTYRET_HOSTS) && <img className="mark" src={safeHttpsUrl(t.imageUrl, PATENTSTYRET_HOSTS)} alt={`Merkebilde for ${t.name}`} loading="lazy" />}
          {t.url && (
            <a href={safeHttpsUrl(t.url, PATENTSTYRET_HOSTS) ?? "https://search.patentstyret.no/"} target="_blank" rel="noreferrer">
              {t.markType === "lyd" ? "Hør lydmerket hos Patentstyret" : "Se saken hos Patentstyret"}
            </a>
          )}
        </div>
      </article>
    );
  }
  if (hit.source === "brreg") {
    const c = hit as Hit & CompanyHit;
    return (
      <article className={`card card--${risk}`}>
        <div>
          <span className="tag tag--source">{c.subunit ? "Underenhet" : "Foretak"}</span>{" "}
          {c.classRelation && c.classRelation !== "unknown" && (
            <>
              <span className={`tag ${c.classRelation === "same" || c.classRelation === "related" ? "tag--medium" : "tag--muted"}`}>
                {c.classRelation === "same" ? "Samme bransje" : c.classRelation === "related" ? "Beslektet bransje" : "Annen bransje"}
              </span>{" "}
            </>
          )}
          {hit.via === "ai" && <span className="tag tag--ai">Fra variantsøk</span>}
          <h3 style={{ marginTop: 8 }}>{c.name}</h3>
          <ul className="facts">
            <li>{MATCH_LABEL[c.similarity.kind]}</li>
            <li>Org.nr.{"\u00a0"}{c.orgnr.replace(/(\d{3})(\d{3})(\d{3})/, "$1\u00a0$2\u00a0$3")}</li>
            {c.orgForm && <li>{c.orgForm}</li>}
            {c.municipality && <li>{c.municipality}</li>}
            {c.industry && <li>{c.industry}</li>}
            {c.status !== "aktiv" && <li>Status: {c.status}</li>}
          </ul>
          {reason && <p className="reason">{reason}</p>}
        </div>
        <div className="aside">
          {tag}
          <a href={safeHttpsUrl(c.url, BRREG_HOSTS) ?? `https://virksomhet.brreg.no/nb/oppslag/enheter/${encodeURIComponent(c.orgnr)}`} target="_blank" rel="noreferrer">
            Se i Brønnøysundregistrene
          </a>
        </div>
      </article>
    );
  }
  const d = hit as Hit & DomainHit;
  return (
    <article className={`card card--${risk}`}>
      <div>
        <span className="tag tag--source">Domene</span>
        <h3 style={{ marginTop: 8 }}>{d.domain}</h3>
        {reason && <p className="reason">{reason}</p>}
      </div>
      <div className="aside">{tag}</div>
    </article>
  );
}

/** Faktorene i forvekslingsvurderingen: fra AI-en hvis den har vurdert treffet, ellers regelbasert. */
function Factors({ hit, factors, query }: { hit: Hit & TrademarkHit; factors?: ConflictFactors; query?: string }) {
  const rules = query ? signFactors(query, hit.name, hit.similarity) : undefined;
  const rows: [string, string][] = factors
    ? [
        ["Skrift", LEVEL_LABEL[factors.visual]],
        ["Lyd", LEVEL_LABEL[factors.aural]],
        ["Betydning", LEVEL_LABEL[factors.conceptual]],
        ["Varer og tjenester", GOODS_LABEL[factors.goodsServices]],
        ["Det eldre merket", STRENGTH_LABEL[factors.earlierMarkStrength]],
      ]
    : rules
      ? [
          ["Skrift", LEVEL_LABEL[rules.visual]],
          ["Lyd", LEVEL_LABEL[rules.aural]],
          ["Betydning", LEVEL_LABEL.unknown],
          ["Varer og tjenester", CLASS_RELATION_LABEL[hit.classRelation ?? "unknown"].toLowerCase()],
        ]
      : [];
  if (!rows.length) return null;
  return (
    <dl className="factors" aria-label="Forvekslingsvurdering">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
