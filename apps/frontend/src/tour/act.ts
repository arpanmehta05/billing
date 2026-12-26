/** something done on the page by the tour or the practice demo: a click, text in a box, the cursor in a box, or Enter in a box */
export type Action = string | { type: string; text: string } | { focus: string } | { enter: string };

const WAIT_MS = 2000;
export const sleep = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });

export const selOf = (a: Action) => (typeof a === 'string' ? a : 'type' in a ? a.type : 'focus' in a ? a.focus : a.enter);

/** the page may still be loading: waits a little for the thing to be there and usable */
export async function find(sel: string, dead: () => boolean): Promise<HTMLElement | null> {
  for (const end = Date.now() + WAIT_MS; Date.now() < end && !dead(); await sleep(40)) {
    const el = document.querySelector<HTMLElement>(sel);
    if (el && el.offsetWidth > 0 && !(el as HTMLButtonElement).disabled) return el;
  }
  return null;
}

/** letterMs: type slowly, for people to watch */
export async function act(a: Action, dead: () => boolean, letterMs = 0): Promise<boolean> {
  const el = await find(selOf(a), dead);
  if (!el || dead()) return false;
  if (typeof a === 'string') el.click();
  // the page can be inert, so nothing really takes the cursor: React is told instead
  else if ('focus' in a) el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  else if ('enter' in a) el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  else {
    const put = (text: string) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, text);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    if (letterMs) for (let n = 1; n < a.text.length && !dead(); n++) { put(a.text.slice(0, n)); await sleep(letterMs); }
    if (dead()) return false;
    put(a.text);
  }
  return true;
}
