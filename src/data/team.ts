// The teams behind the work: one entry per country, with its cities for the globe.
// Every count of countries on the site is read from here, so adding a team is one edit.
// `placeholder` marks a stand-in location: it gets its marker and its line on the globe, but its name
// is kept out of the page's text until Ridwan has given the real one.
export type City = { name: string; lat: number; lon: number; hub?: boolean; placeholder?: boolean };
export type Office = { country: string; hq?: boolean; desc: string; cities: City[] };

export const offices: Office[] = [
  {
    country: 'United States', hq: true,
    desc: 'Headquarters: client operations, field teams and day-to-day platform users.',
    cities: [
      { name: 'New Jersey', lat: 40.74, lon: -74.17, hub: true },
      { name: 'New York', lat: 40.71, lon: -74.01 },
      // stand-ins: swap in the five real locations and drop `placeholder`
      { name: 'Washington', lat: 47.4, lon: -120.7, placeholder: true },
      { name: 'California', lat: 37.4, lon: -121.6, placeholder: true },
      { name: 'Colorado', lat: 39.3, lon: -105.2, placeholder: true },
      { name: 'Texas', lat: 30.6, lon: -97.9, placeholder: true },
      { name: 'Florida', lat: 27.9, lon: -81.6, placeholder: true },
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
