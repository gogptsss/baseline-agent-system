import { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, RotateCcw } from 'lucide-react';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { pick } from '../lib/i18n';
import { downloadBlob } from '../lib/download';
import { ModuleIntro } from './ModuleIntro';
import { RangeControl } from './RangeControl';

const copy = {
  zh: {
    eyebrow: 'Canvas · 浏览器动画',
    title: '三维拓扑演算器（非 Agent 实验）',
    description: '光谱螺旋方程式演化；PNG 导出仅为当前单帧，不是动画。',
    badge: '模拟动画',
    start: '开始',
    pause: '暂停',
    reset: '归零重置',
    export: '导出 PNG 帧',
    offset: 'ΔS(t) · 元认知偏移',
    speed: '演化速度',
    lift: '升维高度',
    dimension: '模拟维度',
    loops: '循环帧',
    running: '动画运行中',
    paused: '动画已暂停',
    reduced: '系统已启用“减少动态效果”，动画默认暂停；可手动开始。',
    canvas: '低维循环与光谱螺旋的三维拓扑模拟画布',
    fallback: '浏览器不支持 Canvas，无法显示拓扑模拟。',
    resetNotice: '已归零重置到基线。',
    exportNotice: '已导出 PNG 单帧（不是动画）。',
    exportError: 'PNG 导出失败，请重试。',
    lowDimension: '低维平面循环',
    verticalLift: '垂直升维',
  },
  en: {
    eyebrow: 'Canvas · Browser animation',
    title: '3D Topology Calculator (not an agent experiment)',
    description: 'Spectral spiral evolution; PNG export is one current frame, not an animation.',
    badge: 'Simulated animation',
    start: 'Start',
    pause: 'Pause',
    reset: 'Reset to Baseline',
    export: 'Export PNG Frame',
    offset: 'ΔS(t) · Metacognitive offset',
    speed: 'Evolution speed',
    lift: 'Dimension lift',
    dimension: 'Simulated dimension',
    loops: 'Loop frames',
    running: 'Animation running',
    paused: 'Animation paused',
    reduced: 'Reduced motion is enabled, so animation starts paused. You can start it manually.',
    canvas: '3D topology simulation canvas showing a low-dimensional loop and spectral spiral',
    fallback: 'Canvas is unavailable, so the topology simulation cannot be displayed.',
    resetNotice: 'Reset to baseline.',
    exportNotice: 'Exported one PNG frame (not an animation).',
    exportError: 'PNG export failed. Please try again.',
    lowDimension: 'LOW-DIMENSION LOOP',
    verticalLift: 'VERTICAL LIFT',
  },
};

function drawTopology(context, width, height, params, phase, lang) {
  const c = copy[lang];
  context.fillStyle = '#060b1f';
  context.fillRect(0, 0, width, height);

  context.strokeStyle = 'rgba(102, 230, 255, 0.08)';
  context.lineWidth = 1;
  for (let x = 0; x < width; x += 40) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, height);
    context.stroke();
  }
  for (let y = 0; y < height; y += 40) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }

  context.strokeStyle = 'rgba(243, 247, 255, 0.28)';
  context.setLineDash([6, 5]);
  context.beginPath();
  context.ellipse(width * 0.28, height * 0.62, 115, 38, 0, 0, Math.PI * 2);
  context.stroke();
  context.setLineDash([]);
  context.fillStyle = '#b4c2d4';
  context.font = '11px sans-serif';
  context.fillText(c.lowDimension, width * 0.28 - 62, height * 0.62 + 58);

  const centerX = width * 0.68;
  const centerY = height * 0.48;
  for (let index = 0; index < 240; index += 1) {
    const angle = index * 0.16 + phase * 0.02 * params.speed;
    const radius = 10 + index * 0.65;
    const x = centerX + Math.cos(angle) * radius * 0.9;
    const y =
      centerY +
      Math.sin(angle) * radius * 0.55 -
      index * (params.lift / 120) +
      Math.sin(phase * 0.03 + index * 0.1) * params.deltaS * 18;
    const hue = 190 + index * 0.7;
    context.fillStyle = `hsla(${hue}, 90%, 65%, ${0.35 + index / 240})`;
    context.beginPath();
    context.arc(x, y, 3 + Math.sin(index) * 0.8, 0, Math.PI * 2);
    context.fill();
  }

  context.strokeStyle = '#ffd166';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(centerX, centerY);
  context.lineTo(centerX + 70, centerY - 90);
  context.stroke();
  context.fillStyle = '#ffd166';
  context.font = 'bold 12px sans-serif';
  context.fillText(`ΔS(t) ${params.deltaS.toFixed(2)}`, centerX + 74, centerY - 92);
  context.fillStyle = '#66e6ff';
  context.fillText(c.verticalLift, centerX - 40, 24);
}

