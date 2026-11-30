import { FlaskConical } from 'lucide-react';

export function ModuleIntro({ eyebrow, title, description, badge }) {
  return (
    <header className="module-intro">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
        {description ? <p className="module-description">{description}</p> : null}
      </div>
      <span className="demo-badge">
        <FlaskConical size={15} aria-hidden="true" />
        {badge}
      </span>
    </header>
  );
}
