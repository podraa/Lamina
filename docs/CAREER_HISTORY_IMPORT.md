# Historical career imports

Apply D1 migration `015_lamina_career_history.sql` to the same database as the Worker. Existing career views continue working before application; the import tool reports that storage is unavailable.

**League admin → Career history**. Choose an existing archived or legacy season, or add an older season name if it is not registered. Upload a CSV/TSV or paste into the textarea. Each row is one draft pick, championship or season MVP. A coach may have multiple draft rows; one champion per season is supported. An MVP row can optionally include the winning Pokémon. Use a stable member ID from the coach directory if a username has changed or is ambiguous. Active and removed members are supported, not unrelated accounts. Example format:

```csv
type,coach,team,pokemon
draft,coach-id,Old Franchise,Charizard-Mega-Y
draft,coach-id,Old Franchise,Garchomp
champion,coach-id,Old Franchise,
mvp,coach-id,Old Franchise,Charizard-Mega-Y
```

Preview validates each row and catalogue forms, rejects duplicate records, cross-coach franchise ambiguity and current/draft seasons, and shows the exact mapped coach. Save requires confirmation and an unchanged preview token. Reimport replaces that season's imported records (not official records). Removing an import removes only those admin-attested career records. The existing native official draft or frozen champion always takes precedence, including when added later. The importer cannot add historical picks into an archived season with existing authoritative draft picks, or overwrite a recorded champion. Manual or legacy season names matching official seasons are suppressed rather than counted twice.

Imported drafts populate personal Pokédex drafted counts; champions and MVPs populate career history and trophies. They are labelled as historical imports; unverified battles, wins, used/defeated Pokémon, coach quirks, achievements, XP and live league state are not fabricated. No new official season, draft, standings, replay or MVP ballots are created. Each import is league scoped, with an optimistic revision, last actor and update time.
