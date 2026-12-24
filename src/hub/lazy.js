// V1.64 parts of the hub that load when they are opened (Coach Donny's screens, the scanner on the device), so that a
// first visit on a phone does not wait for them. Loading can fail: no connection, or the hub was updated while this page
// stayed open and the old file is gone. A reload solves both, and that is what the page then says.
export const LOST = 'This part could not be loaded. Check your connection, then reload the page.';

export function lazyPart(load, onChange = () => {}) {
  let part = null, busy = null, failed = false, asked = false;
  const start = () => (busy ||= load().then((m) => { part = m; failed = false; }, () => { failed = true; }).then(() => { busy = null; }));
  return {
    ready: () => !!part,
    failed: () => failed,
    // For a page: the part, or null while it is on its way (onChange draws the page again).
    // Also when it is being fetched quietly already: the page then waits for that.
    now() { if (!part && !failed && !asked) { asked = true; start().then(() => { asked = false; onChange(); }); } return part; },
    // For a button: waits; a second try is a new try.
    async wait() { if (!part) { failed = false; await start(); } if (!part) throw new Error(LOST); return part; },
    // Fetch it quietly, so that it opens at once later, also without a connection.
    warm() { if (!part && !busy) start().then(() => { if (!asked) failed = false; }); },
  };
}
