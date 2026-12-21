'use client';

// The public home page: what Lux Life does, a live (anonymised, money-free) look inside the app, and a contact form.
// Motion: one orchestrated load (headline, cooler), then the hero is pinned and scrubbed by scroll (the door opens,
// the shelves fill, the three steps of a purchase take over the copy); further down, the host cards rise once, the
// live numbers count up once, and the dashboard preview tilts into place with the scroll. With reduced motion there's
// no pinning or movement and everything is shown as it ends up; on phones nothing is pinned.
/* eslint-disable @next/next/no-img-element -- the cooler photos and Haha's product pictures */
import Link from 'next/link';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { LandingData } from '@/lib/server/landing';
import { Mark } from '@/components/Mark';
import { Cooler, type CoolerItem, type CoolerSlot } from '@/components/vending/Cooler';
import { Bars, Thumb } from '@/components/vending/parts';
import { SafeImg } from '@/components/vending/SafeImg';
import { at, initials, int } from '@/components/vending/format';
import { ContactForm } from './ContactForm';

const SHELVES = 5;
const PER_SHELF = 4;

const icon = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

const BENEFITS = [
  {
    title: 'Free placement',
    text: 'We bring the cooler, set it up and get it running. It costs your building or business nothing.',
    icon: icon(<path d="M3 10.5 12 4l9 6.5M5 9v10h14V9M10 19v-5h4v5" />),
  },
  {
    title: 'Stocked and maintained',
    text: 'We restock it, clean it and look after it, so it is always full and working. Nothing for you to do.',
    icon: icon(<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z" />),
  },
  {
    title: 'A share of every sale',
    text: 'Your business earns a share of what the machine sells. A perk for your people that pays you back.',
    icon: icon(<path d="M4 17l5-5 4 4 7-7M15 9h5v5" />),
  },
  {
    title: 'Your own live dashboard',
    text: 'Sign in to see your machines live: what is selling, what is in stock, and when they were restocked.',
    icon: icon(<path d="M4 5h16v11H4zM8 20h8M12 16v4M8 12V9M12 12V8M16 12v-2" />),
  },
];

const STEPS = [
  { title: 'Swipe or tap', text: 'Pay with your card at the door. It opens.' },
  { title: 'Grab what you want', text: 'Snacks, drinks and more, any hour of the day.' },
  { title: 'Auto checkout', text: 'Close the door and walk away. Done in 60 seconds.' },
];

export function Landing({ data, signedIn, host }: { data: LandingData; signedIn: boolean; host: string }) {
  const root = useRef<HTMLDivElement>(null);
  const { stats, company, preview } = data;

  // The hero's shelves: real product photos, best sellers first, spread over five shelves.
  const pics = data.products.length ? data.products : [];
  const shelves = Array.from({ length: SHELVES }, (_, s) => Array.from({ length: PER_SHELF }, (_, i) => (pics.length ? pics[(s * PER_SHELF + i) % pics.length]! : null)));

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    gsap.registerPlugin(ScrollTrigger);
    const q = gsap.utils.selector(el);
    const nav = ScrollTrigger.create({ start: 40, end: 'max', toggleClass: { targets: q('.lp-nav'), className: 'is-solid' } });

    const mm = gsap.matchMedia(el);
    mm.add({ reduce: '(prefers-reduced-motion: reduce)', desktop: '(min-width: 960px)' }, (ctx) => {
      const { reduce, desktop } = ctx.conditions as { reduce: boolean; desktop: boolean };
      if (reduce) {
        el.classList.add('lp--ready', 'lp--still');
        return () => el.classList.remove('lp--still');
      }
      el.classList.toggle('lp--pinned', desktop);

      // 1. The load: headline lines rise, then the rest, while the cooler comes forward.
      const intro = gsap.timeline({ defaults: { ease: 'power3.out' } });
      intro
        .from(q('.lp-line > span'), { yPercent: 110, duration: 1.05, stagger: 0.09 })
        .from(q('.lp-hero__copy .lp-intro'), { y: 22, autoAlpha: 0, duration: 0.8, stagger: 0.08 }, 0.35)
        .from(q('.lp-cooler'), { y: 70, autoAlpha: 0, rotateY: -14, duration: 1.3 }, 0.1)
        .from(q('.lp-orb'), { scale: 0.5, autoAlpha: 0, duration: 1.8, stagger: 0.15, ease: 'power2.out' }, 0);
      el.classList.add('lp--ready');

      // 2. The hero, scrubbed: door opens, shelves fill, the steps take over.
      const door = q('.lp-cooler .vm-door');
      const items = q('.lp-cooler .vm-item');
      if (desktop) {
        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: { trigger: q('.lp-hero')[0], start: 'top top', end: '+=230%', pin: true, scrub: 0.7, anticipatePin: 1 },
        });
        tl.to(door, { rotateY: 108, duration: 1, ease: 'power2.inOut' })
          .to(q('.lp-cooler .vm-glass'), { backgroundColor: 'rgba(40,48,58,.5)', duration: 0.6 }, 0)
          .from(items, { scale: 0.3, y: 26, autoAlpha: 0, duration: 0.45, ease: 'back.out(1.8)', stagger: { each: 0.025, from: 'random' } }, 0.35)
          .to(q('.lp-spot'), { scale: 1.25, opacity: 0.95, duration: 1 }, 0)
          // The copy leaves before the steps arrive, so the two never sit on top of each other.
          .to(q('.lp-hero__copy'), { y: -90, autoAlpha: 0, duration: 0.4, ease: 'power1.in' }, 1)
          .fromTo(q('.lp-how'), { autoAlpha: 0, y: 60 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: 'power1.out' }, 1.4);
        q('.lp-how .lp-step').forEach((step, i) => {
          tl.fromTo(step, { autoAlpha: 0.18, x: 28 }, { autoAlpha: 1, x: 0, duration: 0.45 }, 1.6 + i * 0.5);
          tl.to(q(`.lp-how__bar i`)[0] ?? [], { scaleY: (i + 1) / STEPS.length, duration: 0.45 }, 1.6 + i * 0.5);
        });
        tl.to({}, { duration: 0.4 });
        // "How it works" links jump to the part of the pinned hero where the steps are showing.
        const st = tl.scrollTrigger!;
        const toSteps = (e: Event) => {
          e.preventDefault();
          window.scrollTo({ top: st.start + (st.end - st.start) * 0.94, behavior: 'smooth' });
        };
        const links = q('a[href="#how"]');
        links.forEach((a) => a.addEventListener('click', toSteps));
        ctx.add(() => () => links.forEach((a) => a.removeEventListener('click', toSteps)));
      } else {
        gsap
          .timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: q('.lp-cooler')[0], start: 'top 75%', end: 'bottom 45%', scrub: 0.6 } })
          .to(door, { rotateY: 108, duration: 1, ease: 'power2.inOut' })
          .from(items, { scale: 0.3, autoAlpha: 0, duration: 0.5, ease: 'back.out(1.8)', stagger: { each: 0.02, from: 'random' } }, 0.4);
        q('.lp-how .lp-step').forEach((step) => {
          gsap.from(step, { x: 30, autoAlpha: 0, duration: 0.7, ease: 'power3.out', scrollTrigger: { trigger: step, start: 'top 88%', once: true } });
        });
      }
      // Glows drift a little slower than the page.
      gsap.to(q('.lp-orb--a'), { yPercent: 35, ease: 'none', scrollTrigger: { trigger: q('.lp-hero')[0], start: 'top top', end: 'bottom top', scrub: true } });
      gsap.to(q('.lp-orb--b'), { yPercent: -25, ease: 'none', scrollTrigger: { trigger: q('.lp-hero')[0], start: 'top top', end: 'bottom top', scrub: true } });

      // 3. Host cards rise once, in turn.
      gsap.from(q('.lp-card'), { y: 60, autoAlpha: 0, duration: 0.9, ease: 'power3.out', stagger: 0.12, scrollTrigger: { trigger: q('.lp-cards')[0], start: 'top 82%', once: true } });

      // 4. Live numbers count up once.
      q('[data-count]').forEach((n) => {
        const to = Number(n.getAttribute('data-count')) || 0;
        const o = { v: 0 };
        n.textContent = '0';
        gsap.to(o, {
          v: to,
          duration: 1.6,
          ease: 'power2.out',
          scrollTrigger: { trigger: n, start: 'top 90%', once: true },
          onUpdate: () => {
            n.textContent = Math.round(o.v).toLocaleString('en-US');
          },
        });
      });

      // 5. The dashboard preview tilts up into place with the scroll.
      gsap.fromTo(
        q('.lp-browser'),
        { rotateX: 24, scale: 0.86, y: 80 },
        { rotateX: 0, scale: 1, y: 0, ease: 'none', scrollTrigger: { trigger: q('.lp-live')[0], start: 'top 90%', end: 'top 10%', scrub: 0.6 } },
      );
      return () => el.classList.remove('lp--pinned');
    });

    return () => {
      nav.kill();
      mm.revert();
    };
  }, []);

  return (
    <div className="lp" ref={root}>
      <a className="lp-skip" href="#main">
        Skip to content
      </a>
      <header className="lp-nav">
        <div className="lp-nav__inner">
          <a href="#top" className="lp-brand" aria-label={`${company} Vending, back to top`}>
            <Mark size={32} />
            <span>
              {company} <em>Vending</em>
            </span>
          </a>
          <nav className="lp-links" aria-label="Sections">
            <a href="#how">How it works</a>
            <a href="#hosts">For hosts</a>
            <a href="#live">Live</a>
            <a href="#contact">Contact</a>
          </nav>
          <div className="lp-nav__cta">
            <Link href={signedIn ? '/dashboard' : '/login'} className="lp-btn lp-btn--glass">
              {signedIn ? 'Dashboard' : 'Sign in'}
            </Link>
            <a href="#contact" className="lp-btn lp-btn--primary lp-hide-sm">
              Get a machine
            </a>
          </div>
        </div>
      </header>

      <main id="main">
        <section className="lp-hero" id="top" aria-labelledby="lp-title">
          <div className="lp-hero__bg" aria-hidden="true">
            <span className="lp-orb lp-orb--a" />
            <span className="lp-orb lp-orb--b" />
            <span className="lp-orb lp-orb--c" />
            <span className="lp-dots" />
          </div>
          <div className="lp-hero__inner">
            <div className="lp-hero__left">
              <div className="lp-hero__copy">
                <p className="lp-pill lp-intro">
                  <span className="lp-live-dot" aria-hidden="true" /> {stats.online} of {stats.machines} machines online right now
                </p>
                <h1 id="lp-title" className="lp-h1">
                  <span className="lp-line">
                    <span>Your building&apos;s</span>
                  </span>{' '}
                  <span className="lp-line">
                    <span>mini market,</span>
                  </span>{' '}
                  <span className="lp-line lp-line--accent">
                    <span>open 24/7.</span>
                  </span>
                </h1>
                <p className="lp-lede lp-intro">
                  {company} places smart vending coolers in buildings and businesses, free. We keep them stocked and running, and you share in what they sell.
                </p>
                <div className="lp-ctas lp-intro">
                  <a className="lp-btn lp-btn--primary lp-btn--lg" href="#contact">
                    Get a free machine
                  </a>
                  <a className="lp-btn lp-btn--glass lp-btn--lg" href="#live">
                    See it live
                  </a>
                </div>
              </div>

              <div className="lp-how" id="how">
                <p className="lp-label lp-label--dark">How it works</p>
                <div className="lp-how__list">
                  <span className="lp-how__bar" aria-hidden="true">
                    <i />
                  </span>
                  <ol>
                    {STEPS.map((s, i) => (
                      <li key={s.title} className="lp-step">
                        <span className="lp-step__n" aria-hidden="true">
                          {i + 1}
                        </span>
                        <span>
                          <b>{s.title}</b>
                          <span>{s.text}</span>
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </div>

            <div className="lp-hero__stage">
              <span className="lp-spot" aria-hidden="true" />
              <div className="lp-cooler" role="img" aria-label={`A ${company} smart cooler, stocked with snacks and drinks`}>
                <div className="vm-stage">
                  <img className="vm-body" src="/images/vending/lux-life-cooler.webp" alt="" width={567} height={1216} fetchPriority="high" />
                  <div className="vm-inside" aria-hidden="true">
                    {shelves.map((row, s) => (
                      <div className="vm-shelf" key={s}>
                        {row.map((p, i) => (
                          <div className="vm-item" key={i}>
                            <span className="vm-pack">
                              {p ? (
                                <SafeImg src={p.image} fallback={<span className="vm-pack__initials">{initials(p.name)}</span>} />
                              ) : (
                                <span className="vm-pack__initials">{initials(company)}</span>
                              )}
                            </span>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                  <div className="vm-door" aria-hidden="true">
                    <span className="vm-glass" />
                    <img src="/images/vending/lux-life-cooler-door.webp" alt="" width={440} height={815} />
                  </div>
                </div>
                <span className="lp-floor" aria-hidden="true" />
              </div>
            </div>
          </div>
          <p className="lp-cue" aria-hidden="true">
            <span /> Scroll
          </p>
        </section>

        <section className="lp-section lp-hosts" id="hosts" aria-labelledby="lp-hosts-title">
          <div className="lp-wrap">
            <p className="lp-label">For buildings and businesses</p>
            <h2 id="lp-hosts-title" className="lp-h2">
              A perk for your people. <span>No work for you.</span>
            </h2>
            <div className="lp-cards">
              {BENEFITS.map((b) => (
                <article className="lp-card" key={b.title}>
                  <span className="lp-card__icon">{b.icon}</span>
                  <h3>{b.title}</h3>
                  <p>{b.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-band" aria-labelledby="lp-band-title">
          <div className="lp-wrap">
            <p id="lp-band-title" className="lp-label lp-label--dark">
              <span className="lp-live-dot" aria-hidden="true" /> Live from our machines
            </p>
            <div className="lp-stats">
              <div className="lp-stat">
                <b data-count={stats.ordersMonth}>{int(stats.ordersMonth)}</b>
                <span>orders this month</span>
              </div>
              <div className="lp-stat">
                <b data-count={stats.unitsMonth}>{int(stats.unitsMonth)}</b>
                <span>items sold this month</span>
              </div>
              <div className="lp-stat">
                <b>
                  <span data-count={stats.online}>{stats.online}</span>/{stats.machines}
                </b>
                <span>machines online now</span>
              </div>
              <div className="lp-stat">
                <b>24/7</b>
                <span>open, every day of the year</span>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-section lp-live" id="live" aria-labelledby="lp-live-title">
          <div className="lp-wrap">
            <p className="lp-label">The app, live</p>
            <h2 id="lp-live-title" className="lp-h2">
              See inside every machine, <span>from anywhere.</span>
            </h2>
            <p className="lp-sub">This is the real dashboard, running on our machines right now, with names hidden. Open the door to see the shelves. Hosts sign in to see their own machines.</p>
            <div className="lp-browser-wrap">
              <div className="lp-browser">
                <div className="lp-browser__bar" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <span>{host}/dashboard</span>
                </div>
                <div className="lp-browser__body hb-page">
                  <div className="lp-mini-tiles">
                    <div>
                      <span>Orders, last 7 days</span>
                      <b>{int(stats.ordersWeek)}</b>
                    </div>
                    <div>
                      <span>Orders this month</span>
                      <b>{int(stats.ordersMonth)}</b>
                    </div>
                    <div>
                      <span>Items sold this month</span>
                      <b>{int(stats.unitsMonth)}</b>
                    </div>
                    <div>
                      <span>Machines online</span>
                      <b>
                        {stats.online} of {stats.machines}
                      </b>
                    </div>
                  </div>
                  {preview ? (
                    <div className="lp-preview">
                      <div className="hb-card vd-section lp-preview__cooler">
                        <div className="vd-head">
                          <strong>{preview.machine.name}, in the machine now</strong>
                        </div>
                        <Cooler machine={preview.machine} items={preview.items as unknown as CoolerItem[]} slots={preview.slots as CoolerSlot[]} tz={data.timeZone} />
                      </div>
                      <div className="lp-preview__side">
                        <div className="hb-card vd-section">
                          <div className="vd-head">
                            <strong>Orders, last 14 days</strong>
                          </div>
                          <Bars id="lp-trend" title="Orders per day, last 14 days, all machines" points={preview.trend.map((p) => ({ label: at(`${p.day}T12:00:00Z`, 'UTC', 'day'), value: p.orders }))} format={(v) => `${int(v)} orders`} />
                        </div>
                        {data.top.length > 0 && (
                          <div className="hb-card vd-section">
                            <div className="vd-head">
                              <strong>Best sellers, last 7 days</strong>
                            </div>
                            <table className="hb-table pb-table lp-top">
                              <caption className="pb-caption">Best sellers, last 7 days</caption>
                              <tbody>
                                {data.top.map((p) => (
                                  <tr key={p.name}>
                                    <th scope="row">
                                      <Thumb image={p.image} />
                                      {p.name}
                                    </th>
                                    <td className="hb-num">{int(p.units)} sold</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="hb-empty">The live view appears once the machines have synced.</p>
                  )}
                </div>
              </div>
            </div>
            <div className="lp-ctas lp-ctas--center">
              <Link className="lp-btn lp-btn--primary lp-btn--lg" href="/dashboard">
                Open the live dashboard
              </Link>
              <Link className="lp-btn lp-btn--outline lp-btn--lg" href={signedIn ? '/dashboard' : '/login'}>
                {signedIn ? 'Your dashboard' : 'Host sign in'}
              </Link>
            </div>
          </div>
        </section>

        <section className="lp-section lp-contact" id="contact" aria-labelledby="lp-contact-title">
          <div className="lp-wrap lp-contact__grid">
            <div className="lp-contact__pitch">
              <p className="lp-label lp-label--dark">Get a machine</p>
              <h2 id="lp-contact-title" className="lp-h2 lp-h2--light">
                Bring a {company} market <span>to your building.</span>
              </h2>
              <p className="lp-sub lp-sub--light">Tell us a little about your place and we will get in touch about placing a machine there, free.</p>
              <ul className="lp-checks">
                {['Free placement', 'Stocked and maintained by us', 'A share of every sale', 'Your own live dashboard'].map((t) => (
                  <li key={t}>
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
            <ContactForm company={company} />
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-wrap lp-footer__inner">
          <span className="lp-brand">
            <Mark size={26} />
            <span>
              {company} <em>Vending</em>
            </span>
          </span>
          <nav aria-label="Footer">
            <a href="#how">How it works</a>
            <a href="#hosts">For hosts</a>
            <Link href="/dashboard">Live dashboard</Link>
            <Link href={signedIn ? '/dashboard' : '/login'}>{signedIn ? 'Your dashboard' : 'Host sign in'}</Link>
            <a href="#contact">Contact</a>
          </nav>
          <span className="lp-footer__fine">© {new Date().getFullYear()} {company}</span>
        </div>
      </footer>
    </div>
  );
}
