'use client';

import { useEffect, useState } from 'react';

function partOfDay(h: number) {
  return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

/** "Good morning, Ridwan" in the viewer's own time zone (the server's guess is corrected after load). */
export function Greeting({
  firstName,
  serverHour,
  id,
  className = 'text-[24px] leading-tight font-semibold tracking-[-0.02em] text-ink',
}: {
  firstName: string | null;
  serverHour: number;
  id?: string;
  className?: string;
}) {
  const [hour, setHour] = useState(serverHour);
  useEffect(() => setHour(new Date().getHours()), []);
  return (
    <h1 id={id} className={className}>
      {partOfDay(hour)}
      {firstName ? `, ${firstName}` : ''}
    </h1>
  );
}
