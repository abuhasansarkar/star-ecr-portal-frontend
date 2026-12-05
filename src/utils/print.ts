/**
 * Prints a self-contained HTML document (receipt copy, X/Z report) without opening a new tab.
 *
 * The HTML comes from our own API and contains no scripts. The iframe is still sandboxed: it may
 * open the print dialog (allow-modals) and is same-origin so the parent can call print(), but it
 * can never run script of its own.
 */
export function printHtml(html: string, title = "StarPay"): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof document === "undefined") {
      reject(new Error("Printing is only available in the browser."));
      return;
    }
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-modals allow-same-origin");
    frame.setAttribute("aria-hidden", "true");
    frame.title = title;
    frame.style.position = "fixed";
    frame.style.right = "0";
    frame.style.bottom = "0";
    frame.style.width = "0";
    frame.style.height = "0";
    frame.style.border = "0";

    let done = false;
    const cleanup = () => {
      // Give the print dialog time to read the document before removing it.
      setTimeout(() => frame.remove(), 1000);
    };
    frame.onload = () => {
      if (done) return;
      done = true;
      try {
        const win = frame.contentWindow;
        if (!win) throw new Error("Could not open the print preview.");
        win.focus();
        win.print();
        resolve();
      } catch (err) {
        reject(err instanceof Error ? err : new Error("Printing failed."));
      } finally {
        cleanup();
      }
    };
    frame.srcdoc = html;
    document.body.appendChild(frame);
  });
}
