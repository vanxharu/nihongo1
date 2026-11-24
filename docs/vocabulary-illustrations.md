# Vocabulary illustrations for N3, N4 and N5

The word side of a flashcard renders a local illustration above its Japanese word when that item has an entry in `src/data/vocabularyIllustrations.json`. The example side and answer side retain their existing content. Missing or failed images do not show a broken image or an unrelated fallback.

## Assets and coverage

- Audited coverage (2026-11-24): N3 1,782/1,782; N4 894/894; N5 1,046/1,046. Reviewed all 3,711 existing images against the Japanese word, Vietnamese meaning and example context; restored 11 missing illustrations and replaced 12 confirmed mismatches. Every current vocabulary ID has a local illustration. All 23 new images were visually reviewed before import.
- Source vocabulary: `src/data/tangoN3Vocab.ts` and `src/data/tangoN3Extra.ts` (1,782 items), `src/data/tangoN4Vocab.ts` (894 items), and `src/data/tangoN5Vocab.ts` (1,046 items).
- Shipped images: `public/vocabulary-illustrations/<level>/tango_<level>_<number>[-v<version>].webp` for `n3`, `n4` and `n5`.
- Image index: `src/data/vocabularyIllustrations.json`. Its entry count is the actual completed coverage, not the full vocabulary count.
- Images are 288 × 288 WebP files, displayed at 112 × 112 pixels on desktop and 104 × 104 pixels on phones.

## Generation specification

Images are generated using the built-in image generation tool. Follow the Japanese word's intended sense, checked against the Vietnamese meaning and example context. English translations are supporting context and can contain errors (for example, N4 ぬる means applying ointment, despite its incorrect English gloss). The visual specification is a square grayscale Japanese textbook illustration with clear outlines, light shading, a white background, and a readable composition at small size. Avoid captions, logos and watermarks. Scenes must be family friendly. Each word receives its own scene rather than a random stock image. The illustration for `tango_n4_7` reuses the project's existing conversation illustration, which matches its example about meeting someone recently.

## Add a completed image

Color is used when it carries the meaning, such as a red garment or a national flag; the rest of the scene keeps the grayscale textbook style. Images normally contain no embedded text (0%). Any embedded characters must be accurate and occupy less than 25% of the image, preferably less than 5%. A concrete scene may replace an abstract example while preserving the word's intended sense. Individually reviewed generation prompts are recorded in `docs/vocabulary-generation-prompts-2026-11-12.json`; the latest audit, dispositions and 23 new prompts are recorded in `docs/vocabulary-image-audit-2026-11-24.json`.

Run `node scripts/save-vocab-illustration.mjs <source-image-path> tango_n3_<number>` (or an N4/N5 ID) to encode a completed image and rebuild the index. The helper needs `sharp` locally or the directory containing it in `NIHON_IMAGE_NODE_MODULES`. Save operations write temporary files before renaming them so the development server does not read partially written assets. Temporary Windows file-sharing locks are retried before an update is reported as failed.

Run `node scripts/build-vocab-illustration-index.mjs` to rebuild the index from the files already present. This command also prints the completed and total counts. It does not create missing illustrations.

Reviewed cross-ID corrections are stored in `scripts/vocab-illustration-overrides.json` and take precedence over automatic filename selection. This preserves the eight corrected business-card, meeting and transport mappings during future image imports. When replacing a word with an override, update or remove that override after reviewing the new image. Rebuilds fail if an override references a missing file or a path outside its level folder.
