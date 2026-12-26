declare global {
  interface Window {
    api?: { invoke: (channel: string, payload?: unknown) => Promise<unknown> };
  }
}

/** while the guided tour runs: answers from the sample shop, and nothing is saved. undefined = ask the real app */
let demo: ((channel: string, payload?: unknown) => unknown) | null = null;
export const setDemo = (d: typeof demo) => { demo = d; };

/** Typed wrapper over the Electron preload bridge. Rejects with a clean message. */
export async function api<T>(channel: string, payload?: unknown): Promise<T> {
  if (demo) {
    const r = demo(channel, payload);
    if (r !== undefined) return structuredClone(r) as T;
  }
  if (!window.api) throw new Error('Run inside the BillSarthi desktop window (npm run dev).');
  try {
    return (await window.api.invoke(channel, payload)) as T;
  } catch (e) {
    // Electron prefixes: "Error invoking remote method 'x': Error: msg"
    throw new Error((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
  }
}
