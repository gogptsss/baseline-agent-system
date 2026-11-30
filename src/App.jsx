import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BrainCircuit,
  CheckCircle2,
  FileText,
  Gauge,
  Layers3,
  Orbit,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import { CognitiveOS } from './components/CognitiveOS';
import { Governance } from './components/Governance';
import { Paper } from './components/Paper';
import { RacController } from './components/RacController';
import { SandboxAudit } from './components/SandboxAudit';
import { Topology } from './components/Topology';
import { ZScale } from './components/ZScale';
import { modules } from './content';
import { pick } from './lib/i18n';
import { releaseVersion, siteVersion } from './lib/version';

const iconMap = {
  file: FileText,
  orbit: Orbit,
  brain: BrainCircuit,
  gauge: Gauge,
  scale: Scale,
  layers: Layers3,
  sandbox: ShieldCheck,
};

const copy = {
  zh: {
    skip: '跳到主要内容',
    brand: 'BASELINE AGENT SYSTEM · 概念演示',
    titleLead: 'BASELINE AGENT SYSTEM',
    titleAccent: '基于基线的 Agent System',
    intro: '定锚，不靠运气。用稳定系统承载可逆、可调的工作流。',
    conceptDemo: 'Concept Demo / 概念演示',
    boundaryLead: '未经独立验证 · 未连接真实 Agent',
    boundaryText: '前六个模块输出为模拟或自评；沙箱审计台只展示用户导入的 CLI 记录，不执行动作，也不构成实证验证。',
    boundaryLink: '查看 README 边界说明',
    languageLabel: '界面语言',
    navLabel: '六个概念演示 + 沙箱审计',
    principlesLabel: '五项设计原则',
    videoLabel: '50s · 概念预告',
    videoCaption: '中文语音，画面内含中英双语字幕。',
    transcriptCn: '中文旁白',
    transcriptEn: '英文旁白',
    subtitles: '英文字幕',
    consistency: '一致性',
    reversibility: '可逆性',
    recursion: '递归',
    zeroReset: '归零',
    retunability: '可回可调',
    switchedZh: '已切换为中文。',
    switchedEn: 'Switched to English.',
    opened: '已打开',
    footerMotto: '先定锚，再升维。',
    footerBoundary: '前六个模块为浏览器模拟 · 审计台只读导入 · 未连接真实 Agent · 数据仅存于当前页面内存',
    version: '版本',
    site: '站点',
    closeNotice: '关闭提示',
  },
  en: {
    skip: 'Skip to main content',
    brand: 'BASELINE AGENT SYSTEM · CONCEPT DEMO',
    titleLead: 'BASELINE AGENT SYSTEM',
    titleAccent: 'Baseline-Anchored Agent System',
    intro: 'Anchor on system, not luck. Support reversible, adjustable workflows with a stable baseline.',
    conceptDemo: 'Concept Demo / 概念演示',
    boundaryLead: 'Not independently validated · Not connected to a live Agent',
    boundaryText: 'The first six modules produce simulations or self-assessments; the Sandbox Audit only displays user-imported CLI records, executes no actions, and is not empirical validation.',
    boundaryLink: 'Read the README evidence boundaries',
    languageLabel: 'Interface language',
    navLabel: 'Six concept demos + sandbox audit',
    principlesLabel: 'Five design principles',
    videoLabel: '50s · Concept trailer',
    videoCaption: 'Chinese audio with burned-in bilingual subtitles.',
    transcriptCn: 'Chinese narration',
    transcriptEn: 'English narration',
    subtitles: 'English subtitles',
    consistency: 'Consistency',
    reversibility: 'Reversibility',
    recursion: 'Recursion',
    zeroReset: 'Zero Reset',
    retunability: 'Retunability',
    switchedZh: '已切换为中文。',
    switchedEn: 'Switched to English.',
    opened: 'Opened',
    footerMotto: 'Anchor first, then lift.',
    footerBoundary: 'First six modules are browser simulations · audit view is read-only · no live Agent connection · data stays in current page memory',
    version: 'Version',
    site: 'Site',
    closeNotice: 'Dismiss notification',
  },
};

const principles = ['consistency', 'reversibility', 'recursion', 'zeroReset', 'retunability'];

function ModuleView({ id, lang, notify, active }) {
  const props = { lang, notify, active };
  switch (id) {
    case 'paper':
      return <Paper lang={lang} />;
    case 'topology':
      return <Topology {...props} />;
    case 'cognitive':
      return <CognitiveOS {...props} />;
    case 'rac':
      return <RacController {...props} />;
    case 'zscale':
      return <ZScale {...props} />;
    case 'governance':
      return <Governance {...props} />;
    case 'sandbox':
      return <SandboxAudit lang={lang} />;
    default:
      return null;
  }
}

