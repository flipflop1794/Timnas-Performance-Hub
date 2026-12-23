// The records of the Draft Room (V1.14), apart from its pages (src/hub/draftroom_ui.js, loaded when opened since V1.65):
// the opponent card and the runbook need the draft book of an opponent without the Draft Room being open.
export const COLL = { pools: 'draft_pools', books: 'draft_books', mocks: 'mock_drafts', drills: 'draft_drills', pro: 'pro_games' };
export function draftRecords(S, render) {
  S.dr ||= { section: {}, mock: {}, drill: {}, proPreview: {} }; for (const k of Object.keys(COLL)) S[`dr_${k}`] ||= [];
  return {
    subscribe(db) { for (const [k, c] of Object.entries(COLL)) db.collection(c).onSnapshot((snap) => { S[`dr_${k}`] = snap.docs.map((x) => x.data()).filter((x) => x?.origin === 'operational'); render(); }, () => {}); },
    // The approved (or latest) book for an opponent.
    bookFor(title, opponent) {
      const b = S.dr_books.filter((x) => x.title === title).find((x) => x.opponent === opponent);
      return b ? { status: b.status, version: b.version, approvedBy: b.approvedBy, bans: b.bans, protect: b.protect, flex: b.flex, blue: b.blue, red: b.red } : null;
    },
  };
}
