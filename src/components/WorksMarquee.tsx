import React from 'react';
import { WORKS } from '../data/mockData';
import { LogoMark } from './Brand';

/**
 * Cinta con las obras que Martín autorizó nombrar (WORKS). Es solo CSS: el HTML pre-renderizado ya
 * la muestra y no necesita JavaScript. La lista se lee una vez; la copia que permite el loop es aria-hidden.
 * Con "reducir movimiento" queda quieta y se puede deslizar a mano.
 */
export const WorksMarquee: React.FC = () => {
  const names = WORKS.map((w) => w.place);
  const row = (hidden: boolean) => (
    <ul className="marquee-row" aria-hidden={hidden || undefined}>
      {names.map((name) => (
        <li key={name} className="flex items-center gap-10 pr-10 shrink-0">
          <span className="font-headline text-xl sm:text-2xl font-bold tracking-[0.02em] text-white/85 whitespace-nowrap">{name}</span>
          <LogoMark size={14} className="text-white/30" />
        </li>
      ))}
    </ul>
  );

  return (
    <section className="bg-ink border-t border-white/10 py-7 sm:py-8" aria-label="Obras que nos eligieron">
      <p className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 mb-4 text-[11px] font-semibold uppercase tracking-[0.24em] text-white/60">
        Obras que nos eligieron
      </p>
      <div className="marquee">
        <div className="marquee-track">
          {row(false)}
          {row(true)}
        </div>
      </div>
    </section>
  );
};
