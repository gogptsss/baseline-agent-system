# BAS Fix Notes — 2026-11-29 (v0.1.0, local commit, not pushed)

Baseline: HEAD d99897d (46 commits). All changes below were made and verified
locally in this copy; nothing was pushed (no GitHub authorization).
See VERIFICATION.md for the updated current-state section.

## P0-1 Trailer rename (45s -> 50s)

- `assets/baseline_45s_trailer.mp4` renamed to `assets/baseline_50s_trailer.mp4`
  (git mv; md5 unchanged: 1c197a2e4f96fbf542ae4d6e7b46f70f; actual duration 50.04s).
- `docs/assets/baseline_45s_trailer.mp4` (md5-identical copy) deleted.
- `index.html`: video src now `assets/baseline_50s_trailer.mp4`.
- `docs/index.html`: trailer link now points to the Cloudflare copy
  `https://baseline-agent-system.pages.dev/assets/baseline_50s_trailer.mp4`,
  link text "Watch 45s Trailer" -> "Watch 50s Trailer".
- No other text file referenced the 45s trailer (README, MCP-GUIDE, sitemap: none).
- Note: the bytes "45s" occur twice inside the mp4's H.264 stream data
  (offsets 9935618, 11329503, surrounded by compressed bytes). These are
  coincidental byte sequences in compressed data, not metadata or references;
  re-encoding would not reliably remove them. Text grep for "45s" outside
  this notes file: 0 hits.

## P0-2 Spelling RETUNERBILITY -> RETUNABILITY

- Full-repo grep (excluding .git): 0 occurrences in any text file, 0 in any
  binary file. The typo had already been fixed in repo text (commit 9b9d8f4).
  No text edit was needed. It survives only where it cannot be fixed locally:
  the two PDFs, the Product Hunt tagline, and the trailer frames (see below).

## P0-3 Narration files (new)

Added at repo root: `narration_EN.txt`, `narration_CN.txt`, `narration_EN.srt`.
15 cues, speech 00:00-46.30; 46.30-50.04 is the silent end card.

