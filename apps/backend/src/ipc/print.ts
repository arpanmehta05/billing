import { BrowserWindow, app, clipboard, dialog, ipcMain, shell, type WebContents } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { MAX_LINK, copyFileToClipboard, safeFileName, whatsappUrl, writePdf } from '../share.ts';

interface PrintRequest {
  /** share: PDF into Documents\BillSarthi bills and onto the clipboard, ready to paste in WhatsApp */
  mode: 'print' | 'pdf' | 'share';
  /** file name hint for PDF, e.g. the bill number */
  name?: string;
  format?: 'a4' | 'thermal';
  /** thermal receipts are as tall as their content (CSS px) */
  heightPx?: number;
}

/**
 * Prints the page the user is looking at. The renderer's print CSS hides everything except the bill,
 * so both paths output only the invoice / receipt.
 *  - print: native OS print dialog (printer, copies, paper)
 *  - pdf:   save dialog, writes an A4 PDF (WhatsApp / email friendly)
 * BILLSARTHI_PDF_DIR skips the save dialog (used by the automated check).
 */
export function registerPrintIpc(): void {
  ipcMain.handle('print:bill', async (e, req: PrintRequest) => {
    // Electron paints the window background colour into the page margins. The app window is tinted,
    // so switch it to white while printing, or every page gets a dark border on paper.
    const win = BrowserWindow.fromWebContents(e.sender);
    const bg = win?.getBackgroundColor();
    win?.setBackgroundColor('#FFFFFF');
    try {
      return await printBill(e.sender, req);
    } finally {
      if (win && bg && !win.isDestroyed()) win.setBackgroundColor(bg);
    }
  });
  // returns true when the text was too long for the link: it is on the clipboard instead, to be pasted
  ipcMain.handle('print:openWhatsapp', async (_e, { phone, text = '' }: { phone?: string | null; text?: string }) => {
    const installed = !!app.getApplicationNameForProtocol('whatsapp://');
    let url = whatsappUrl(phone, installed, text);
    const paste = url.length > MAX_LINK;
    if (paste) {
      clipboard.writeText(text);
      url = whatsappUrl(phone, installed);
    }
    await shell.openExternal(url);
    return paste;
  });
}

async function printBill(wc: WebContents, { mode, name, format = 'a4', heightPx = 600 }: PrintRequest) {
    if (mode === 'print') {
      return new Promise<boolean>((resolve, reject) =>
        wc.print({ silent: false, printBackground: true, ...(format === 'a4' && { pageSize: 'A4' }) }, (ok, reason) =>
          ok || reason === 'cancelled' || reason === 'Print job canceled' ? resolve(ok) : reject(new Error(reason)),
        ),
      );
    }
    // Chromium ignores named @page here and falls back to US Letter, so set the size explicitly
    const data = await wc.printToPDF(
      format === 'a4'
        ? { printBackground: true, pageSize: 'A4', margins: { top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 } }
        : { printBackground: true, pageSize: { width: 3.15, height: heightPx / 96 + 0.4 }, margins: { top: 0.1, bottom: 0.1, left: 0.1, right: 0.1 } },
    );
    if (mode === 'share') {
      const file = writePdf(path.join(app.getPath('documents'), 'BillSarthi bills'), String(name || 'bill'), data);
      const copied = await copyFileToClipboard(file);
      if (!copied) shell.showItemInFolder(file); // can still be dragged into the chat
      return { path: file, copied };
    }
    const safe = safeFileName(String(name || 'bill'));
    const dir = process.env.BILLSARTHI_PDF_DIR;
    const file = dir
      ? path.join(dir, `${safe}.pdf`)
      : (
          await dialog.showSaveDialog(BrowserWindow.fromWebContents(wc)!, {
            defaultPath: path.join(app.getPath('documents'), `${safe}.pdf`),
            filters: [{ name: 'PDF', extensions: ['pdf'] }],
          })
        ).filePath;
    if (!file) return null; // user cancelled
    fs.writeFileSync(file, data);
    return { path: file };
}
