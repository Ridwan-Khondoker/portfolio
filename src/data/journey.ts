// The order the pages are meant to be read in: who I am, what I do, what with, how to reach me.
// Each page's footer names the next one ("Next stop"), and the last leads back to the first.
export interface Stop { href: string; title: string; note: string }

const stops: Stop[] = [
  { href: '/', title: 'Home', note: 'Back to the start' },
  { href: '/about', title: 'About me', note: 'Who I am and how I work' },
  { href: '/work', title: 'Project library', note: 'Every project, by type' },
  { href: '/technologies', title: 'Technologies', note: 'What I build with' },
  { href: '/contact', title: 'Contact', note: "Tell me what you're building" },
];

export function nextStop(pathname: string): Stop {
  const path = pathname.replace(/\/$/, '') || '/';
  // a case study leads back to the other projects
  if (path.startsWith('/work/')) return stops.find((s) => s.href === '/work')!;
  // pages outside the journey (404) aren't found (-1); like home, they lead on from the start
  const at = Math.max(0, stops.findIndex((s) => s.href === path));
  return stops[(at + 1) % stops.length];
}
