# Lamina broadcast design contract

## Current direction (CP4.361)
Ace = subject. Support = atmosphere. Text = minimal.

The Highlight Match final hold is an editorial poster, not a roster view. Preserve the accepted twelve-second animation, existing wipe, ignition, reveal sequence, presentation controls, reduced-motion behavior and spotlight access. Do not redesign animation unless specifically requested.

### Hard constraints
- Exactly one full-colour foreground ace per nonempty team, with at most two subordinate background silhouettes. No more than two, even for a large roster. Omit a supporting asset if it cannot fit within the compact overlapping formation.
- The ace is the dominant subject. Supporting art is nearly monochrome, low opacity, and fades toward its base. No independent supporting podiums, halos, shadows, or distant floating stickers.
- Prefer shape-aware fitting and palette harmony from the actual roster. Keep the ace choice and respect manually selected support preferences where they fit. Older five-slot preferences are read in order, with spare older pins filling vacant support slots only; no more than two wings.
- One visible ace caption per team. No supporting name rail, slot labels, numbered labels, or extra supporting text. Supporting figures remain selectable by their artwork, with accessible names.
- Team identity and one concise coach/record/differential line; a quiet VS and Lamina brand mark. No giant background wordmarks, duplicate record labels, heavy statistic panels, decorative dividers under the cast, perspective floor grid, or individual cards.
- Keep text and primary art clear, with empty space. Do not add effects to compensate for an unattractive static composition.
- CI tests guard these constraints; actual rendered screenshots remain the aesthetic acceptance gate.

## Revision history / do not regress
- Early intro experiments: rejected arbitrary sprite spacing, static backgrounds, halos, ordering and generic fade-in. Preserve cohesive camera and shutter motion.
- CP4.355–357: starting-grid platforms, angled labels, dense wordmarks and equal-weight lineup made the image cluttered. Protected label lanes fixed obstruction but still looked like a roster.
- CP4.358: large ace plus a separate supporting strip was less dense but did not create a coherent cast.
- CP4.359: user preferred the fan-out behind the ace; retain the depth concept, not a separate row.
- CP4.360: larger ace and automated visual selection improved prominence but four widely spread supporting figures still looked like individual stickers; bottom support names and repeated text remained cluttered. Do not restore these.
- CP4.361: strict maximum two atmospheric wings, compact partial overlap, no support-name rail, lighter typography, fit-aware selection.

## CP4.362 rejected low-resolution motion experiment
The user accepted CP4.361's static composition. Preserve it without visual redesign. Optional exact-form 3D idle animation may run inside the existing art bounds; retain the ace hierarchy and graded supporting silhouettes. Do not animate roster grids by default. Player-card hero artwork may animate. Missing animated artwork, unavailable decoding, motion-off and reduced-motion settings must retain a usable still or frozen frame. Never substitute another Pokémon form. Animation quality and availability vary by source; no claim of universal animated coverage.

## CP4.363 sharp portraits and responsive switching
The user rejected enlarged Showdown animated battle sprites as blurry and reported lag while switching spotlight cards. Restore CP4.361 high-resolution HOME artwork; do not upscale small animated sprites in hero contexts. Keep the approved composition and timings. Cache only a bounded number of sharp portraits, warm neighbouring cards, suspend the hidden stage while the spotlight is open, and do not replay the full card entrance on every swap.

Future animation research: compare Scavio Scarlet/Violet GIFs, PkParaíso HD assets, and exact-form animated GLB models from Pokémon 3D API. Verify source terms, form identity (especially new Mega forms), actual native resolution and appearance at broadcast scale, bandwidth, decoder cost and frame time before enabling anything. Prefer clean 512px-class or larger native renders, with static HOME fallback. Do not claim that the alternative sources are already integrated or that every form is supported.

## CP4.364 HD WebM evaluation (opt-in, not production default)
Candidate source: root (zim_) HOME animations documented by WikiDex. Clefable (634×490, 116 kB) and Mega Lopunny (599×696, 223 kB) are the only mapped pilot forms. WikiDex labels these copyrighted models as fair-use material, not freely redistributable: https://www.wikidex.net/wiki/WikiDex:Copyrights. No video is copied into the repository or served by a Lamina proxy. Direct source playback is explicitly opted in using hdmotion=1 on the workspace URL; this is evaluation, not a statement of permission. General use remains pending rights review.
Native video is confined to the original portrait box; keep the sharp still visible until playback starts with expected dimensions. At most one decoder, immediate pause/unload on swapping or dismissal, no repeated entrance animation, reduced-motion and motion-off respected. Unsupported forms (including Mega Garchomp Z) remain still; never substitute the original Mega. The source audit checks actual bytes, dimensions, alpha and frame motion and logs any network/decoder limitations. Actual appearance and card performance must be reviewed before widening coverage. Highlight Match stays unchanged until high-quality source assets and a compatible deterministic rendering path are proven.
 
