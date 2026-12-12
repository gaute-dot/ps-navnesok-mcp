import { storeFromEnv, type KvStore } from "@navnesok/engine";

let store: KvStore | undefined;
let lastErrorLog = 0;

/** Én lagring per serverinstans. Redis-feil logges høyst én gang i minuttet. */
export function getStore(): KvStore {
  store ??= storeFromEnv(process.env, (e) => {
    if (Date.now() - lastErrorLog > 60_000) {
      lastErrorLog = Date.now();
      console.warn(JSON.stringify({ event: "store_error", message: e instanceof Error ? e.message : String(e) }));
    }
  });
  return store;
}
