import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { getNextRacState, RAC_STATES } from '../lib/logic';
import { pick } from '../lib/i18n';
import { ModuleIntro } from './ModuleIntro';
import { RangeControl } from './RangeControl';

const copy = {
  zh: {
    eyebrow: '本地状态机 · 不会控制外部 Agent',
    title: 'RAC 可逆 Agent 控制器（前端模拟）',
    description: 'SUSPENDED → RETURN → RESET → READY；所有动作只改变当前页面内的演示状态。',
    badge: '状态机模拟',
    capacityFormula: 'SG = 容量 − 需求',
    overload: '过载：模拟触发 N-1-0',
    safe: '安全：仍有余量',
    demand: '需求 Demand',
    capacity: '容量 Capacity',
    stateMachine: '状态机',
    advance: '推进 N-1-0 协议',
    normalize: 'N = Normalize · 挂起',
    normalizeText: '暂停模拟行动，保护基线。',
    return: '1 = Return · 回基线',
    returnText: '回到最后稳定状态。',
    reset: '0 = Zero Reset · 归零',
    resetText: '主动清零，重新进入 READY。',
    log: '协议日志',
    initialLog: '系统就绪 · SG 监测中',
    autoLog: 'SG < 0，模拟触发 N-1-0',
    readyLog: '协议完成，恢复安全演示参数',
    seconds: '秒',
  },
  en: {
    eyebrow: 'Local state machine · No external Agent control',
    title: 'RAC Reversible Agent Controller (front-end simulation)',
    description: 'SUSPENDED → RETURN → RESET → READY; every action changes only the current page’s demo state.',
    badge: 'State-machine simulation',
    capacityFormula: 'SG = Capacity − Demand',
    overload: 'Overload: N-1-0 triggered in simulation',
    safe: 'Safe: capacity remains',
    demand: 'Demand',
    capacity: 'Capacity',
    stateMachine: 'State machine',
    advance: 'Advance N-1-0',
    normalize: 'N = Normalize · Suspend',
    normalizeText: 'Pause simulated action and protect the baseline.',
    return: '1 = Return · Baseline',
    returnText: 'Return to the last stable state.',
    reset: '0 = Zero Reset',
    resetText: 'Clear actively and re-enter READY.',
    log: 'Protocol log',
    initialLog: 'System ready · SG monitoring',
    autoLog: 'SG < 0; N-1-0 triggered in simulation',
    readyLog: 'Protocol complete; safe demo parameters restored',
    seconds: 's',
  },
};

export function RacController({ lang, notify, active }) {
  const c = copy[lang];
  const [demand, setDemand] = useState(78);
  const [capacity, setCapacity] = useState(62);
  const [state, setState] = useState('READY');
  const [elapsed, setElapsed] = useState(0);
  const [logs, setLogs] = useState([]);
  const logId = useRef(0);
  const initializedLog = useRef(false);
  const overloadArmed = useRef(true);
  const sg = capacity - demand;

  const addLog = useCallback((message) => {
    logId.current += 1;
    const entry = {
      id: logId.current,
      time: new Date(),
      message,
    };
    setLogs((current) => [entry, ...current].slice(0, 30));
  }, []);

  useEffect(() => {
    if (!active || initializedLog.current) return;
    initializedLog.current = true;
    addLog({ zh: c.initialLog, en: copy.en.initialLog });
  }, [active, addLog, c.initialLog]);

  useEffect(() => {
    if (!active) return;
    if (sg >= 0) {
      overloadArmed.current = true;
      return;
    }
    if (state === 'READY' && overloadArmed.current) {
      overloadArmed.current = false;
      setState('SUSPENDED');
      addLog({ zh: `${c.autoLog} · SG=${sg}`, en: `${copy.en.autoLog} · SG=${sg}` });
    }
  }, [active, addLog, c.autoLog, sg, state]);

  useEffect(() => {
    if (!active || state !== 'READY') return undefined;
    const timer = window.setInterval(() => setElapsed((current) => current + 1), 1000);
    return () => window.clearInterval(timer);
  }, [active, state]);

  const advance = () => {
    const nextState = getNextRacState(state);
    setState(nextState);
    addLog({ zh: `${state} → ${nextState}`, en: `${state} → ${nextState}` });
    notify(nextState);
    if (nextState === 'READY') {
      setDemand(45);
      setCapacity(72);
      setElapsed(0);
      overloadArmed.current = true;
      addLog({ zh: c.readyLog, en: copy.en.readyLog });
    }
  };

  return (
    <section id="rac-panel" className="panel" aria-labelledby="rac-title" tabIndex={-1}>
      <ModuleIntro
        eyebrow={c.eyebrow}
        title={<span id="rac-title">{c.title}</span>}
        description={c.description}
        badge={c.badge}
      />

      <div className="grid grid-three rac-grid">
        <section className="subpanel sg-panel">
          <h3>{c.capacityFormula}</h3>
          <output className={`sg-value${sg < 0 ? ' is-negative' : ''}`} aria-live="polite">
            {sg}
          </output>
          <div className="sg-track" aria-hidden="true">
            <span
              className={sg < 0 ? 'is-negative' : ''}
              style={{ width: `${Math.max(0, Math.min(100, 50 + sg))}%` }}
            />
          </div>
          <p className="field-hint">{sg < 0 ? c.overload : c.safe}</p>
        </section>

        <section className="subpanel">
          <RangeControl
            id="rac-demand"
            label={c.demand}
            value={demand}
            min={10}
            max={100}
            onChange={setDemand}
          />
          <RangeControl
            id="rac-capacity"
            label={c.capacity}
            value={capacity}
            min={10}
            max={100}
            onChange={setCapacity}
          />
        </section>

        <section className="subpanel state-panel">
          <h3>{c.stateMachine}</h3>
          <ol className="state-sequence">
            {RAC_STATES.map((item) => (
              <li key={item} className={state === item ? 'is-active' : ''} aria-current={state === item ? 'step' : undefined}>
                {item}
              </li>
            ))}
          </ol>
          <p className="state-readout">
            <strong>{state}</strong> · {elapsed} {c.seconds}
          </p>
          <button type="button" className="button button-primary button-full" onClick={advance}>
            {c.advance}
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </section>
      </div>

      <div className="grid grid-three protocol-grid">
        <div className="protocol-card">
          <strong>{c.normalize}</strong>
          <p>{c.normalizeText}</p>
        </div>
        <div className="protocol-card">
          <strong>{c.return}</strong>
          <p>{c.returnText}</p>
        </div>
        <div className="protocol-card">
          <strong>{c.reset}</strong>
          <p>{c.resetText}</p>
        </div>
      </div>

      <section className="log-panel" aria-labelledby="rac-log-title">
        <h3 id="rac-log-title">{c.log}</h3>
        <div className="log-list" role="log" aria-live="polite" aria-relevant="additions">
          {logs.map((entry) => (
            <div className="log-entry" key={entry.id}>
              <time dateTime={entry.time.toISOString()}>
                {entry.time.toLocaleTimeString(pick(lang, 'zh-CN', 'en-US'), { hour12: false })}
              </time>
              <span>{pick(lang, entry.message.zh, entry.message.en)}</span>
            </div>
          ))}
        </div>
      </section>
    </section>
  );
}
