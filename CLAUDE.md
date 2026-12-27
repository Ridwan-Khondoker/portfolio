# Ridwan Khondoker — Portfolio

The personal site of Ridwan Khondoker, CTO of Happy To Deliver, and lead developer and project manager at Tribe Marketing. It is live at ridwankhondoker.dev. Goals, in order: show the work, wow with motion, bring in leads, tell the story.

## Stack
- Astro 5 (static output), TypeScript strict
- GSAP + ScrollTrigger for scroll-driven motion, Lenis for smooth scrolling (`src/scripts/motion/core.ts`)
- Spline `<spline-viewer>` (pinned 2.0.57) for the hero robot, which is the only 3D on the site. No Three.js.
- Fonts self-hosted via @fontsource: Chakra Petch (display), Inter (body), JetBrains Mono (HUD labels), Doto at weight 800 (`--font-name`: the name, RK Studio, the boot screen, the share card, tiles without a screenshot). Doto was the site's first lettering font; Ridwan tried a home-made dot font, solid Mona Sans and Geist Pixel in its place, found them too bold and went back to it: keep it
- Deploy: Railway (Railpack) from `main` using `railway.json` (`npm run build`, then `npm start` → `serve dist`)

Do not add another framework, CSS library or animation library without asking.

## Commands
```bash
npm run dev          # local dev server
npm run build        # production build into dist/
npm run check        # astro check (types) — must be clean
npm start            # serve dist/ (what Railway runs)
npm run capture      # screenshot client sites into src/assets/shots (needs their domains reachable)
npm run capture -- --long   # the long page captures the previews show the top of (clients that already have a shot, and every project in development); add a file name to capture just that one
npm run og           # re-render the link-preview card (public/og.jpg) after branding or bust photos change
```

