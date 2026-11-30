import { Download, ExternalLink, FileText } from 'lucide-react';
import { governanceLevels } from '../content';
import { pick } from '../lib/i18n';
import { ModuleIntro } from './ModuleIntro';

const copy = {
  zh: {
    eyebrow: '概念论文 · 未经同行评审',
    title: '基于基线的可逆智能体：从拓扑循环到六层治理映射',
    description: '概念稿 · 2026 · 公式是设计假设，页面交互是浏览器端模拟。',
    badge: '未经独立验证',
    abstract: '摘要',
    abstractText:
      '本文提出以稳定基线为锚的智能体范式：当元认知偏移 ΔS(t) 超过临界阈值，系统不再在低维平面重复旧循环，而是获得垂直升维的能力。本页面展示概念模型与浏览器端模拟；当前版本未提供实验数据、真实 Agent 控制或独立验证。',
    keywords: '关键词',
    keywordsText: 'Baseline 基线 · 可逆性 · ΔS(t) · 拓扑 · 治理同构',
    model: '数学模型',
    dimension: '维度',
    discrete: '离散范式',
    continuous: '连续范式',
    state: '状态',
    jump: '跳变',
    flow: '流动',
    time: '时间',
    discreteSteps: '离散步',
    continuousEvolution: '连续演化',
    reset: '重置',
    hardRestart: '硬重启',
    zeroReset: '归零（定义待明确）',
    risk: '风险',
    accumulatedError: '累积误差',
    reversibleCorrection: '可逆校正（概念）',
    mapping: '六层治理映射',
    scale: '尺度',
    level: '层级',
    rule: '同构规则',
    claimTitle: 'Claim 治理登记',
    claimDescription:
      '每个 Claim 包含 ID、定义、证据状态、Claim 状态、测试方法与证伪条件。Score 与 Evidence 不可互相替代。',
    claimId: 'Claim ID',
    definition: '定义',
    evidence: '证据状态',
    claimStatus: 'Claim 状态',
    testMethod: '测试方法',
    falsification: '证伪条件',
    claimDefinition: '修复 .mcp.json 污染并返回 BAS 基线',
    claimEvidence: 'E0–E6（自记录）',
    claimMethod: 'git show HEAD、远程 HEAD 与无缓存原始文件核对',
    claimFalsification: '提交版本或远程版本仍包含污染',
    statuses: '合法状态：Draft / Under Test / Survived / Falsified。',
    references: '参考文献 · 待核验',
    referencesWarning:
      '以下条目缺 DOI 或稳定来源链接，尚未独立核验，不应作为有效性证据。',
    formula: '公式卡',
    readingNote: '阅读要点',
    readingText: '先看基线，再看升维。没有稳定锚点，任何灵感都会回落为循环。',
    diagramAlt: 'Personal、Team、Organization 三层工作流程图',
    resources: '真实资源',
    diagram: '三层图（PNG）',
    narrationCn: '中文旁白（TXT）',
    narrationEn: '英文旁白（TXT）',
    subtitles: '英文字幕（SRT）',
    boundaries: 'README 边界说明',
  },
  en: {
    eyebrow: 'Concept note · Not peer reviewed',
    title: 'Reversible Agents on a Baseline: From Topological Loops to Six-Level Governance',
    description: 'Concept draft · 2026 · Equations are design hypotheses; interactions are browser-side simulations.',
    badge: 'Not independently validated',
    abstract: 'Abstract',
    abstractText:
      'This concept note outlines a baseline-anchored agent framework. When metacognitive offset ΔS(t) crosses a critical threshold, the proposed system seeks vertical lift instead of repeating a low-dimensional loop. The equations express design hypotheses and the page interactions are browser-side illustrations. No experimental data, live agent control, or independent validation is provided.',
    keywords: 'Keywords',
    keywordsText: 'Baseline · Reversibility · ΔS(t) · Topology · Governance isomorphism',
    model: 'Mathematical model',
    dimension: 'Dimension',
    discrete: 'Discrete',
    continuous: 'Continuous',
    state: 'State',
    jump: 'Jump',
    flow: 'Flow',
    time: 'Time',
    discreteSteps: 'Discrete steps',
    continuousEvolution: 'Continuous evolution',
    reset: 'Reset',
    hardRestart: 'Hard restart',
    zeroReset: 'Zero reset (definition pending)',
    risk: 'Risk',
    accumulatedError: 'Accumulated error',
    reversibleCorrection: 'Reversible correction (concept)',
    mapping: 'Six-level governance mapping',
    scale: 'Scale',
    level: 'Level',
    rule: 'Isomorphic rule',
    claimTitle: 'Claim governance registry',
    claimDescription:
      'Each Claim has an ID, definition, evidence status, claim status, test method, and falsification condition. Score and Evidence are not interchangeable.',
    claimId: 'Claim ID',
    definition: 'Definition',
    evidence: 'Evidence status',
    claimStatus: 'Claim status',
    testMethod: 'Test method',
    falsification: 'Falsification condition',
    claimDefinition: 'Fix .mcp.json contamination and return to the BAS baseline',
    claimEvidence: 'E0–E6 (self-recorded)',
    claimMethod: 'git show HEAD, remote HEAD, and no-cache raw-file checks',
    claimFalsification: 'Committed or remote version still contains contamination',
    statuses: 'Legal statuses: Draft / Under Test / Survived / Falsified.',
    references: 'References · Unverified',
    referencesWarning:
      'These entries lack DOIs or stable source links and are not independently verified. They are not evidence of effectiveness.',
    formula: 'Formula card',
    readingNote: 'Reading note',
    readingText: 'Read the baseline first, then the lift. Without a stable anchor, any insight falls back into a loop.',
    diagramAlt: 'Personal, Team, and Organization three-layer workflow diagram',
    resources: 'Real resources',
    diagram: 'Three-layer diagram (PNG)',
    narrationCn: 'Chinese narration (TXT)',
    narrationEn: 'English narration (TXT)',
    subtitles: 'English subtitles (SRT)',
    boundaries: 'README evidence boundaries',
  },
};

