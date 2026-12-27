// The world's land as dots, for the globe. Rows run from 82°N to 56°S, two degrees apart; each row's
// dots are spread evenly round the globe (fewer towards the poles), one bit per dot, set where there
// is land. Made from Natural Earth's 1:50m coastlines (public domain, via the world-atlas package).
const TOP = 82, BOTTOM = -56, STEP = 2;
const BITS = 'A+AAAP4AgAB/iAAAD5+AA4gATj4AQ8AAH/PwAX/uA9vcfAcH//5//////DCAAAP/////4IAAAAB//+xwg//////x//+MGAD//////we//jgAAe/////7AMP/w8AATv////8MAQH/8fAAEb/////gwAAH//fgAHP/////+CAAAH///gAFv//////4AAAAf///AAB///////+AAAAD///sAAH///////4AAAAB///4AAA///f////AAAAAB///oAAAffHv////zAAAAAH//+AAADxvTn////xAAAAAB///gAAAeJ3/f////BAAAAAA///gAAAHgl/7////MIAAAAAA///AAAADfAP/////zMAAAAAAH//wAAAAf4Af/////DgAAAAAAD//gAAAAf/MP/////4QAAAAAAAP/+AAAAA/////////4AAAAAAAAH+BAAAAA////7////+AAAAAAAAAXwEAAAAH////5////8AAAAAAAAAL4AAAAAD///7/g///+gAAAAAAAAAeAYAAAAf/////B///gAAAAAAAAAAeMIAAAAf///3/A/j+gAAAAAAAAAAD+AwAAAH///+/gHwfgIAAAAAAAAAAH8AAAAA////98APA/ggAAAAAAAAAAA8AAAAA/////wAHAPwQAAAAAAAAAAAGAAAAAP////wABgC4AAAAAAAAAAAAAx/AAAB/////wAMASAQAAAAAAAAAAABf+AAAH////+AAQBABgAAAAAAAAAAAA//AAAH////4AAgDAgAAAAAAAAAAAAB//AAAAA///wAAAPBgAAAAAAAAAAAAB//gAAAAf//gAAAHHgAAAAAAAAAAAAD//wAAAA///AAAADPgAAAAAAAAAAAAD//8AAAAf/+AAAADnYLAAAAAAAAAAAH///gAAAf/8AAAABhIH4AAAAAAAAAAH///wAAAf/4AAAAAgAD6AAAAAAAAAAH///gAAA//wAAAABwAHgAAAAAAAAAAf//8AAAD/+AAAAAAAACAAAAAAAAAAD///AAAA//wAAAAAADkAAAAAAAAAAA///gAAAf/4QAAAAAHzAAAAAAAAAAAP//gAAAf/5wAAAAAf3AAAAAAAAAAAP/+AAAB/+OAAAAAH/4AAAAAAAAAAD//gAAAf/DgAAAAH/+AAAAAAAAAAB//AAAAP/HAAAAA//+AAAAAAAAAAH/wAAAB/4YAAAAH//wAAAAAAAAAD/wAAAAf4AAAAAH//4AAAAAAAAAH/gAAAB/gAAAAAf//AAAAAAAAAB/4AAAAfwAAAAAP//gAAAAAAAAD/gAAAA+AAAAAB//8AAAAAAAAA/wAAAAeAAAAABwfwAAAAAAAAH8AAAAAAAAAAAAB8AAAAAAAAD8AAAAAAAAAAAADwAgAAAAAAeAAAAAAAAAAAAAAAgAAAAAB4AAAAAAAAAAAAEAQAAAAAA4AAAAAAAAAAAAAEAAAAAAcAAAAAAAAAAAAAYAAAAABwAAAAAAAAAAAAAAAAAADAAAAAAAAAAAAAAAAAADAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';

/** Every land dot as [latitude, longitude]. */
export function landDots(): [number, number][] {
  const bytes = atob(BITS);
  const dots: [number, number][] = [];
  let bit = 0;
  for (let lat = TOP; lat >= BOTTOM; lat -= STEP) {
    const count = Math.round((360 / STEP) * Math.cos((lat * Math.PI) / 180));
    for (let i = 0; i < count; i++, bit++) {
      if (bytes.charCodeAt(bit >> 3) & (128 >> (bit & 7))) dots.push([lat, -180 + ((i + 0.5) * 360) / count]);
    }
  }
  return dots;
}