export function Topology({ lang, notify, active }) {
  const c = copy[lang];
  const canvasRef = useRef(null);
  const phaseRef = useRef(0);
  const reducedMotion = useReducedMotion();
  const [running, setRunning] = useState(
    () => !(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false),
  );
  const [deltaS, setDeltaS] = useState(0.42);
  const [speed, setSpeed] = useState(1.2);
  const [lift, setLift] = useState(68);
  const [loopFrames, setLoopFrames] = useState(0);
  const [redrawVersion, setRedrawVersion] = useState(0);
  const paramsRef = useRef({ deltaS, speed, lift });
  paramsRef.current = { deltaS, speed, lift };

  useEffect(() => {
    if (reducedMotion) setRunning(false);
  }, [reducedMotion]);

  useEffect(() => {
    if (!active) return undefined;
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return undefined;

    let animationId;
    let previousTime = performance.now();
    let lastUiUpdate = previousTime;

    const draw = () => {
      drawTopology(
        context,
        canvas.width,
        canvas.height,
        paramsRef.current,
        phaseRef.current,
        lang,
      );
    };

    const animate = (now) => {
      const elapsed = Math.min(now - previousTime, 64);
      previousTime = now;
      phaseRef.current += (elapsed / (1000 / 60)) * paramsRef.current.speed;
      draw();

      // UI updates are intentionally limited to once per second, never per frame.
      if (now - lastUiUpdate >= 1000) {
        setLoopFrames(Math.floor(phaseRef.current));
        lastUiUpdate = now;
      }
      animationId = requestAnimationFrame(animate);
    };

    draw();
    if (running) animationId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animationId);
  }, [active, running, lang, deltaS, speed, lift, redrawVersion]);

  const toggleRunning = () => {
    setRunning((current) => !current);
    notify(running ? c.paused : c.running);
  };

  const reset = () => {
    phaseRef.current = 0;
    setLoopFrames(0);
    setDeltaS(0.1);
    setLift(10);
    setRedrawVersion((current) => current + 1);
    notify(c.resetNotice);
  };

  const exportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (typeof canvas.toBlob !== 'function') {
      notify(c.exportError);
      return;
    }
    canvas.toBlob((blob) => {
      if (!blob) {
        notify(c.exportError);
        return;
      }
      downloadBlob(blob, 'topology-spiral.png');
      notify(c.exportNotice);
    }, 'image/png');
  };

  const dimension = (1 + lift / 100 + deltaS).toFixed(2);

  return (
    <section id="topology-panel" className="panel" aria-labelledby="topology-title" tabIndex={-1}>
      <ModuleIntro
        eyebrow={c.eyebrow}
        title={<span id="topology-title">{c.title}</span>}
        description={c.description}
        badge={c.badge}
      />

      <div className="toolbar">
        <button type="button" className="button button-primary" onClick={toggleRunning} aria-pressed={running}>
          {running ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
          {running ? c.pause : c.start}
        </button>
        <button type="button" className="button" onClick={reset}>
          <RotateCcw size={16} aria-hidden="true" />
          {c.reset}
        </button>
        <button type="button" className="button button-gold" onClick={exportPng}>
          <Download size={16} aria-hidden="true" />
          {c.export}
        </button>
      </div>

      <div className="simulation-status" role="status">
        <span className={`status-dot${running ? ' is-running' : ''}`} aria-hidden="true" />
        {running ? c.running : c.paused}
      </div>
      {reducedMotion ? <p className="field-hint motion-hint">{c.reduced}</p> : null}

      <div className="canvas-wrap">
        <canvas
          ref={canvasRef}
          width={1000}
          height={440}
          role="img"
          aria-label={c.canvas}
        >
          {c.fallback}
        </canvas>
      </div>

      <dl className="metric-strip">
        <div>
          <dt>{c.dimension}</dt>
          <dd>{dimension} D</dd>
        </div>
        <div>
          <dt>{c.loops}</dt>
          <dd>{loopFrames}</dd>
        </div>
      </dl>

      <div className="grid grid-three range-grid">
        <RangeControl
          id="topology-offset"
          label={c.offset}
          value={deltaS}
          min={0}
          max={1}
          step={0.01}
          displayValue={deltaS.toFixed(2)}
          onChange={setDeltaS}
        />
        <RangeControl
          id="topology-speed"
          label={c.speed}
          value={speed}
          min={0.2}
          max={3}
          step={0.1}
          displayValue={speed.toFixed(1)}
          onChange={setSpeed}
        />
        <RangeControl
          id="topology-lift"
          label={c.lift}
          value={lift}
          min={0}
          max={100}
          step={1}
          displayValue={`${lift}%`}
          onChange={setLift}
        />
      </div>
    </section>
  );
}
