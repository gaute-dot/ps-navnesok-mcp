/** Forespørselen er større enn grensen for ruten. */
export class BodyTooLargeError extends Error {
  constructor(readonly limit: number) {
    super(`Forespørselen er for stor (over ${limit} byte).`);
  }
}

/**
 * Leser forespørselen som tekst, men slutter å lese så snart den passerer `maxBytes`.
 * Slik kan ingen få serveren til å holde en stor forespørsel i minnet før den avvises.
 */
export async function readTextLimited(request: Request, maxBytes: number): Promise<string> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) throw new BodyTooLargeError(maxBytes);
  if (!request.body) return "";

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new BodyTooLargeError(maxBytes);
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    all.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(all);
}

/** Som `readTextLimited`, og tolker teksten som JSON. Kaster SyntaxError ved ugyldig JSON. */
export async function readJsonLimited(request: Request, maxBytes: number): Promise<unknown> {
  return JSON.parse(await readTextLimited(request, maxBytes));
}
