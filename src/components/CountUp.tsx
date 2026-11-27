import React, { useEffect, useRef, useState } from 'react';

/**
 * Número que cuenta desde 0 cuando aparece en pantalla. El pre-render y la hidratación muestran el valor
 * final (sin JavaScript se lee bien y no hay diferencias al hidratar); recién al verse arranca la cuenta.
 * Con "reducir movimiento" queda fijo.
 */
export const CountUp: React.FC<{ to: number; prefix?: string; suffix?: string; duration?: number }> = ({
  to,
  prefix = '',
  suffix = '',
  duration = 1400,
}) => {
  const ref = useRef<HTMLSpanElement>(null);
  const [value, setValue] = useState(to);

  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        const start = performance.now();
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / duration);
          setValue(Math.round(to * (1 - Math.pow(1 - t, 3)))); // frena al final
          if (t < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      },
      { rootMargin: '0px 0px -60px 0px' },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [to, duration]);

  return (
    <span ref={ref} className="tabular-nums">
      <span className="sr-only">{prefix}{to.toLocaleString('es-AR')}{suffix}</span>
      <span aria-hidden="true">{prefix}{value.toLocaleString('es-AR')}{suffix}</span>
    </span>
  );
};
