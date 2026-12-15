"use client";

import type { CompanyHit, DomainHit, RiskLevel, TrademarkHit } from "@navnesok/core";
import { companyStatusLabel, labelsFor, ruleText, statusLabel } from "@navnesok/core/labels";
import { signFactors, trademarkNotes } from "@navnesok/core/legal";
import { classRelationLabel } from "@navnesok/core/nice";
import { useLang, useT } from "@/lib/i18n";
import { BRREG_HOSTS, PATENTSTYRET_HOSTS, safeHttpsUrl } from "@navnesok/core/url";
import type { ConflictFactors } from "@navnesok/engine";
import type { Hit } from "./useSearch";
import { useSnNames } from "./useSnNames";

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
  const lang = useLang();
  const t = useT();
  const sn = useSnNames(lang);
  const { MATCH_LABEL, RISK_LABEL, MARK_TYPE_LABEL } = labelsFor(lang);
  const why = reason && (reason === hit.similarity.reason ? ruleText(reason, lang) : reason);
  const tag = (
    <span className={`tag tag--${risk}`}>{risk === "none" ? MATCH_LABEL[hit.similarity.kind] : RISK_LABEL[risk]}</span>
  );
  if (hit.source === "patentstyret") {
    const tm = hit as Hit & TrademarkHit;
    return (
      <article className={`card card--${risk}`}>
        <div>
          <span className="tag tag--source">{t.trademark}</span>{" "}
          {tm.markType && (
            <>
              <span className={`tag tag--marktype${tm.markType === "lyd" ? " tag--sound" : ""}`}>{MARK_TYPE_LABEL[tm.markType]}</span>{" "}
            </>
          )}
          {tm.classRelation && tm.classRelation !== "unknown" && (
            <>
              <span className={`tag ${tm.classRelation === "same" || tm.classRelation === "related" ? "tag--medium" : "tag--muted"}`}>
                {classRelationLabel(tm.classRelation, lang)}
              </span>{" "}
            </>
          )}
          {hit.via === "ai" && <span className="tag tag--ai">{t.fromVariants}</span>}
          <h3 style={{ marginTop: 8 }}>{tm.name}</h3>
          <ul className="facts">
            <li>{MATCH_LABEL[tm.similarity.kind]}</li>
            {tm.status && <li>{t.status}: {statusLabel(tm.status, lang)}</li>}
            {tm.classes.length > 0 && <li>{t.classes(tm.classes)}</li>}
            {tm.owner && <li>{t.owner}: {tm.owner}</li>}
            {tm.applicationNumber && <li>{t.applicationNo} {tm.applicationNumber}</li>}
          </ul>
          {why && <p className="reason">{why}</p>}
          <Factors hit={tm} factors={factors} query={query} />
          {trademarkNotes(tm, undefined, lang).length > 0 && (
            <ul className="notes">
              {trademarkNotes(tm, undefined, lang).map((n) => (
                <li key={n.kind}>{n.text}</li>
              ))}
            </ul>
          )}
        </div>
        <div className="aside">
          {tag}
          {safeHttpsUrl(tm.imageUrl, PATENTSTYRET_HOSTS) && <img className="mark" src={safeHttpsUrl(tm.imageUrl, PATENTSTYRET_HOSTS)} alt={t.markImage(tm.name)} loading="lazy" />}
          {tm.url && (
            <a href={safeHttpsUrl(tm.url, PATENTSTYRET_HOSTS) ?? "https://search.patentstyret.no/"} target="_blank" rel="noreferrer">
              {tm.markType === "lyd" ? t.listenSound : t.viewCase}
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
          <span className="tag tag--source">{c.subunit ? t.subunit : t.company}</span>{" "}
          {c.classRelation && c.classRelation !== "unknown" && (
            <>
              <span className={`tag ${c.classRelation === "same" || c.classRelation === "related" ? "tag--medium" : "tag--muted"}`}>
                {c.classRelation === "same" ? t.industry.same : c.classRelation === "related" ? t.industry.related : t.industry.other}
              </span>{" "}
            </>
          )}
          {hit.via === "ai" && <span className="tag tag--ai">{t.fromVariants}</span>}
          <h3 style={{ marginTop: 8 }}>{c.name}</h3>
          <ul className="facts">
            <li>{MATCH_LABEL[c.similarity.kind]}</li>
            <li>{t.orgNo}{"\u00a0"}{c.orgnr.replace(/(\d{3})(\d{3})(\d{3})/, "$1\u00a0$2\u00a0$3")}</li>
            {c.orgForm && <li>{sn?.orgFormEn(c.orgFormCode, c.orgForm) ?? c.orgForm}</li>}
            {c.municipality && <li>{c.municipality}</li>}
            {c.industry && <li>{sn?.industryEn(c.industryCode, c.industry) ?? c.industry}</li>}
            {c.status !== "aktiv" && <li>{t.status}: {companyStatusLabel(c.status, lang)}</li>}
          </ul>
          {why && <p className="reason">{why}</p>}
        </div>
        <div className="aside">
          {tag}
          <a href={safeHttpsUrl(c.url, BRREG_HOSTS) ?? `https://virksomhet.brreg.no/nb/oppslag/enheter/${encodeURIComponent(c.orgnr)}`} target="_blank" rel="noreferrer">
            {t.viewBrreg}
          </a>
        </div>
      </article>
    );
  }
  const d = hit as Hit & DomainHit;
  return (
    <article className={`card card--${risk}`}>
      <div>
        <span className="tag tag--source">{t.domain}</span>
        <h3 style={{ marginTop: 8 }}>{d.domain}</h3>
        {why && <p className="reason">{why}</p>}
      </div>
      <div className="aside">{tag}</div>
    </article>
  );
}

/** Faktorene i forvekslingsvurderingen: fra AI-en hvis den har vurdert treffet, ellers regelbasert. */
function Factors({ hit, factors, query }: { hit: Hit & TrademarkHit; factors?: ConflictFactors; query?: string }) {
  const lang = useLang();
  const t = useT();
  const { LEVEL_LABEL, GOODS_LABEL, STRENGTH_LABEL } = labelsFor(lang);
  const rules = query ? signFactors(query, hit.name, hit.similarity) : undefined;
  const rows: [string, string][] = factors
    ? [
        [t.factor.visual, LEVEL_LABEL[factors.visual]],
        [t.factor.aural, LEVEL_LABEL[factors.aural]],
        [t.factor.conceptual, LEVEL_LABEL[factors.conceptual]],
        [t.factor.goods, GOODS_LABEL[factors.goodsServices]],
        [t.factor.earlier, STRENGTH_LABEL[factors.earlierMarkStrength]],
      ]
    : rules
      ? [
          [t.factor.visual, LEVEL_LABEL[rules.visual]],
          [t.factor.aural, LEVEL_LABEL[rules.aural]],
          [t.factor.conceptual, LEVEL_LABEL.unknown],
          [t.factor.goods, classRelationLabel(hit.classRelation ?? "unknown", lang).toLowerCase()],
        ]
      : [];
  if (!rows.length) return null;
  return (
    <dl className="factors" aria-label={t.confusion}>
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