## Where things live
- `src/pages/index.astro`: the home page is a journey in chapters (hello, who I am, what I do, how I work, proof, the team, numbers, contact). Its `chapters` list feeds `ChapterRail.astro`, the left-edge marker; add a chapter there when a section is added.
- The footer is only the RK mark, the links and the base line. Ridwan had two large closing lines taken out ("Always shipping." and a "Next stop" link to the following page): don't put a slogan or a big link back there. It sets no `data-section-theme`, so it keeps the colours of the section above it.
- The header floats over the page with a solid band behind it (`.header-back` in `Header.astro`), so nothing shows through between the logo and the buttons. A section that fills the screen edge to edge sets `data-bleed`, and the band clears while it does.
- `src/components/HowIWork.astro`: Design / Develop / Deliver steps. The copy is drawn from the About text and the BUILD / PROJECTS panels; add nothing Ridwan hasn't said.
- `src/content/dev/*.md`: development work. The flagship has no `parent`; sub-apps and integrations set `parent: <flagship id>` and render nested inside its case study. The flagship also sets `kinds`, so the library's filters find it. `draft: true` means Ridwan hasn't confirmed the write-up yet.
- The project library: `/work` (`src/pages/work/index.astro`) holds every project, and is built to stay easy to browse with hundreds. The flagship is pinned at the top as a link to its case study; below it `ProjectLibrary.astro` has search, type filters, a "Built with" filter, grid and list views, 24 cards at a time, and a side panel that opens a project. `src/scripts/library.ts` runs it, with the cards in the page as its data. What is chosen lives in the address: `/work?type=stores&tech=Next.js&q=…&view=list`, plus `#<project id>` for the open panel. `getLibrary()` in `src/lib/data.ts` puts the list together: best projects first, then those with a screenshot, each in its own `order`. It replaced the two coloured tabs (Software engineering / Project management) that /work had.
- The home page shows only the best projects: `ClientGrid.astro` ("Other clients & projects") has the entries with a `featured` rank as large cards (`SiteCard.astro` in the `SiteCards.astro` grid), then the way into the library: a button, the types with their counts, and a strip of thumbnails (`ProjectTile.astro`, the library's small card). Keep it to four, or six at most, so the page stays short; everything else is for the library.
- To add a project: one JSON file in `src/content/clients/` (or `src/content/building/`) with `name`, `url`, `scope` (two or three sentences), `kinds` (required: `websites`, `stores`, `apps`, `social`; the filters, defined in `src/data/kinds.ts`), `tags` (the short label), `stack` and `order`; add `featured: <rank>` only for the home page. Then `npm run capture -- --long <file name>` takes its screenshots. Without a screenshot it shows its name on a dotted tile.
- `src/content/clients/*.json`: project-management / marketing clients. `SiteFrame.astro` is the browser-window preview (the top of the page, with the phone view beside it) used on the home cards and in the side panel. It does not scroll through the page: a stitched capture breaks a site's pinned and scroll-driven animation, so Ridwan had the hover scroll removed. Bring it back only with something that shows the real animation. Sona Angels and Therapy Talk were built with Ridwan's brother (tanjilrahman.dev lists them as Tribe Studio projects); their entries describe the project in the live sites' own terms and say nothing about who did what.
- `src/content/building/*.json`: projects Ridwan is developing now. They are shown exactly like the clients. Nothing on the page says "In development": Ridwan tried a section of their own, a marked group among the clients and a group under the flagship, disliked the wording, and settled on one section whose title covers both clients and other projects. Don't bring the label or a separate section back. Their descriptions and tech lines come from each project's own README, page text and package list. Automated Finance and the Lux Life Vending dashboard are private tools: describe what they do and show only their public pages (the vending landing page; the finance sample at /demo, which runs on made-up numbers). Show or quote nothing from behind their sign-in, and don't name the companies whose books Automated Finance holds. The Back Room (the gambling project) is left out on purpose: Ridwan asked for it to be removed. A project whose page has scroll effects sets `stillCapture: true` (Automated Finance does): its long capture is then taken with reduced motion, since parallax would leave a seam where the stitched screens meet.
- `src/data/tech.ts`: the logos on the /technologies sphere (simple-icons; add or remove entries there).
- `src/data/site.ts`: name, email, socials, profile facts, stats. Add socials there and the menu and footer pick them up.
- `src/data/team.ts`: the teams by country, with their cities for the globe. The globe, its list and every country count in the copy read from it; add or change a team there only. Slovakia is left out until Ridwan confirms that team. New Jersey is the centre of command: the globe opens on it and every line starts there. New Rochelle is Ridwan's own; the four US states (Washington, California, Texas, Florida) are stand-ins he asked to show, names included, until he sends the real locations: replace them then. A place too close to New Jersey to be seen sets `beside: true`, and the globe draws it just to the east.
- `src/scripts/globe.ts` draws the globe (home and About): land dots from `src/data/land.ts` (Natural Earth coastlines), flight paths over the shortest route, passing behind the globe properly, and country names that fan out from each other so they never overlap; the US locations each take the first clear spot beside their marker. A new office or location needs no change here.
- `src/assets/shots/<slug>-{desktop,mobile}.webp`: written by `scripts/capture.mjs`. A card without a shot shows a styled placeholder. `<slug>-{desktop,mobile}-long.webp` are the long captures for the previews (several screens stitched; the capture stops above anything that failed to load). The previews build and show only the top of each. Stax Army has no shots on purpose: Ridwan asked for its screenshot to be removed.
- `src/assets/portrait/portrait.*` (About section) and `src/assets/portrait/face.*` (split BUILD/PROJECTS section): drop the photo in and it replaces the placeholder.
- `src/assets/portrait/face-build.*` and `face-projects.*`: transparent half-busts (robot left, Ridwan right) that meet at the BUILD/PROJECTS seam. When both exist they take over from `face.*`; they share one height, so keep the eye lines level in the source files.
- `src/assets/portrait/feature.*` (16:9, ~2560×1440) and optional `feature-mobile.*` (9:16): the full-screen photo band after BUILD/PROJECTS, which slides up over that section. The open menu uses the same photo as its dimmed backdrop unless `src/assets/portrait/menu.*` exists (Ridwan plans to supply one).
- The lettering under the hero robot (`src/scripts/lettering.ts`) loops: "Welcome to / RK Studio", "Hello, I'm / Ridwan Khondoker", then the monogram, all centred on the same point. The main words and the monogram move only as dots: one set of dots on a canvas holds still, winds up into a first swirl, spins as a violet three-armed galaxy (the second swirl) and settles as the next one. The violet block belongs to the small line on top and nowhere else in the hero (Ridwan asked for exactly this split). The dots are read off Doto's own grid (`CELL`, `CAPS`, `DOT`). The static text above it is what screen readers and reduced motion get. The line below it rolls quickly to its next word every two seconds or so (`offers` in `HeroRobot.astro`, `BEAT` in `lettering.ts`; Ridwan wanted it faster): keep it to what the library's types already say. The six buttons around the robot light up one after the other so people see they can be clicked.
- The robot dissolves into the page along one full-width soft edge (`.hello::before`) that is there from the first frame: nothing of it may show below that line, during the zoom included. The background dot grid runs evenly over that edge and behind the lettering: Ridwan found a cleared patch there out of place.
- `src/components/Logo.astro`: the RK monogram as an inline SVG (takes `currentColor`); its paths are in `src/data/logo.ts`. `public/favicon.svg` is the violet mark on a black tile; `favicon-32.png` and `apple-touch-icon.png` are rendered from it.
- `public/assets/nexbot.splinecode`: the robot scene. The preloader downloads it once and hands the viewer a blob URL.
- `src/assets/robot/poster.webp`: a still of the settled robot, captured from the live scene at a 1440×900 viewport (full stage height, sides cropped, transparent). It stands in when the 3D scene is off (reduced motion, data-saver, no WebGL), late or failing; `html[data-robot]` holds that state. Re-capture it if the scene changes.
- `public/serve.json`: caching rules for `serve`. Browsers check for a newer copy of every page before showing it, so an update reaches everyone at once; the files in `_astro/` have versioned names and are kept.
- `public/og.jpg`: the link-preview card, rendered by `scripts/og.mjs`. `Base.astro` adds the share tags; `src/pages/sitemap.xml.ts` and `public/robots.txt` cover search engines.
- Contact form (`src/pages/contact.astro`): sends through the FormSubmit relay to `site.email`. A new address must be activated once by submitting the live form and clicking FormSubmit's email. `site.bookingUrl` turns on the "Book a call" links.

## Design rules
- Palette: black / paper-white, neon purple (`--violet`) as the accent, gold only for highlights. **No CSS gradients.** Glows are blurred solid shapes; patterns are SVG tiles.
- The page flips between dark and light themes: every section declares `data-section-theme`, and `motion/theme.ts` sets `html[data-theme]`. Use the role tokens (`--bg`, `--fg`, `--muted`, `--line`, `--accent-text`, `--gold-text`), never raw colours that only work on one theme.
- Don't use tracked-out all-caps eyebrows. Labels use the `.label` HUD style (sentence case, monospace). Big uppercase is only for display headings.
- Don't use numbered markers unless the content really is a sequence.
- Motion: one orchestrated load (preloader → robot → UI reveal); everywhere else, scroll-scrubbed or interaction-triggered. Don't scatter fade-ins on every section.
- Every effect needs a `prefers-reduced-motion` path (no preloader, no pinning, content fully visible) and a touch path (no hover-only content).
- Keyboard: everything interactive is reachable and has a visible focus state.

## Content rules
- Always write the company name as "Happy To Deliver" (capital T in To).
- Only state facts Ridwan has given. Don't invent results, dates or client details. Unknown URLs show "Link coming soon".
- Stats (`stats` in `src/data/site.ts`): 7 years in project management & marketing, 5 years in development, 50+ projects (Ridwan's own figure; the library holds fewer). The fourth is a slot for one big number, `stats.big`, which must come from Ridwan; until then it shows 24/7. The digits roll like a counter each time the row comes into view (`Stats.astro`); the section clips its tall reels, or they lengthen the page below the footer. The About intro and About page give one figure instead, "7 years of experience across software and project management": Ridwan finds the split confusing there, so don't split it in running text.
- His studio is "RK Studio" (`site.studio`). His name is always "Ridwan Khondoker". Never put his legal name anywhere: not on the site, in image descriptions, in link previews or in this repo.
- Titles: CTO of Happy To Deliver; lead developer and project manager at Tribe Marketing. In the profile facts the two titles sit on separate lines, written with "at" ("CTO at Happy To Deliver"), never a comma. The Happy To Deliver case study's role is just "CTO". "Software engineer" and "project manager" stay as his own two roles (hero, link preview). Don't lead a heading with the CTO title: it reads as if he only works for Happy To Deliver.

## How to work
- Run `npm run check` and `npm run build`, and look at the pages in a browser (desktop and ~390px wide) before saying a change is done.
- Small, reviewable commits, one concern each.
- `main` is the live site. Work on a branch and push to `main` only when Ridwan approves.
