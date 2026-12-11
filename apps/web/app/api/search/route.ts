import { runSearch, validateRequest, type SearchEvent } from "@navnesok/engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * POST /api/search
 * Body: { query, description?, niceClasses?, sources?, tlds?, ai? }
 * Svar: NDJSON-strøm med én SearchEvent per linje.
 */
export async function POST(request: Request): Promise<Response> {
  let req;
  try {
    req = validateRequest(await request.json());
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Ugyldig forespørsel" }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const abort = new AbortController();
  request.signal.addEventListener("abort", () => abort.abort());

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: SearchEvent) => {
        if (abort.signal.aborted) return;
        controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      };
      try {
        await runSearch(req, emit, { signal: abort.signal });
      } catch (e) {
        emit({ type: "error", message: e instanceof Error ? e.message : String(e), recoverable: false });
      } finally {
        controller.close();
      }
    },
    cancel() {
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
}
