import { useMemo, useState } from 'react';
import { Download, FileJson, FileSpreadsheet, FileText } from 'lucide-react';
import { zScaleQuestions } from '../content';
import { pick } from '../lib/i18n';
import { calculateZScale, Z_SCALE_ITEM_COUNT } from '../lib/logic';
import { downloadText } from '../lib/download';
import { ModuleIntro } from './ModuleIntro';

const copy = {
  zh: {
    eyebrow: '10 题 · 未验证量表 · 仅存浏览器内存',
    title: 'Z Scale 自评演示 · 本地计算',
    description: '这是未验证的自评演示，不是心理测量、诊断或研究数据集。',
    badge: '自评模拟',
    collected: '已收集样本',
    submit: '提交测评 · 计算 Z Scale',
    totalAverage: '总分 / 均分',
    high: '高基线 · 稳定（自评分级）',
    mid: '中基线 · 可提升（自评分级）',
    low: '低基线 · 建议归零练习（自评分级）',
    csv: '导出 CSV',
    json: '导出 JSON',
    report: '导出报告',
    exportHint: 'CSV / JSON / TXT 通过浏览器 Blob 在本地生成，不上传任何数据。',
    submitNotice: '已提交并记录到当前页面内存。',
    exportNotice: '已导出本地自评文件',
    scoreLegend: '1 = 从不，5 = 总是',
    resultLabel: '自评结果（非实证）',
  },
  en: {
    eyebrow: '10 items · Unvalidated scale · Browser memory only',
    title: 'Z Scale Self-Assessment Demo · Local Calculation',
    description: 'This is an unvalidated self-assessment demo, not a psychological measurement, diagnosis, or research dataset.',
    badge: 'Self-assessment simulation',
    collected: 'Collected',
    submit: 'Submit Assessment · Calculate Z Scale',
    totalAverage: 'TOTAL / AVERAGE',
    high: 'High baseline · Stable (self-rated level)',
    mid: 'Mid baseline · Improvable (self-rated level)',
    low: 'Low baseline · Reset practice suggested (self-rated level)',
    csv: 'Export CSV',
    json: 'Export JSON',
    report: 'Export Report',
    exportHint: 'CSV / JSON / TXT files are generated locally with Blob. No data is uploaded.',
    submitNotice: 'Submitted and recorded in current page memory.',
    exportNotice: 'Exported local self-assessment file',
    scoreLegend: '1 = Never, 5 = Always',
    resultLabel: 'Self-assessment result (not empirical evidence)',
  },
};

const levelLabels = {
  zh: { high: copy.zh.high, mid: copy.zh.mid, low: copy.zh.low },
  en: { high: copy.en.high, mid: copy.en.mid, low: copy.en.low },
};

export function ZScale({ lang, notify }) {
  const c = copy[lang];
  const [answers, setAnswers] = useState(() => Array(Z_SCALE_ITEM_COUNT).fill(3));
  const [submitted, setSubmitted] = useState(false);
  const [collected, setCollected] = useState(0);
  const summary = useMemo(() => calculateZScale(answers), [answers]);

  const selectAnswer = (questionIndex, score) => {
    setAnswers((current) =>
      current.map((answer, index) => (index === questionIndex ? score : answer)),
    );
    setSubmitted(false);
  };

  const submit = () => {
    setSubmitted(true);
    setCollected((current) => current + 1);
    notify(c.submitNotice);
  };

  const exportCsv = () => {
    const rows = answers.map((answer, index) => `Q${index + 1},${answer}`);
    rows.push(`total,${summary.total}`, `average,${summary.average.toFixed(2)}`, `level,${summary.level}`);
    downloadText('zscale.csv', `question,score\n${rows.join('\n')}\n`, 'text/csv;charset=utf-8');
    notify(`${c.exportNotice}: zscale.csv`);
  };

  const exportJson = () => {
    const payload = {
      scale: 'BAS Z Scale — unvalidated self-assessment demo',
      collected,
      total: summary.total,
      average: summary.average,
      level: summary.level,
      answers,
      timestamp: new Date().toISOString(),
      notice: 'Self-report only; not independently validated or empirical evidence.',
    };
    downloadText('zscale.json', JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
    notify(`${c.exportNotice}: zscale.json`);
  };

  const exportReport = () => {
    const report = [
      'BASELINE Z SCALE REPORT',
      'Scale: Unvalidated self-assessment demo',
      `Collected: ${collected}`,
      `Total: ${summary.total}/50`,
      `Average: ${summary.average.toFixed(2)}`,
      `Level: ${levelLabels[lang][summary.level]}`,
      `Answers: ${answers.join(', ')}`,
      'Principle: Consistency, Reversibility, Recursion, Zero Reset.',
      'Notice: Self-report only; not independently validated or empirical evidence.',
      '',
    ].join('\n');
    downloadText('zscale-report.txt', report, 'text/plain;charset=utf-8');
    notify(`${c.exportNotice}: zscale-report.txt`);
  };

  return (
    <section id="zscale-panel" className="panel" aria-labelledby="zscale-title" tabIndex={-1}>
      <ModuleIntro
        eyebrow={c.eyebrow}
        title={<span id="zscale-title">{c.title}</span>}
        description={c.description}
        badge={c.badge}
      />

      <div className="assessment-meta">
        <span className="sample-count">
          {c.collected}: <strong>{collected}</strong>
        </span>
        <span className="field-hint">{c.scoreLegend}</span>
      </div>

      <div className="grid grid-two question-grid">
        {zScaleQuestions.map((question, questionIndex) => (
          <fieldset className="question-card" key={question.en}>
            <legend>
              <span className="question-number">Q{questionIndex + 1}.</span>{' '}
              {pick(lang, question.zh, question.en)}
            </legend>
            <div className="score-options">
              {[1, 2, 3, 4, 5].map((score) => (
                <button
                  key={score}
                  type="button"
                  className={answers[questionIndex] === score ? 'is-selected' : ''}
                  aria-pressed={answers[questionIndex] === score}
                  onClick={() => selectAnswer(questionIndex, score)}
                >
                  {score}
                </button>
              ))}
            </div>
          </fieldset>
        ))}
      </div>

      <button type="button" className="button button-gold button-full submit-button" onClick={submit}>
        {c.submit}
      </button>

      {submitted ? (
        <section className="zscale-result" aria-labelledby="zscale-result-title">
          <p className="eyebrow" id="zscale-result-title">{c.resultLabel}</p>
          <p className="result-label">{c.totalAverage}</p>
          <p className="result-value">
            {summary.total} / 50 <span>·</span> {summary.average.toFixed(2)}
          </p>
          <p className="result-level">{levelLabels[lang][summary.level]}</p>
        </section>
      ) : null}

      <div className="grid grid-three export-grid">
        <button type="button" className="button" onClick={exportCsv}>
          <FileSpreadsheet size={17} aria-hidden="true" />
          {c.csv}
        </button>
        <button type="button" className="button" onClick={exportJson}>
          <FileJson size={17} aria-hidden="true" />
          {c.json}
        </button>
        <button type="button" className="button button-gold" onClick={exportReport}>
          <FileText size={17} aria-hidden="true" />
          {c.report}
        </button>
      </div>
      <p className="export-hint">
        <Download size={15} aria-hidden="true" />
        {c.exportHint}
      </p>
    </section>
  );
}
