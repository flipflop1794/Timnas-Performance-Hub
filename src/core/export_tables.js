// V1.64 every table of the database, for "Export all data (JSON)" of an admin, with the columns that put its rows in a
// fixed order (needed to read it in pages). tests/db/export_tables.test.js compares this list with the database after
// all updates, so a new table cannot be forgotten here.
export const EXPORT_TABLES = {
  profiles: 'id', user_roles: 'user_id,role', user_titles: 'user_id,title', disciplines: 'id', roster_players: 'title,ign', app_config: 'key',
  scrim_sessions: 'id', scrim_reports: 'id', scrim_report_corrections: 'id', scrim_games: 'id', scrim_captures: 'id', player_aliases: 'id', pattern_findings: 'id',
  coaching_objectives: 'id', player_plans: 'id', weakness_tags: 'id', prep_packs: 'id', camp_plans: 'id', event_reviews: 'id', roster_checks: 'id', leadership_briefs: 'id',
  scouting_notes: 'id', rival_tiers: 'id', rival_rosters: 'id', rival_vods: 'id', opponent_cards: 'id', sparring_partners: 'id', wec_matches: 'id',
  dota_matches: 'id', dota_pools: 'id', pubgm_logs: 'id', draft_pools: 'id', draft_books: 'id', draft_drills: 'id', mock_drafts: 'id', pro_games: 'id',
  pelatnas_availability: 'id', pelatnas_attendance: 'id', daily_status: 'id', support_reports: 'id', support_notices: 'id', wellbeing_checkins: 'id', wellbeing_loads: 'id', readiness_store: 'id',
  hub_checkins: 'user_id,day', ai_usage: 'id', record_history: 'id', audit_log: 'id', backup_checks: 'id',
};
// Closed to every account, admins too: the keys of the Whoop connection and the athletes' measurements. They are in the
// nightly backup only.
export const NOT_EXPORTED = ['wearable_config', 'wearable_invites', 'wearable_links', 'wearable_days', 'wearable_records'];