export default function App() {
  const [lang, setLang] = useState('zh');
  const [activeModule, setActiveModule] = useState('paper');
  const [notice, setNotice] = useState(null);
  const c = copy[lang];

  const notify = useCallback((message) => {
    setNotice({ id: Date.now(), message });
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.title =
      lang === 'zh'
        ? 'BAS | Baseline Agent System | 概念演示'
        : 'BAS | Baseline Agent System | Concept Demo';
    const description = document.querySelector('meta[name="description"]');
    description?.setAttribute(
      'content',
      lang === 'zh'
        ? 'Baseline Agent System：六个概念演示与只读沙箱审计台，未经独立验证，未连接真实 Agent。'
        : 'Baseline Agent System: six concept demos and a read-only sandbox audit view, not independently validated and not connected to a live agent.',
    );
  }, [lang]);

  useEffect(() => {
    if (!notice) return undefined;
    const timeout = window.setTimeout(() => setNotice(null), 4500);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const activeLabel = useMemo(() => {
    const module = modules.find((item) => item.id === activeModule);
    return pick(lang, module.zh, module.en);
  }, [activeModule, lang]);

  const changeLanguage = (nextLang) => {
    setLang(nextLang);
    notify(nextLang === 'zh' ? copy.zh.switchedZh : copy.en.switchedEn);
  };

  const openModule = (id) => {
    setActiveModule(id);
    const module = modules.find((item) => item.id === id);
    notify(`${pick(lang, module.zh, module.en)} · ${c.opened}`);
  };

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        {c.skip}
      </a>

      <header className="site-header page-width">
        <div className="hero-heading">
          <div>
            <p className="eyebrow hero-eyebrow">{c.brand}</p>
            <h1>
              {c.titleLead}
              <span>{c.titleAccent}</span>
            </h1>
            <p className="hero-intro">{c.intro}</p>
          </div>

          <div className="language-switch" role="group" aria-label={c.languageLabel}>
            <button
              type="button"
              className="language-button"
              aria-pressed={lang === 'zh'}
              onClick={() => changeLanguage('zh')}
            >
              中文 CN
            </button>
            <button
              type="button"
              className="language-button"
              aria-pressed={lang === 'en'}
              onClick={() => changeLanguage('en')}
            >
              English EN
            </button>
          </div>
        </div>

        <div className="boundary-banner">
          <div className="boundary-title">
            <span className="concept-label">{c.conceptDemo}</span>
            <strong>{c.boundaryLead}</strong>
          </div>
          <p>{c.boundaryText}</p>
          <a
            className="text-link"
            href="./README.md#current-implementation-and-evidence-boundaries"
            target="_blank"
            rel="noreferrer"
          >
            {c.boundaryLink}
          </a>
        </div>

        <div className="hero-grid">
          <div className="hero-principles">
            <p className="section-kicker">RETUNABILITY = RETURNABILITY + TUNABILITY</p>
            <p className="hero-definition">
              {pick(
                lang,
                '可再调 = 可回返 + 可调参：回到基线，微调 1 点，再重新进入。',
                'Retunability = returnability + tunability: return to baseline, retune one point, and re-enter.',
              )}
            </p>
            <ul className="principle-list" aria-label={c.principlesLabel}>
              {principles.map((principle) => (
                <li key={principle}>
                  <span aria-hidden="true">◆</span> {c[principle]}
                </li>
              ))}
            </ul>
          </div>

          <figure className="trailer">
            <video
              controls
              playsInline
              preload="metadata"
              poster="./assets/social-preview.jpg"
              src="./assets/baseline_50s_trailer.mp4"
              aria-label={c.videoLabel}
            >
              {pick(lang, '您的浏览器不支持 HTML5 视频。', 'Your browser does not support HTML5 video.')}
            </video>
            <figcaption>
              <strong>{c.videoLabel}</strong>
              <span>{c.videoCaption}</span>
              <span className="transcript-links">
                <a href="./narration_CN.txt" target="_blank" rel="noreferrer">{c.transcriptCn}</a>
                <a href="./narration_EN.txt" target="_blank" rel="noreferrer">{c.transcriptEn}</a>
                <a href="./narration_EN.srt" target="_blank" rel="noreferrer">{c.subtitles}</a>
              </span>
            </figcaption>
          </figure>
        </div>
      </header>

      <nav className="module-nav" aria-label={c.navLabel}>
        <div className="page-width nav-scroll">
          {modules.map((module) => {
            const Icon = iconMap[module.icon];
            const selected = activeModule === module.id;
            return (
              <button
                key={module.id}
                type="button"
                className={`module-tab${selected ? ' is-active' : ''}`}
                aria-pressed={selected}
                aria-controls={`${module.id}-panel`}
                onClick={() => openModule(module.id)}
              >
                <Icon size={17} aria-hidden="true" />
                {pick(lang, module.zh, module.en)}
              </button>
            );
          })}
        </div>
      </nav>

      <main id="main-content" className="page-width main-content" tabIndex={-1}>
        {modules.map((module) => (
          <div key={module.id} hidden={activeModule !== module.id}>
            <ModuleView
              id={module.id}
              lang={lang}
              notify={notify}
              active={activeModule === module.id}
            />
          </div>
        ))}
      </main>

      <footer className="site-footer page-width">
        <p>BASELINE AGENT SYSTEM · {c.footerMotto}</p>
        <p>{c.footerBoundary}</p>
        <p className="version-line">
          {c.version} {releaseVersion} · {c.site} {siteVersion}
        </p>
      </footer>

      {notice ? (
        <div className="toast" role="status" aria-live="polite">
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>{notice.message}</span>
          <button type="button" aria-label={c.closeNotice} onClick={() => setNotice(null)}>
            ×
          </button>
        </div>
      ) : null}
      <span className="visually-hidden" aria-live="polite">
        {activeLabel}
      </span>
    </div>
  );
}
