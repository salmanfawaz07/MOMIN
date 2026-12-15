# MOMIN Content Licensing

No license ownership should be assumed. Each item below requires evidence before redistribution or public launch.

| Content | Source | Rights owner/licence | Attribution/evidence needed | Status |
|---|---|---|---|---|
| Quran Arabic text | Quran Foundation Content APIs (`quran_core:1`) | Quran Foundation Developer Terms; access and display only within MOMIN | Credit Quran Foundation; keep Uthmani Arabic unchanged; refresh through Content Sync at least every 7 days | API integration; credentials and production verification required |
| Quran translations | Quran Foundation translation resources selected by language | Resource-specific rights remain with their respective rights holders; use only resources exposed by Quran Foundation | Display the translation author and credit Quran Foundation; do not redistribute API data | API integration; selected editions and production verification required |
| Hadith/Sunnah text | Database/admin-authored fields | Source-specific rights | Edition, translator, licence and citation | NOT TESTED |
| Dhikr/Dua | Deen CMS/database | Verify each entry/reference | Source, reference, translation rights | NOT TESTED |
| Adhan audio | Repository may contain historical assets; app no longer uses playback | Rights/recording licence | Recording owner, attribution, redistribution permission | NOT APPLICABLE to current app playback; assets still require review |
| Images and patterns | `public/` assets | Individual file licences | Source/license inventory | NOT TESTED |
| Fonts/icons | Dependencies and assets | Licence/attribution | Font/icon licence files | NOT TESTED |

Do not invent rewards or religious references. Delete or restrict unverified entries until attribution and rights are recorded.

## Quran Foundation API requirements

The Quran reader uses the official `@quranjs/api` server SDK and production Content APIs. Its
confidential client credentials must remain server-only. MOMIN stores only the requested
`quran_core:1` chapter/verse records and the selected translation snapshots in its private cache,
applies incremental Content Sync changes, and refreshes the cache within six days. The reader
renders the Arabic `textUthmani` value without normalization or modification and disables automatic
browser translation on Quran content. The UI credits Quran Foundation and names each translation
author. Do not expose the cached records as a public data API or download.
