import { ArrowRight, Check, LoaderCircle, Sparkles } from 'lucide-react';
import { QuadraticPlot } from './QuadraticPlot.jsx';
import MathView from './MathView.jsx';

const titles = { equation: 'Equation solved', integrate: 'Integral evaluated', differentiate: 'Derivative found', simplify: 'Expression simplified' };

export function WorkedAnswer({ answer, problem, pending, onSolve, onExample }) {
  if (pending) return <div className="studio-result-empty" role="status"><LoaderCircle size={26} className="animate-spin" /><strong>{pending}…</strong></div>;
  if (!answer) return <div className="studio-result-empty">
    <span className="studio-result-symbol"><Sparkles size={26} /></span>
    <h3>{problem ? 'Work out this problem' : 'Ready for your math'}</h3>
    <p>{problem ? 'Open a worked solution for the current notebook problem.' : 'Write or type an expression to see the answer and the steps behind it.'}</p>
    <button type="button" className="studio-quiet" onClick={problem ? onSolve : onExample}>{problem ? 'Show solution' : 'Try a quadratic'}<ArrowRight size={14} /></button>
  </div>;

  return (
    <div className="studio-answer" aria-live="polite">
      <div className="studio-answer-hero">
        {problem && <MathView latex={problem.latex} className="studio-answer-question" />}
        <div><span><Check size={14} /></span>{titles[answer.topic]}</div>
        <MathView latex={answer.answer} className="studio-answer-math" />
      </div>
      {answer.plot && <QuadraticPlot key={answer.plot.coefficients.join(',')} plot={answer.plot} roots={answer.roots} />}
      <div className="studio-answer-steps">
        <h3>How it works</h3>
        <ol>
          {answer.steps.map((step, index) => <li key={index}>
            <div><MathView latex={step.latex} /><p>{step.explanation}</p></div>
          </li>)}
        </ol>
      </div>
    </div>
  );
}
