import { useMemo, useState } from 'react';
import { Building2, Globe2, Landmark, Network, User, Users } from 'lucide-react';
import { governanceLevels } from '../content';
import { pick } from '../lib/i18n';
import { calculateGovernanceScores } from '../lib/logic';
import { ModuleIntro } from './ModuleIntro';
import { RangeControl } from './RangeControl';

const iconMap = {
  user: User,
  building: Building2,
  users: Users,
  landmark: Landmark,
  globe: Globe2,
  network: Network,
};

const copy = {
  zh: {
    eyebrow: 'W0–W5 · 固定显示公式',
    title: '尺度本体 W0–W5 演示',
    description: '六层映射用于说明概念：个体 → 组织 → 社会 → 文明 → 宇宙 → 跨尺度。',
    badge: '固定公式模拟',
    consistency: '一致性 Consistency',
    reversibility: '可逆性 Reversibility',
    recursion: '递归 Recursion',
    result: '模拟结果（非实证）',
    resultText: (consistency, reversibility, recursion) =>
      `当一致性 ${consistency}%、可逆性 ${reversibility}%、递归 ${recursion}% 时，固定公式仅用于界面演示；并未证明真实层级间规则同步，也不保证回滚。`,
    formula: '显示公式：round((一致性 + 可逆性 + 递归) / 3 − 层级序号 × 2)',
  },
  en: {
    eyebrow: 'W0–W5 · Fixed display formula',
    title: 'Scale Ontology W0–W5 Demo',
    description: 'The six-level mapping is illustrative: Individual → Organization → Society → Civilization → Cosmos → Cross-scale.',
    badge: 'Fixed-formula simulation',
    consistency: 'Consistency',
    reversibility: 'Reversibility',
    recursion: 'Recursion',
    result: 'Simulation output (not empirical evidence)',
    resultText: (consistency, reversibility, recursion) =>
      `With consistency ${consistency}%, reversibility ${reversibility}%, and recursion ${recursion}%, the fixed formula is for interface demonstration only. It does not show synchronization across real-world levels or guarantee rollback.`,
    formula: 'Display formula: round((consistency + reversibility + recursion) / 3 − level index × 2)',
  },
};

export function Governance({ lang }) {
  const c = copy[lang];
  const [values, setValues] = useState({ consistency: 78, reversibility: 82, recursion: 71 });
  const scores = useMemo(
    () => calculateGovernanceScores(values.consistency, values.reversibility, values.recursion),
    [values],
  );

  const updateValue = (key, value) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  return (
    <section id="governance-panel" className="panel" aria-labelledby="governance-title" tabIndex={-1}>
      <ModuleIntro
        eyebrow={c.eyebrow}
        title={<span id="governance-title">{c.title}</span>}
        description={c.description}
        badge={c.badge}
      />

      <div className="grid grid-three range-grid">
        <RangeControl
          id="governance-consistency"
          label={c.consistency}
          value={values.consistency}
          min={0}
          max={100}
          displayValue={`${values.consistency}%`}
          onChange={(value) => updateValue('consistency', value)}
        />
        <RangeControl
          id="governance-reversibility"
          label={c.reversibility}
          value={values.reversibility}
          min={0}
          max={100}
          displayValue={`${values.reversibility}%`}
          onChange={(value) => updateValue('reversibility', value)}
        />
        <RangeControl
          id="governance-recursion"
          label={c.recursion}
          value={values.recursion}
          min={0}
          max={100}
          displayValue={`${values.recursion}%`}
          onChange={(value) => updateValue('recursion', value)}
        />
      </div>

      <ol className="governance-flow" aria-label={c.title}>
        {governanceLevels.map((level, index) => {
          const Icon = iconMap[level.icon];
          return (
            <li key={level.code} className={index === 0 ? 'is-anchor' : ''}>
              <div className="governance-card">
                <Icon size={25} aria-hidden="true" />
                <span className="governance-code">{level.code}</span>
                <strong>{pick(lang, level.zh, level.en)}</strong>
                <span className="governance-rule">{pick(lang, level.rule.zh, level.rule.en)}</span>
                <output aria-label={`${level.code} ${pick(lang, level.zh, level.en)}`}>
                  {scores[index]}%
                </output>
              </div>
            </li>
          );
        })}
      </ol>

      <section className="governance-result" aria-live="polite">
        <strong>{c.result}:</strong>{' '}
        {c.resultText(values.consistency, values.reversibility, values.recursion)}
        <p className="field-hint">{c.formula}</p>
      </section>
    </section>
  );
}
