export function RangeControl({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  displayValue,
  onChange,
  hint,
}) {
  const display = displayValue ?? String(value);
  return (
    <div className="range-control">
      <div className="range-label-row">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id}>{display}</output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={display}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      {hint ? <p className="field-hint">{hint}</p> : null}
    </div>
  );
}