- Method: audio extracted and transcribed with faster-whisper small
  (local venv, int8, word timestamps) + auto language detection, which
  returned `zh`: **the spoken narration is Chinese, not English**
  (the brief's premise was wrong). The tiny-model English-forced run had
  produced garbage, which is what exposed this.
- The Chinese text was cleaned from the small-model transcript (homophone
  errors corrected) and cross-checked sentence by sentence against the
  burned-in bilingual subtitles in 1fps frames (50 frames extracted).
  Convergent evidence is strong: every ASR homophone error maps onto a
  subtitle line (e.g. 腌定=定锚, 中键=重建, 棒补=模板, 一页=连夜,
  Bassline=Baseline).
- EN is the English translation as shown in the burned-in English subtitles.
- Known uncertainties (written in the file headers, not hidden):
  (a) the 07.00-10.06 four-principles list is reconstructed from the
  clearer 14.42-20.12 repeat and the on-screen labels; the ASR fragment
  there is garbled;
  (b) the third principle is spoken/written in the video as 可重调
  (on-screen label: 可重调性), while the project canon (README) writes
  可再调; the narration files follow the video wording and flag the clash.
- No sentence was invented: every line traces to ASR output and/or a frame.

## P0-4 Whitepaper version (v1.1 -> v1.0)

- README Org layer: "White Paper v1.1" -> "White Paper v1.0", matching
  `book/Baseline_Whitepaper.pdf` itself. The PDFs were not modified.

## P1-1 VERSION.yaml (new, single version source)

- Root `VERSION.yaml`, `version: 0.1.0`, dated 2026-11-29, lists every
  component version (whitepaper 1.0, ebook 1.0, trailer 50s, templates 1.0,
  mcp_config 1.0, site 0.1.0, claim_registry BAS-P001) and the rule
  "Any version change only in this file."
- README Org layer now says: BAS version 0.1.0, see VERSION.yaml; the
  Meaning Intelligence canon (Canon V7.0 / Research v0.2.0 / Stack v2.0) is
  the source of the 3 Layers, not the BAS version.

## P1-2 Deduplication

Verified md5-identical (or content-identical) and no live references before
deleting; re-checked after:

- `pages/index.html` deleted (was md5-identical to root `index.html` before
  the trailer rename; no references anywhere).
- Root `BASELINE-Sheets-Template.xlsx` deleted (md5-identical to
  `templates/BASELINE_Sheets_Template.xlsx`; no references).
- `mcp/mcp.json` deleted (content-identical to root `.mcp.json`; the only
  remaining mentions are historical sentences in EVIDENCE-BAS-P001.md and
  VERIFICATION.md about the bas-fix, kept as history, not rewritten).
- `mcp/MCP-GUIDE.md` step 1 now says: copy the root `.mcp.json`, which is
  the single canonical copy.
- Trailer copy deleted under P0-1.

## P1-3 Template formulas

- `templates/BASELINE_Sheets_Template.xlsx`: the "0 formulas" premise was
  wrong. The file already contained COUNTIF/COUNTIFS formulas (an earlier
  `<f>`-only grep missed `<f ...>` tags with attributes). Verified, not
  rewritten: LibreOffice headless recalc gives W counts [0,1,1,1,3]
  (total 3), ratios [0, 1/3, 1/3, 1/3], histogram [0,0,1,1,1] for the
  example values 78, 82, 95 — exactly as specified.
- `templates/Baseline_7Day_Test_Checkin.xlsx`: added row 9 "平均" with
  `=IFERROR(AVERAGE(D2:D8),"")` (and E/F equivalents) for the three 1-5
  score columns. IFERROR keeps the row blank until scores are entered
  (plain AVERAGE would show #DIV/0!). Verified by LibreOffice recalc on a
  synthetic fill: D9=4.0, E9=4.14285714285714, F9=4.42857142857143, matching
  hand-computed means. With no scores entered the row stays blank.

## Supplementary fixes (same version)

1. `docs/index.html` entry: added a first-screen badge
   "Concept Demo · 概念演示 · 未经独立验证". The full-site entry is now
   Cloudflare `https://baseline-agent-system.pages.dev/` ("完整演示
   Cloudflare"); mweb.us.ci is demoted to a mirror link ("镜像 mweb.us.ci").
   (mweb.us.ci returns a Cloudflare 403 challenge to automated reads.)
2. Root `.gitattributes` (new): `*.pdf binary`, `*.mp4 binary`,
   `*.xlsx binary`. Background: a reviewer reported PDF bytes changing on
   Windows checkout; not independently reproduced here, but binary
   protection is correct and harmless.
3. `assets/social-preview.png` renamed to `assets/social-preview.jpg`:
   `file` confirms the file is JPEG (JFIF, 2048x1152). No in-repo file
   references it (grep: 0 hits); if the GitHub repo settings point at the
   old path, update the setting there.
4. `docs/sitemap.xml`: removed the 3 cross-site URLs (repo, mweb, Product
   Hunt); only `https://gogptsss.github.io/baseline-agent-system/` remains.
   `robots.txt` Sitemap line unchanged.
5. `mcp/MCP-GUIDE.md`: title area now states this is a generic Web MCP
   config example (web-fetch + Tavily search), not BAS's own Agent server;
   BAS itself provides no server.

## Verification (all run, numbers)

- `grep -r RETUNERBILITY` (excl. .git): 0 hits outside this notes file
  (the occurrences in this file document the fix itself).
- `grep -r "45s"` (excl. .git): 0 hits in text outside this notes file
  (the occurrences here document the rename; see P0-1 note on mp4 bytes).
- No md5-identical duplicate file pairs (excl. .git): confirmed, 0 pairs.
- `VERSION.yaml` parses (PyYAML); version 0.1.0.
- `.mcp.json` is valid JSON, content unchanged
  (md5 54322c4ed8f5e5a1003c3e3ca7dcb02f, matches the pre-fix record).
- xlsx: Sheets recalc [0,1,1,1,3] / [0,1/3,1/3,1/3] / [0,0,1,1,1];
  7-day synthetic averages 4.0 / 4.14285714285714 / 4.42857142857143.
- `grep social-preview`: 0 references; file is now `social-preview.jpg`.
- `grep mweb`: 2 references, consistent — README "Mirror (full)" line and
  docs/index.html mirror link; sitemap no longer lists it.
- sitemap: 1 `<loc>`, the site itself.
- docs/index.html first screen: badge + "完整演示 Cloudflare" + "Watch 50s Trailer".
- `git status` shows only the intended changes (see commit).
- Copy integrity: the fix copy was made from /tmp/baseline-agent-system
  (23 files, 55MB, spot hashes matched). The /tmp clone was cleaned by the
  system mid-task; the fix copy in ~/workspace is unaffected.

## Cannot be fixed locally (needs re-render / regeneration / off-site edits)

1. PDF content and spelling: "Retunerbility" in both PDFs (whitepaper and
   ebook), the v1.0/v1.1 history, the broken CJK text layer, and the
   "narration files are in the repo" sentence (now true for the new files,
   but the PDFs themselves still need regeneration to be self-consistent).
2. Product Hunt tagline: still carries "RETUNERBILITY" (off-site edit).
3. Trailer picture content: end-card links are wrong
   (github.com/baseline-agent, baseline.dev, producthunt/baseline-agent),
   the "128 upvotes" screenshot contradicts the real listing (0 upvotes),
   and "RETUNERBILITY" appears in the four-principles graphic. Needs a
   video re-render.
4. Site animation: the per-frame setState animation should move to Canvas,
   but `index.html` is minified with no readable source in the repo, so it
   cannot be changed here; needs the source project.

## Next steps (need the user)

- Push: this commit is local only; pushing needs GitHub authorization
  (same blocker as the WanderWorld v4 push).
- Re-render the trailer (fix end-card links, 128 upvotes, spelling) and
  regenerate both PDFs (spelling, CJK text layer, version note).
- Update the Product Hunt tagline spelling.
- After push, verify the deployed sitemap and the Cloudflare/GitHub Pages
  copies serve the renamed trailer and the new VERSION.yaml.
