'use client';

import { motion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';

let booted = false;

/**
 * Page-to-page change: the new page fades up 8px (250ms). The first page of a visit renders as is (the server's
 * markup shows at once and the dashboard runs its own load sequence); only later navigations animate.
 */
export function PageFade({ children }: { children: ReactNode }) {
  const [first] = useState(() => !booted);
  useEffect(() => {
    booted = true;
  }, []);
  return (
    <motion.div initial={first ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}>
      {children}
    </motion.div>
  );
}
