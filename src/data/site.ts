import { countryCount } from './team';

export const site = {
  name: 'Ridwan Khondoker',
  role: 'Software engineer & project manager',
  email: 'founder@ridwankhondoker.dev',
  base: 'Dhaka, Bangladesh',
  companies: ['Tribe Marketing', 'Happy To Deliver'],
  // Add links here and the footer/menu pick them up.
  socials: [] as { label: string; href: string }[],
  // A booking page (Google Calendar appointment schedule, Calendly...). When set, the contact
  // page and the closing call-to-action show a "Book a call" link.
  bookingUrl: '',
};

// Profile facts shown on the home page (About section) and the About page.
export const profile = {
  fullName: 'Khondoker Ridwan Mahin',
  facts: [
    ['Roles', 'Software engineer · Project manager'],
    // one line per company (a list renders stacked)
    ['Companies', ['CTO at Happy To Deliver', 'Project manager at Tribe Marketing']],
    ['Based in', 'Dhaka, Bangladesh'],
    ['Team', `${countryCount} countries, on call 24/7`],
    ['Core stack', 'TypeScript · React · Next.js · Node.js · Python · Laravel'],
    ['AI & automation', 'AI agents · RAG · LLM APIs · MCP · Workflow automation'],
  ] as [string, string | string[]][],
};

// The "In numbers" row on the home page.
export const stats = {
  pmYears: 7,
  devYears: 5,
  projects: '50+',
  // The headline figure, as it should read ('10K+', '250,000'), with a short label. It has to come
  // from Ridwan; while it is empty the row shows that the teams are on call 24/7.
  big: { value: '', label: '' },
};
