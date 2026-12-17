# User analytics rollout
- Site-admin-only, selected league, 7/30-day UTC reporting, 90-day daily retention.
- Separate browser/account-scoped opt-in defaults off; live presence remains unchanged. Disabling presence stops usage; turning analytics off stops new contributions from that browser. Prior aggregates expire; no raw log or content capture. General sections only; admin/private and preview activity excluded.
- Reuses 45-second visible heartbeat, plus existing navigation-triggered heartbeats; server deduplicates across tabs/accounts and estimates only contiguous visible same-page intervals. Page entries are observed transitions/resumptions, not exact pageviews. No analytics backfill.
- Deploy migration 012_user_analytics.sql to the authoritative AUTH_DB (battle-tower-migration-test); until installed dashboard reports unavailable and heartbeat remains unaffected. Existing minute cron cleans expired analytics hourly at minute 5.
- No user IDs in dashboard response; member names with totals only; active membership scope checked twice. Users who opt out or do not opt in are not counted, so totals are not full site traffic.
- No new tracking requests; two atomic writes per accepted opt-in heartbeat, plus existing presence. No paid analytics vendor.
