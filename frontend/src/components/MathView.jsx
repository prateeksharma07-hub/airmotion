import React, { useEffect, useRef } from 'react';
import katex from 'katex';

export default function MathView({ latex, className = '', displayMode = false }) {
  const containerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current) return;
    if (!latex) {
      containerRef.current.innerHTML = '';
      return;
    }

    try {
      katex.render(latex, containerRef.current, {
        displayMode,
        throwOnError: false,
        output: 'htmlAndMathml'
      });
    } catch {
      containerRef.current.innerText = latex;
    }
  }, [latex, displayMode]);

  return <span ref={containerRef} className={className} />;
}
