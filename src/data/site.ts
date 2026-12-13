import { countryCount } from './team';

export const site = {
  name: 'Ridwan Khondoker',
  role: 'Software engineer & project manager',
  email: 'ridwan.tribemarketing@gmail.com',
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
    ['Companies', ['CTO, Happy To Deliver', 'Project manager, Tribe Marketing']],
    ['Based in', 'Dhaka, Bangladesh'],
    ['Team', `${countryCount} countries, on call 24/7`],
    ['Core stack', 'TypeScript · React · Next.js · Node.js · Python · Laravel'],
    ['AI & automation', 'AI agents · RAG · LLM APIs · MCP · Workflow automation'],
  ] as [string, string | string[]][],
};

export const stats = {
  pmYears: 7,
  devYears: 3,
  companies: 2,
};
