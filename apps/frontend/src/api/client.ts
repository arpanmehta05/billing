declare global {
  interface Window {
    api?: { invoke: (channel: string, payload?: unknown) => Promise<unknown> };
  }
}

/** Typed wrapper over the Electron preload bridge. Rejects with a clean message. */
export async function api<T>(channel: string, payload?: unknown): Promise<T> {
  if (!window.api) throw new Error('Run inside the BillSarthi desktop window (npm run dev).');
  try {
    return (await window.api.invoke(channel, payload)) as T;
  } catch (e) {
    // Electron prefixes: "Error invoking remote method 'x': Error: msg"
    throw new Error((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
  }
}