## CP4.365 Broadcast Hub only
The user confirmed that both Clefable and Mega Lopunny HD animation previews worked, and clarified that animations belong exclusively inside Broadcast Hub. Ordinary player profiles, statistics, rosters, and every other workspace section remain static. Enforce this at the media service boundary, not only at call sites. Keep the existing opt-in preview and single-decoder lifecycle until source rights and expanded coverage are established. Do not confuse two visually working portraits with catalogue-wide coverage. Preserve the approved Highlight Match composition; no low-resolution GIFs or unvalidated animation overlays.

## CP4.367 broader HD spotlight preview
Source metadata and original file links verified for Glimmora, Corviknight, Genesect and Sylveon. These four are candidates, not playback-verified by the user; Clefable and Mega Lopunny remain the visually confirmed pair. Same opt-in, exact form, one-decoder and still-fallback requirements. No animation elsewhere, no changes to Highlight Match and no rehosting. General reuse permission remains unresolved.

## CP4.368 normal navigation and integration regression
User clarified that only Broadcast Hub's individual player spotlight cards should animate (not Highlight Match or any other slides), and reported that these cards remained static. Remove the hidden hdmotion=1 requirement: normal navigation with Motion On enables the existing supported exact forms. Motion Off, reduced motion and explicit hdmotion=0 still disable. No additional assets, rehosting, changes to the approved poster or new animation elsewhere. Existing source reuse limitations remain unresolved. Fallback states are inspectable, and browser smoke now loads the real HD service and tests actual card wiring and visible overlay using simulated native playback. This does not certify external CDN playback or live rollout.

## CP4.369 highlight-match roster priority
Prioritise current Stealth Squadron and Re:uniclus roster coverage before wider catalogue expansion. Prior Re:uniclus match evidence identifies Kommo-o, Tornadus-Therian and regular Glimmora; add the first two source-listed HOME WebM candidates, retain existing Glimmora. The user supplied the complete Week 3 roster screenshot (12 Stealth Squadron, 10 Re:uniclus). Of these 22 exact forms, 14 are covered by source-listed animation candidates: Clefable, Corviknight, Cinccino, Spidops, Arctozolt, Skeledirge, Mega Lopunny, Tornadus-Therian, Genesect, Landorus (Incarnate), Glimmora, Komala, Leavanny, Sylveon. Eight remain static pending a reliable exact-form source: Mega Garchomp Z, Dugtrio, Slowking, Mega Crabominable, Weezing, Zarude, Slowbro, Arcanine. Kommo-o remains a general catalogue entry, not part of this match. The synthetic browser fixture is not authoritative. Do not infer full coverage or animate alternate forms. Candidate dimensions and links are sourced from WikiDex file pages; actual playback, alpha, and general reuse permission remain unverified. Continue using the existing spotlight-only service, one decoder, static fallback, motion controls, and unchanged presentation layout.

## CP4.370 highlight-match coverage continuation
User confirmed the CP4.369 animations work. Preserve all existing sources and the player-spotlight-only rendering path. Add source-listed normal-form Scarlet/Violet VP9 WebM candidates for Arcanine (1517 x 2082, 802 kB), Slowking (1362 x 2150, 513 kB) and Zarude (1152 x 1212, 1.31 MB). These are larger, different game-generation assets and need visual/performance review; no reuse rights established. Add candidates to the read-only media audit. The 22-member priority roster now has 17 mapped exact forms, with Mega Garchomp Z, Mega Crabominable, Dugtrio, Weezing and Slowbro still static until reliable exact-form assets are available. Do not substitute shiny, regional, base or alternate Mega forms. No changes to the approved design, other scenes or player-card lifecycle.

## CP4.371 private cross-device preparation
Broadcast Desk preparation is account-, league-, and season-scoped. Hydrate cloud state before rendering, migrate existing browser entries only when no cloud entry exists, and retain explicit card reset tombstones. Sync fixture selection, predictions, opening pins, stories, notes, edit chapter/metric and player custom text, plus the Motion setting. Presentation playback position and fullscreen are transient. Writes require a site administrator with active membership and matching authenticated account, active season and expected per-entry revision. Concurrent conflicting edits are never silently applied; unsynced edits can be copied for recovery. A failed network connection leaves local recovery data where browser storage is available. No changes to public statistics, roster ownership or broadcast animation scope.

## Outstanding roadmap
After the static composition is accepted, return to performance instrumentation, directional motion blur, GPU rendering/lighting, 60 FPS benchmarking, consistent slide identity and native video export. These are not complete and are not part of this visual patch.

Any future design change should explicitly compare against this contract and the rejected revisions. If the user revises a rule, update this document and corresponding tests instead of allowing accidental drift.
