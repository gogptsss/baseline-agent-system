# BAS | Baseline Agent System | 定锚系统

[Product Hunt](https://www.producthunt.com/products/bas-baseline-agent-system)

**Anchor on System, Not on Luck. / 定锚，不是靠运气，是靠系统。**

> Stop Resetting. Start Retuning.

## Current implementation and evidence boundaries

The website is a browser-side concept demo. It does not connect to or control a live AI agent, model, external tool, or organization workflow. Interactive outputs are illustrative and must not be treated as empirical results.

- Topology: a browser animation; the export is a single PNG frame, not an animated GIF.
- Cognitive OS: preset demo values and self-assessment sliders; not a validated cognitive measurement.
- RAC: a local state-machine simulation; it does not suspend or roll back external agent actions.
- Z Scale: an unvalidated self-report demo; answers and exports stay in browser memory/local files and are not a research dataset.
- Scale Ontology: six illustrative levels (W0–W5) with a fixed display formula; not empirically calibrated. W0–W5 are frozen ontology language only: they do not enter engineering schedules and are not acceptance grades.
- Paper: a concept note, not peer reviewed. The listed references are unverified because no DOI or stable source links are supplied. This repository does not provide independent experimental validation of the method.

The six Scale Ontology levels are: W0 Individual, W1 Organization, W2 Society, W3 Civilization, W4 Cosmos, and W5 Cross-scale. The Governance Hierarchy is the separate Personal/Team/Org workflow structure; it is not the Scale Ontology, and the two names must not be used interchangeably.

## Core claim (testable) / 核心主张（可检验）

On the same long-horizon task set, with metrics defined before the run, a BAS baseline + dual ledger yields a measurably higher recovery success rate and fewer rework rounds than the same workflow without a baseline. Until a pre-registered controlled comparison reports those denominators, this claim is untested, not established.

同任务集、指标先定义再跑：BAS 基线＋双账本的恢复成功率更高、返工轮次更少，可测优于无基线流程。对照研究报出分母前，此主张记未测，不记成立。

## Evidence grading / 证据分级

| Level | What exists | What it does not show |
|---|---|---|
| Concept 概念 | Baseline, retunability, dual ledger, Recover Before Reset (this README) | That the method improves outcomes |
| Demo 演示 | Browser concept demos (Topology, Cognitive OS, RAC, Z Scale, Scale Ontology) | Empirical results; outputs are illustrative |
| Engineering prototype 工程原型 | Issue→PR loop, CI, recovery drill detection 5/5, spec text in main | General effectiveness; one drill is one cell |
| Independent experiment 独立实验 | None yet (0) | — BAS-P001 Score 5/5 is self-recorded and does not represent method effectiveness |

External reviewers: see [REVIEW.md](REVIEW.md) for version, replication steps, known limitations, and how to file a review. References in the paper/book are unverified （待核验） until author, year, venue, and a stable link are supplied per item; see REVIEW.md checklist.

## BAS = RETUNABILITY

**RETUNABILITY (RE + TUNE + ABILITY) = RETURNABILITY + TUNABILITY**

**可再调 = 可回返 + 可调参，回到基线 + 微调 1 点 + 重新进入；Recover Before Reset（见下），不作绝对永不重置**

## Governance Hierarchy (3 Layers) - From Meaning Intelligence v0.2.0

One section only. The earlier short "3 Layers" summary has been merged into this detailed version; there is no second copy.

### Personal 个人层

- Record: 3 Tasks, each with Claim ID (e.g. BAS-P001); Fixed Template
- Score: 1-5 (see Scoring and Evidence below)
- Evidence: E0-E6 (see Scoring and Evidence below)
- Rule: Retune 1 point per day

### Team 团队层

- Record: Common Claim Registry, Status Draft / Under Test / Survived / Falsified; Common + Personal
- Rule: If fails threshold, mark or delete, do not defend

### Org 组织层

- Record: VERSION.yaml as Single Version Source; Template Library, Version + Review
- BAS version: 0.1.0, see VERSION.yaml (the single version source). Meaning Intelligence canon (Canon V7.0 / Research v0.2.0 / Stack v2.0) is the source of the 3 Layers, not the BAS version. White Paper v1.0 (matches book/Baseline_Whitepaper.pdf).
- Rule: Any version change only in VERSION.yaml

## Claim Governance

Each Claim has ID, Definition, Evidence Status, Claim Status, Test Method, Falsification Condition.

## Scoring and Evidence

Score and Evidence are two different scales. Do not use one as a substitute for the other.

### Score 1-5: Claim outcome

- 1 = No action
- 2 = Started
- 3 = Done
- 4 = Done well
- 5 = Done + Improved

A Score is self-recorded unless an independent replication says otherwise.

### Evidence E0-E6: three dimensions, never one blended score

E0-E6 are read on three separate dimensions; no denominator-free composite score may collapse them:

- Process state （流程状态）: where the work is in the pipeline. Push, posting （贴帖）, and merging are process nodes only; they are not evidence grades. Judgement sentence: "merged" states process state and says nothing about evidence quality or outcome.
- Evidence quality （证据质量）: how well each claim is independently checkable (source, bytes/hash, post/commit id, re-read). Judgement sentence: a claim without a re-checkable source is marked 待核实 (unverified), however far the process has advanced.
- Final outcome （最终结果）: whether the claim passed, failed, or is still open against its stated criterion. Judgement sentence: outcome is recorded only against the pre-stated criterion, with its denominator.

Example, three cells side by side: 流程状态＝已合并 / 证据质量＝待核实 / 最终结果＝未通过. Posting is not landing （贴了≠落地）: a posted claim with unverified evidence and an unmet criterion stays unpassed.

The E0-E6 stages below describe evidence traceability only:

- E0 = Discovery: an audit / review flags the issue
- E1 = Local file: the file on disk shows the issue
- E2 = Committed version: `git show HEAD:<file>` shows the same issue in the committed version
- E3 = Fix: the file is rewritten to the correct version
- E4 = Commit: the fix is committed and pushed, HEAD -> main
- E5 = Remote HEAD: `git ls-remote` confirms the fix is the remote HEAD
- E6 = No-cache verification: `curl -H 'Cache-Control: no-cache'` on the Raw URL returns the fixed version, and `git diff` against origin/main is empty

### How they combine

- A Claim may carry Score 5 only when E0-E6 are all present and traceable.
- Score alone is not evidence. Evidence alone does not set the Score; the Score is the outcome rating once E0-E6 are complete.
- Example: BAS-P001 is Score 5/5 (Done + Improved) with E0-E6 complete. That Score is self-recorded, not independent evaluation. See REPLICATION.md: this protocol tests reproducibility, not general effectiveness.


## Ledgers, recovery, and the Baseline contract

### Dual ledger （双账本）

- State ledger （状态账本）: current state; it may be restored to a named snapshot. Definition, recovery rule, and correction rule: state is restored only to a sealed snapshot, and a correction replaces state while citing the snapshot it supersedes.
- Event ledger （事件账本）: what happened; it is never erased. Definition, recovery rule, and correction rule: events are not restored or deleted; a correction is a new event citing the original event id and stating the voided scope. The project board is the current instance of the event ledger; old posts are corrected by new posts citing them, never edited or deleted.
- This section defines rules in text only; it does not create a new ledger system.

### Recover Before Reset

Recover Before Reset replaces any absolute "never reset". Default is recover/retune. Isolation or a controlled reset is entered only when at least one holds: (1) the baseline itself is polluted, (2) the snapshot is incomplete, or (3) authorization has been revoked. No automatic reset trigger is preset; a human approves each controlled reset.

Pre-reset checklist (all items checked before any reset): trigger condition named; isolation scope named; evidence sealed with hashes before reset; approver named; post-reset re-verification steps named; failure fallback named. If any item is missing, do not reset; record the missing item instead.

### Baseline contract: irreversible side effects

A Baseline snapshot restores internal state only. Irreversible external side effects do not revive or undo with a snapshot, and this contract does not promise external systems can be rolled back. Before recovery, verify each item against external reality:

- Already sent （已发送）: stays sent; recovery sends a correction, it does not unsend.
- Already published （已发布）: stays published; recovery publishes a correction citing the original.
- Already paid （已支付）: stays paid; recovery records the payment, it does not refund by snapshot.
- Authorization already revoked （已撤销授权）: stays revoked; recovery must re-obtain authorization, never restore it from snapshot.
- External deletion （外部删除）: stays deleted externally; recovery re-creates only with fresh authorization.
- Permission changes （权限变更）: current external permissions govern; snapshot permissions are not re-applied blindly.
- Quota consumed （额度消耗）: stays consumed; recovery budgets from the current reading.
- Received by a third party （第三方已接收）: receipt stands; recovery notifies, it cannot un-receive.

## Evidence - BAS Used to Fix BAS Itself

- **BAS-P001:** Fix .mcp.json Contamination, 0 Reset, Score 5/5 (self-recorded, not independent evaluation)
- Evidence: https://github.com/gogptsss/baseline-agent-system/blob/main/EVIDENCE-BAS-P001.md
- Replication: https://github.com/gogptsss/baseline-agent-system/blob/main/REPLICATION.md
- From 5x cannot stat to 4b10faf verified, Return to Baseline + Retune 1 point + Re-enter

## Live Demos

- GitHub Pages (simple): https://gogptsss.github.io/baseline-agent-system/
- Cloudflare Pages (full): https://baseline-agent-system.pages.dev
- Live (full, Custom Domain via Cloudflare Pages): https://mweb.us.ci/

## License

MIT License Copyright (c) 2026 gogptsss
