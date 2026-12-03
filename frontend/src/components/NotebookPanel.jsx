import { useState } from 'react';
import { BarChart3, BookOpen, Check, CircleHelp, Pencil, RotateCcw, Sparkles, X } from 'lucide-react';
import MathView from './MathView.jsx';

const topics = [
  ['simplify', 'Simplify'], ['equation', 'Equation'], ['differentiate', 'Derivative'], ['integrate', 'Integral']
];
const verdicts = {
  correct: { label: 'Sahi', Icon: Check },
  incorrect: { label: 'Galat', Icon: X },
  unverified: { label: 'Unverified', Icon: CircleHelp }
};

export default function NotebookPanel({
  topic, onSelectTopic, lines, onUpdateLine, onRetryLine, onResetNotebook,
  onOpenPracticeModal, onOpenStatsModal, isAnalyzing
}) {
  const [edit, setEdit] = useState(null);
  const firstError = lines.findIndex(line => line.verdict === 'incorrect');
  const count = verdict => lines.filter(line => line.verdict === verdict).length;

  function save(event) {
    event.preventDefault();
    if (!edit?.value.trim()) return;
    onUpdateLine(edit.id, edit.value.trim());
    setEdit(null);
  }

  return (
    <div className="studio-teacher">
      <div className="studio-topics" role="group" aria-label="Topic">
        {topics.map(([id, label]) => <button type="button" key={id} aria-pressed={topic === id} disabled={isAnalyzing}
          onClick={() => onSelectTopic(id)}>{label}</button>)}
      </div>
      {lines.length === 0 ? <div className="studio-result-empty">
        <span className="studio-result-symbol"><BookOpen size={26} /></span>
        <h3>Start with the original problem</h3>
        <p>Enter the problem, then submit one step at a time.</p>
        <button type="button" className="studio-quiet" onClick={onOpenPracticeModal}><Sparkles size={14} /> Load a practice set</button>
      </div> : <div className="studio-notes" aria-live="polite">
        {lines.map((line, index) => {
          const badge = verdicts[line.verdict];
          const editing = edit?.id === line.id;
          return <article className={'studio-note ' + (line.verdict || '')} key={line.id}>
            {index === firstError && <svg viewBox="0 0 350 100" preserveAspectRatio="none" className="studio-red-mark" aria-hidden="true">
              <path className="red-pen-circle" pathLength="1000" d="M 328 13 C 271 -1, 32 5, 14 25 C -7 48, 7 85, 64 93 C 119 102, 307 100, 334 74 C 352 59, 347 31, 327 17 C 305 4, 269 3, 244 3" fill="none" stroke="#c04637" strokeWidth="2.2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>}
            <div className="studio-note-heading">
              <strong>{line.isProblem ? 'Original problem' : 'Step ' + index}</strong>
              {badge && <span className={'studio-note-verdict ' + line.verdict}><badge.Icon size={13} /> {badge.label}</span>}
              <button type="button" onClick={() => setEdit({ id: line.id, value: line.mathjs })} aria-label={'Edit ' + (line.isProblem ? 'original problem' : 'step ' + index)}
                title="Edit the expression" disabled={isAnalyzing}><Pencil size={15} /></button>
            </div>
            {editing ? <form onSubmit={save} className="studio-note-edit">
              <input aria-label="Edit expression" maxLength={500} value={edit.value} autoFocus onChange={event => setEdit({ ...edit, value: event.target.value })}
                onKeyDown={event => { if (event.key === 'Escape') setEdit(null); }} />
              <button className="studio-quiet" type="submit" disabled={isAnalyzing || !edit.value.trim()}>Save</button>
              <button type="button" onClick={() => setEdit(null)} aria-label="Cancel edit"><X size={15} /></button>
            </form> : <div className="studio-note-math"><MathView latex={line.latex} /></div>}
            {line.hint && <p className="studio-note-hint">{line.hint}</p>}
            {line.unverifiedReason && line.verdict === 'unverified' && <p className="studio-note-reason">{line.unverifiedReason}</p>}
            {index === firstError && <button type="button" className="studio-note-retry" onClick={() => onRetryLine(line.id)} disabled={isAnalyzing}><RotateCcw size={13} /> Retry step</button>}
          </article>;
        })}
      </div>}
      <div className="studio-teacher-footer">
        <span>{count('correct')} correct · {count('incorrect')} mistakes</span>
        <button type="button" className="studio-quiet" onClick={onOpenStatsModal}><BarChart3 size={14} /> Stats</button>
        {lines.length > 0 && <button type="button" className="studio-quiet" onClick={onResetNotebook} disabled={isAnalyzing}>Reset</button>}
      </div>
    </div>
  );
}
