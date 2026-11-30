import { useEffect, useRef, useState } from 'react';
import {
  BrainCircuit,
  Eye,
  ListChecks,
  Network,
  RefreshCw,
  ScanEye,
  Zap,
} from 'lucide-react';
import { cognitiveModules, witnessDimensions } from '../content';
import { pick } from '../lib/i18n';
import { ModuleIntro } from './ModuleIntro';
import { RangeControl } from './RangeControl';

const iconMap = {
  eye: Eye,
  memory: BrainCircuit,
  reasoning: Network,
  planning: ListChecks,
  execution: Zap,
  reflection: RefreshCw,
};

const copy = {
  zh: {
    eyebrow: '六个预设模块 · 自评滑块',
    title: '认知 OS 演示',
    description: '模块容量是预设演示值，W0–W5 滑块是自评输入；均不是经验证的能力测量。',
    badge: '预设 / 自评',
    modules: '认知模块',
    presetCapacity: '预设演示容量',
    demoState: '演示状态',
    witness: 'W0–W5 目击层级自评',
    witnessDescription: '调整 1–5 的自评分数，雷达图仅用于可视化当前输入。',
    average: '平均目击得分',
    score: '分',
    canvas: 'W0 至 W5 六维自评雷达图',
    fallback: '浏览器不支持 Canvas，无法显示雷达图。',
  },
  en: {
    eyebrow: 'Six preset modules · Self-assessment sliders',
    title: 'Cognitive OS Demo',
    description: 'Module capacities are preset demo values and W0–W5 sliders are self-assessment inputs, not validated capability measurements.',
    badge: 'Preset / Self-assessment',
    modules: 'Cognitive modules',
    presetCapacity: 'Preset demo capacity',
    demoState: 'DEMO STATE',
    witness: 'W0–W5 witness self-assessment',
    witnessDescription: 'Adjust self-assessment scores from 1 to 5. The radar chart only visualizes the current input.',
    average: 'Average witness score',
    score: 'points',
    canvas: 'Six-dimensional W0 to W5 self-assessment radar chart',
    fallback: 'Canvas is unavailable, so the radar chart cannot be displayed.',
  },
};

function drawRadar(canvas, scores) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const { width, height } = canvas;
  const centerX = width / 2;
  const centerY = height / 2;
  const radius = 86;
  const pointAt = (index, scale) => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / scores.length;
    return [centerX + Math.cos(angle) * radius * scale, centerY + Math.sin(angle) * radius * scale];
  };

  context.clearRect(0, 0, width, height);
  context.fillStyle = '#0a1128';
  context.fillRect(0, 0, width, height);
  context.lineWidth = 1;
  context.strokeStyle = 'rgba(102, 230, 255, 0.25)';

  for (let ring = 1; ring <= 5; ring += 1) {
    context.beginPath();
    scores.forEach((_, index) => {
      const [x, y] = pointAt(index, ring / 5);
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.closePath();
    context.stroke();
  }

  scores.forEach((_, index) => {
    const [x, y] = pointAt(index, 1);
    context.beginPath();
    context.moveTo(centerX, centerY);
    context.lineTo(x, y);
    context.stroke();
  });

  context.beginPath();
  scores.forEach((score, index) => {
    const [x, y] = pointAt(index, score / 5);
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.closePath();
  context.fillStyle = 'rgba(255, 209, 102, 0.28)';
  context.fill();
  context.strokeStyle = '#ffd166';
  context.lineWidth = 2;
  context.stroke();

  context.fillStyle = '#f3f7ff';
  context.font = '11px sans-serif';
  witnessDimensions.forEach((dimension, index) => {
    const [x, y] = pointAt(index, 1.22);
    context.fillText(dimension.code, x - 8, y + 4);
  });
}

export function CognitiveOS({ lang }) {
  const c = copy[lang];
  const [selectedId, setSelectedId] = useState(1);
  const [scores, setScores] = useState([2, 3, 4, 3, 2, 1]);
  const canvasRef = useRef(null);
  const selected = cognitiveModules.find((module) => module.id === selectedId);
  const SelectedIcon = iconMap[selected.icon];
  const average = (scores.reduce((sum, score) => sum + score, 0) / scores.length).toFixed(2);

  useEffect(() => {
    if (canvasRef.current) drawRadar(canvasRef.current, scores);
  }, [scores]);

  const updateScore = (index, value) => {
    setScores((current) => current.map((score, scoreIndex) => (scoreIndex === index ? value : score)));
  };

  return (
    <section id="cognitive-panel" className="panel" aria-labelledby="cognitive-title" tabIndex={-1}>
      <ModuleIntro
        eyebrow={c.eyebrow}
        title={<span id="cognitive-title">{c.title}</span>}
        description={c.description}
        badge={c.badge}
      />

      <div className="grid grid-two cognitive-grid">
        <section className="subpanel" aria-labelledby="cognitive-modules-title">
          <h3 id="cognitive-modules-title">{c.modules}</h3>
          <div className="cognitive-modules">
            {cognitiveModules.map((module) => {
              const Icon = iconMap[module.icon];
              const active = selectedId === module.id;
              return (
                <button
                  key={module.id}
                  type="button"
                  className={`cognitive-module${active ? ' is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => setSelectedId(module.id)}
                >
                  <Icon size={22} aria-hidden="true" />
                  <span>
                    {module.id}. {pick(lang, module.zh, module.en)}
                  </span>
                  <small>{module.capacity}%</small>
                </button>
              );
            })}
          </div>

          <div className="selected-module" aria-live="polite">
            <div className="selected-module-heading">
              <strong>
                <SelectedIcon size={18} aria-hidden="true" />
                {selected.id}. {pick(lang, selected.zh, selected.en)}
              </strong>
              <span>{c.demoState}</span>
            </div>
            <div
              className="capacity-track"
              role="meter"
              aria-label={`${pick(lang, selected.zh, selected.en)} · ${c.presetCapacity}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={selected.capacity}
            >
              <span style={{ width: `${selected.capacity}%` }} />
            </div>
            <p className="muted">{pick(lang, selected.log.zh, selected.log.en)}</p>
          </div>
        </section>

        <section className="subpanel" aria-labelledby="witness-title">
          <h3 id="witness-title">{c.witness}</h3>
          <p className="field-hint">{c.witnessDescription}</p>
          <div className="witness-layout">
            <canvas ref={canvasRef} width={240} height={240} role="img" aria-label={c.canvas}>
              {c.fallback}
            </canvas>
            <div className="witness-controls">
              {witnessDimensions.map((dimension, index) => (
                <RangeControl
                  key={dimension.code}
                  id={`witness-${dimension.code}`}
                  label={`${dimension.code} · ${pick(lang, dimension.zh, dimension.en)}`}
                  value={scores[index]}
                  min={1}
                  max={5}
                  step={1}
                  displayValue={`${scores[index]} / 5`}
                  onChange={(value) => updateScore(index, value)}
                />
              ))}
            </div>
          </div>
          <output className="assessment-result" aria-live="polite">
            <span>{c.average}</span>
            <strong>
              {average} / 5 {c.score}
            </strong>
          </output>
        </section>
      </div>
    </section>
  );
}
