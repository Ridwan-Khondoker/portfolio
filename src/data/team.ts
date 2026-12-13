// The teams behind the work: one entry per country, with its cities for the globe.
// Every count of countries or cities on the site is read from here, so adding a team is one edit.
export type City = { name: string; lat: number; lon: number; hub?: boolean };
export type Office = { country: string; hq?: boolean; desc: string; cities: City[] };

export const offices: Office[] = [
  {
    country: 'United States', hq: true,
    desc: 'Headquarters: client operations, field teams and day-to-day platform users.',
    cities: [
      { name: 'Newark, NJ', lat: 40.74, lon: -74.17, hub: true },
      { name: 'Chicago, IL', lat: 41.88, lon: -87.63 },
      { name: 'Austin, TX', lat: 30.27, lon: -97.74 },
    ],
  },
  {
    country: 'Bangladesh',
    desc: 'Project management, design and front-end.',
    cities: [{ name: 'Dhaka', lat: 23.81, lon: 90.41, hub: true }],
  },
  {
    country: 'India',
    desc: 'Engineering: platform development and backend delivery.',
    cities: [
      { name: 'Bengaluru', lat: 12.97, lon: 77.59, hub: true },
      { name: 'Hyderabad', lat: 17.39, lon: 78.49 },
      { name: 'Noida', lat: 28.54, lon: 77.39 },
    ],
  },
  {
    country: 'Philippines',
    desc: 'Operations and support: round-the-clock coverage.',
    cities: [
      { name: 'Manila', lat: 14.6, lon: 120.98, hub: true },
      { name: 'Cebu', lat: 10.32, lon: 123.89 },
      { name: 'Davao', lat: 7.07, lon: 125.61 },
    ],
  },
  {
    country: 'Slovakia',
    desc: 'Embedded systems: the firmware that connects our hardware to the software, plus QA and front-end support.',
    cities: [
      { name: 'Bratislava', lat: 48.15, lon: 17.11, hub: true },
      { name: 'Košice', lat: 48.72, lon: 21.26 },
    ],
  },
  {
    country: 'China',
    desc: 'Hardware manufacturing: where our hardware is built.',
    cities: [{ name: 'Shenzhen', lat: 22.54, lon: 114.06, hub: true }],
  },
];

export const countryCount = offices.length;
export const cityCount = offices.reduce((n, o) => n + o.cities.length, 0);

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
/** A count spelled out for running text ("six countries"). */
export const inWords = (n: number) => WORDS[n] ?? String(n);
