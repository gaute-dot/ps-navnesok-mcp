import { isModelName, isProviderId, providerConfig } from "@navnesok/engine";
import { requireAdmin } from "@/lib/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

/**
 * GET /api/admin/models?provider=openai
 * Henter modellisten fra en OpenAI-kompatibel leverandør (GET /models). Brukes både som liste å
 * velge fra og som test av at nøkkel og adresse virker. Adressen kommer fra miljøvariablene, aldri
 * fra forespørselen.
 */
export async function GET(request: Request): Promise<Response> {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const id = new URL(request.url).searchParams.get("provider");
  if (!isProviderId(id) || id === "anthropic") {
    return Response.json({ error: "Ukjent leverandør." }, { status: 400, headers: noStore });
  }
  const cfg = providerConfig(id);
  if (!cfg) {
    return Response.json({ ok: false, error: "Leverandøren er ikke satt opp (mangler nøkkel eller adresse)." }, { headers: noStore });
  }
  try {
    const res = await fetch(`${cfg.baseUrl}/models`, {
      headers: cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {},
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      const error =
        res.status === 401 || res.status === 403
          ? "Leverandøren godtok ikke nøkkelen."
          : `Leverandøren svarte med status ${res.status}.`;
      return Response.json({ ok: false, status: res.status, error }, { headers: noStore });
    }
    const data = (await res.json()) as { data?: { id?: unknown }[]; models?: { name?: unknown }[] };
    // OpenAI-formatet har data[].id; eldre Ollama-versjoner svarer med models[].name.
    const ids = [...(data.data ?? []).map((m) => m.id), ...(data.models ?? []).map((m) => m.name)]
      .filter(isModelName)
      .sort()
      .slice(0, 200);
    return Response.json({ ok: true, models: ids }, { headers: noStore });
  } catch (e) {
    const timeout = e instanceof Error && e.name === "TimeoutError";
    return Response.json(
      { ok: false, error: timeout ? "Leverandøren svarte ikke innen 10 sekunder." : "Fikk ikke kontakt med leverandøren." },
      { headers: noStore },
    );
  }
}
