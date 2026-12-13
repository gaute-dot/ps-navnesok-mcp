"use client";

import { useT } from "@/lib/i18n";

export function Intro() {
  const t = useT();
  return (
    <section className="section" style={{ marginTop: 0 }}>
      <h2>{t.introTitle}</h2>
      <div className="suggestions" style={{ marginTop: 24 }}>
        {t.intro.map(([title, text]) => (
          <div key={title} className="suggestion">
            <h3>{title}</h3>
            <p>{text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
