'use client';

import { Fragment, useEffect, useState } from 'react';

function partOfDay(h: number) {
  return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

/**
 * "Good morning, Ridwan" in the viewer's own time zone (the server's guess is corrected after load). `words` wraps
 * each word for the hero's word-by-word entrance (.hero-word in globals.css).
 */
export function Greeting({
  firstName,
  serverHour,
  id,
  words = false,
  className = 'text-[24px] leading-tight font-semibold tracking-[-0.02em] text-ink',
}: {
  firstName: string | null;
  serverHour: number;
  id?: string;
  words?: boolean;
  className?: string;
}) {
  const [hour, setHour] = useState(serverHour);
  useEffect(() => setHour(new Date().getHours()), []);
  const text = `${partOfDay(hour)}${firstName ? `, ${firstName}` : ''}`;
  return (
    <h1 id={id} className={className}>
      {words
        ? text.split(' ').map((w, i) => (
            <Fragment key={i}>
              {i > 0 && ' '}
              <span className="hero-word" style={{ ['--w' as string]: i }}>
                {w}
              </span>
            </Fragment>
          ))
        : text}
    </h1>
  );
}
