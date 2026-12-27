// The teams behind the work: one entry per country, with its cities for the globe.
// Every count of countries on the site is read from here, so adding a team is one edit.
// `beside`: so close to headquarters that its marker would be hidden, so the globe sets it just to the
// east, where it can be seen.
export type City = { name: string; lat: number; lon: number; hub?: boolean; beside?: boolean };
export type Office = { country: string; hq?: boolean; desc: string; cities: City[] };

export const offices: Office[] = [
  {
    country: 'United States', hq: true,
    desc: 'Headquarters: client operations, field teams and day-to-day platform users.',
    cities: [
      { name: 'New Jersey', lat: 40.74, lon: -74.17, hub: true },
      { name: 'New York', lat: 40.71, lon: -74.01 },
      { name: 'New Rochelle', lat: 40.91, lon: -73.78, beside: true },
      // four stand-ins, shown at Ridwan's request until he sends the real locations: replace them all
      { name: 'Washington', lat: 47.4, lon: -120.7 },
      { name: 'California', lat: 37.4, lon: -121.6 },
      { name: 'Texas', lat: 30.6, lon: -97.9 },
      { name: 'Florida', lat: 27.9, lon: -81.6 },
    ],
  },
  {
    country: 'China',
    desc: 'Hardware manufacturing: where our hardware is built.',
    cities: [{ name: 'Shenzhen', lat: 22.54, lon: 114.06, hub: true }],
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
    country: 'India',
    desc: 'Engineering: platform development and backend delivery.',
    cities: [
      { name: 'Bengaluru', lat: 12.97, lon: 77.59, hub: true },
      { name: 'Hyderabad', lat: 17.39, lon: 78.49 },
      { name: 'Noida', lat: 28.54, lon: 77.39 },
    ],
  },
  {
    country: 'Bangladesh',
    desc: 'Project management, design and front-end.',
    cities: [{ name: 'Dhaka', lat: 23.81, lon: 90.41, hub: true }],
  },
];

export const countryCount = offices.length;

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
/** A count spelled out for running text ("five countries"). */
export const inWords = (n: number) => WORDS[n] ?? String(n);