const dimensionRows = [
  ['state', 'jump', 'flow'],
  ['time', 'discreteSteps', 'continuousEvolution'],
  ['reset', 'hardRestart', 'zeroReset'],
  ['risk', 'accumulatedError', 'reversibleCorrection'],
];

export function Paper({ lang }) {
  const c = copy[lang];
  return (
    <section id="paper-panel" className="panel paper-panel" aria-labelledby="paper-title" tabIndex={-1}>
      <ModuleIntro
        eyebrow={c.eyebrow}
        title={<span id="paper-title">{c.title}</span>}
        description={c.description}
        badge={c.badge}
      />

      <div className="paper-layout">
        <article className="paper-content">
          <section className="paper-section">
            <h3>1 · {c.abstract}</h3>
            <p>{c.abstractText}</p>
            <p className="keyword-line">
              <strong>{c.keywords}:</strong> {c.keywordsText}
            </p>
          </section>

          <section className="paper-section">
            <h3>2 · {c.model}</h3>
            <div className="formula-block" aria-label={c.model}>
              <div>ΔS(t) = S(t+1) − S(t)</div>
              <div>SG = Capacity − Demand</div>
              <div>Loop(t+1) = f(Loop(t)) + ΔS(t) · Lift</div>
              <div>Spiral: r(θ) = r₀ · e^(kθ), z(θ) = Lift · θ</div>
            </div>
            <div className="table-scroll" tabIndex={0} role="region" aria-label={c.model}>
              <table>
                <thead>
                  <tr>
                    <th scope="col">{c.dimension}</th>
                    <th scope="col">{c.discrete}</th>
                    <th scope="col">{c.continuous}</th>
                  </tr>
                </thead>
                <tbody>
                  {dimensionRows.map((row) => (
                    <tr key={row[0]}>
                      <th scope="row">{c[row[0]]}</th>
                      <td>{c[row[1]]}</td>
                      <td>{c[row[2]]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="paper-section">
            <h3>3 · {c.mapping}</h3>
            <div className="table-scroll" tabIndex={0} role="region" aria-label={c.mapping}>
              <table>
                <thead>
                  <tr>
                    <th scope="col">{c.level}</th>
                    <th scope="col">{c.scale}</th>
                    <th scope="col">{c.rule}</th>
                  </tr>
                </thead>
                <tbody>
                  {governanceLevels.map((level) => (
                    <tr key={level.code}>
                      <th scope="row">{level.code}</th>
                      <td>{pick(lang, level.zh, level.en)}</td>
                      <td>{pick(lang, level.rule.zh, level.rule.en)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="paper-section">
            <h3>4 · {c.claimTitle}</h3>
            <p>{c.claimDescription}</p>
            <div className="table-scroll" tabIndex={0} role="region" aria-label={c.claimTitle}>
              <table>
                <thead>
                  <tr>
                    <th scope="col">{c.claimId}</th>
                    <th scope="col">{c.definition}</th>
                    <th scope="col">{c.evidence}</th>
                    <th scope="col">{c.claimStatus}</th>
                    <th scope="col">{c.testMethod}</th>
                    <th scope="col">{c.falsification}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">BAS-P001</th>
                    <td>{c.claimDefinition}</td>
                    <td>{c.claimEvidence}</td>
                    <td>Survived</td>
                    <td>{c.claimMethod}</td>
                    <td>{c.claimFalsification}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="field-hint">{c.statuses}</p>
          </section>

          <section className="paper-section">
            <h3>5 · {c.references}</h3>
            <p className="warning-text">{c.referencesWarning}</p>
            <ul className="reference-list">
              <li>
                Baseline Lab. (2026). <i>Reversible agents and baseline anchoring.</i>{' '}
                Journal of Cognitive Systems, 1(1), 1–18.
              </li>
              <li>
                Chen, L., &amp; Wang, M. (2025). <i>Topology and metacognition.</i>{' '}
                Complex Systems Review, 12(4), 88–104.
              </li>
            </ul>
          </section>
        </article>

        <aside className="paper-sidebar" aria-label={c.resources}>
          <section className="side-card">
            <p className="eyebrow">{c.formula}</p>
            <div className="formula-block compact">
              <div>ΔS(t)</div>
              <div>SG &lt; 0 → N-1-0</div>
              <div>W0 → W5</div>
            </div>
          </section>

          <section className="side-card">
            <p className="eyebrow">{c.readingNote}</p>
            <p className="muted">{c.readingText}</p>
          </section>

          <figure className="side-card diagram-card">
            <img src="./assets/diagram_3layers_EN.png" alt={c.diagramAlt} loading="lazy" />
            <figcaption>{c.diagram}</figcaption>
          </figure>

          <section className="side-card">
            <p className="eyebrow">{c.resources}</p>
            <div className="resource-links">
              <a href="./README.md#current-implementation-and-evidence-boundaries" target="_blank" rel="noreferrer">
                <FileText size={17} aria-hidden="true" />
                {c.boundaries}
                <ExternalLink size={14} aria-hidden="true" />
              </a>
              <a href="./assets/diagram_3layers_EN.png" download>
                <Download size={17} aria-hidden="true" />
                {c.diagram}
              </a>
              <a href="./narration_CN.txt" download>
                <Download size={17} aria-hidden="true" />
                {c.narrationCn}
              </a>
              <a href="./narration_EN.txt" download>
                <Download size={17} aria-hidden="true" />
                {c.narrationEn}
              </a>
              <a href="./narration_EN.srt" download>
                <Download size={17} aria-hidden="true" />
                {c.subtitles}
              </a>
            </div>
          </section>
        </aside>
      </div>
    </section>
  );
}
