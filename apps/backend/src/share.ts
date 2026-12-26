import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { normalizeMobile } from '@bill/shared';

/** a name Windows accepts, Hindi names included */
export const safeFileName = (name: string): string =>
  name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').slice(0, 100).replace(/^[\s.]+|[\s.]+$/g, '') || 'bill';

/** Writes the PDF. If an older copy with that name is open in a PDF reader (Windows locks it), "name (2).pdf" is used. */
export function writePdf(dir: string, name: string, data: Uint8Array): string {
  fs.mkdirSync(dir, { recursive: true });
  for (let n = 1; ; n++) {
    const file = path.join(dir, `${safeFileName(name)}${n > 1 ? ` (${n})` : ''}.pdf`);
    try {
      fs.writeFileSync(file, data);
      return file;
    } catch (e) {
      if (n >= 9 || !['EBUSY', 'EPERM', 'EACCES'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e;
    }
  }
}

/**
 * Puts the file itself on the clipboard, as "Copy" in Explorer does, so Ctrl+V attaches it in WhatsApp.
 * Electron can only copy text and pictures, so Windows PowerShell does it. The path travels in the environment:
 * nothing in a customer's name can be read as a command. It reads the clipboard back to be sure.
 */
export function copyFileToClipboard(file: string): Promise<boolean> {
  if (process.platform !== 'win32') return Promise.resolve(false);
  const exe = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32\\WindowsPowerShell\\v1.0\\powershell.exe');
  const script =
    "$ErrorActionPreference='Stop'; Set-Clipboard -LiteralPath $env:BS_FILE; " +
    'if ((Get-Clipboard -Format FileDropList).FullName -ne (Get-Item -LiteralPath $env:BS_FILE).FullName) { exit 1 }';
  return new Promise((resolve) =>
    execFile(exe, ['-NoProfile', '-NonInteractive', '-STA', '-Command', script],
      { env: { ...process.env, BS_FILE: file }, windowsHide: true, timeout: 15_000 }, (err) => resolve(!err)),
  );
}

/**
 * WhatsApp's own free "click to chat" link: opens that number's chat, or just WhatsApp when there is no number.
 * text is typed into the chat, ready to send. The installed app if there is one, else WhatsApp Web in the browser.
 */
export function whatsappUrl(phone: string | null | undefined, installed: boolean, text = ''): string {
  const m = normalizeMobile(phone);
  if (!m && !text) return installed ? 'whatsapp://' : 'https://web.whatsapp.com/';
  const q = [m && `phone=91${m}`, text && `text=${encodeURIComponent(text)}`].filter(Boolean).join('&');
  return `${installed ? 'whatsapp://send' : 'https://web.whatsapp.com/send'}?${q}`;
}

/** Windows refuses links longer than about 2080 characters (a long list, or Hindi, which takes 9 per letter) */
export const MAX_LINK = 2000;
