import { contextBridge, ipcRenderer } from 'electron';

const ALLOWED = /^(product|bill|stock|report|settings|backup|print|customer|supplier|app):/;

contextBridge.exposeInMainWorld('api', {
  invoke: (channel: string, payload?: unknown) => {
    if (!ALLOWED.test(channel)) throw new Error(`Blocked channel: ${channel}`);
    return ipcRenderer.invoke(channel, payload);
  },
});
