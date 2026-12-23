// V1.64: a hero's portrait beside its name. A coach finds a hero faster by its face than by its name, and in a
// draft the clock is running. The pictures belong to the website (public/mlbb-icons, the same ones the scanner
// compares with); the one-file copy of the hub has none, so there the name stands alone.
export const heroKey = (name) => String(name ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
// The name always follows as text, so the picture itself says nothing to a screen reader.
export const heroPic = (name, known) => (known?.has(heroKey(name)) ? `<img class="hp" src="/mlbb-icons/${heroKey(name)}.png" alt="" width="128" height="128" decoding="async">` : '');
// A picture that cannot be loaded (no internet, a hero newer than our pictures) leaves only its name.
export const dropBroken = (doc) => doc.addEventListener('error', (e) => { if (e.target?.classList?.contains('hp')) e.target.remove(); }, true);
