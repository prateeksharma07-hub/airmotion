import { useEffect, useRef, useState } from 'react';

const displayNumber = n => Number(n.toPrecision(4)).toString();

export function QuadraticPlot({ plot, roots = [] }) {
  const canvas = useRef(null);
  const [constant, linear, quadratic] = plot.coefficients;
  const vertex = -linear / (2 * quadratic);
  const extent = Math.max(2, ...roots.map(root => Math.abs(root - vertex) * 1.65));
  const minimum = vertex - extent, maximum = vertex + extent;
  const [position, setPosition] = useState(0.5);
  const selected = minimum + position * (maximum - minimum);
  const calculate = value => (quadratic * value + linear) * value + constant;
  const value = calculate(selected);

  useEffect(() => {
    const frame = canvas.current;
    function draw() {
      const width = frame.clientWidth, height = frame.clientHeight;
      if (!width || !height) return;
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      frame.width = width * scale;
      frame.height = height * scale;
      const ctx = frame.getContext('2d');
      ctx.scale(scale, scale);
      const pad = 12;
      const samples = [0, calculate(minimum), calculate(maximum), calculate(vertex)];
      const range = (Math.max(...samples) - Math.min(...samples)) || 1;
      const low = Math.min(...samples) - range * .08, high = Math.max(...samples) + range * .08;
      const x = n => pad + (n - minimum) * (width - 2 * pad) / (maximum - minimum);
      const y = n => height - pad - (n - low) * (height - 2 * pad) / (high - low);
      const line = (x1, y1, x2, y2, color) => {
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
        ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.stroke();
      };
      for (let i = 1; i < 8; i++) line(i * width / 8, 0, i * width / 8, height, '#e4e8dc');
      for (let i = 1; i < 5; i++) line(0, i * height / 5, width, i * height / 5, '#e4e8dc');
      line(pad, y(0), width - pad, y(0), '#8b9e84');
      if (minimum <= 0 && maximum >= 0) line(x(0), pad, x(0), height - pad, '#8b9e84');
      ctx.beginPath();
      for (let i = 0; i <= 160; i++) {
        const check = minimum + i * (maximum - minimum) / 160;
        if (i === 0) ctx.moveTo(x(check), y(calculate(check)));
        else ctx.lineTo(x(check), y(calculate(check)));
      }
      ctx.strokeStyle = '#4e7637';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      for (const root of roots) {
        ctx.beginPath(); ctx.arc(x(root), y(0), 4, 0, Math.PI * 2);
        ctx.fillStyle = '#5d823e'; ctx.fill();
      }
      line(x(selected), 0, x(selected), height, '#a47d4f');
      ctx.beginPath(); ctx.arc(x(selected), y(value), 5, 0, Math.PI * 2);
      ctx.fillStyle = '#b88141'; ctx.fill();
    }
    const observer = new ResizeObserver(draw);
    observer.observe(frame);
    draw();
    return () => observer.disconnect();
  }, [constant, linear, quadratic, roots, selected]);

  return <div className="studio-plot">
    <div><strong>Quadratic graph</strong><span>{plot.variable} = {displayNumber(selected)} · f({plot.variable}) = {displayNumber(value)}</span></div>
    <canvas ref={canvas} role="img" aria-label={roots.length ? 'Parabola with real roots at ' + roots.map(displayNumber).join(' and ') : 'Parabola with no real roots'} />
    <input type="range" min="0" max="1" step=".005" value={position} onChange={event => setPosition(Number(event.target.value))}
      aria-label={'Inspect graph at ' + plot.variable} aria-valuetext={plot.variable + ' = ' + displayNumber(selected) + ', f = ' + displayNumber(value)} />
  </div>;
}
