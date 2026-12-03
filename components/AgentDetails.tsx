import Link from 'next/link';
import AgentCrumb from '@/components/AgentCrumb';
import RequestAccessButton from '@/components/RequestAccessButton';

/**
 * Landing page shown before the builder. Same gate as Video Generator:
 * "Open agent" enters the project list; "Request access" asks Sim to add the email.
 */
export default function AgentDetails({ allowed }: { allowed: boolean }) {
  return (
    <div className="agent-details">
      <div className="agent-details-inner">
        <AgentCrumb />
        <p className="eyebrow" style={{ textAlign: 'center' }}>
          Ads agent
        </p>
        <h1>Ad Creative Generator</h1>

        <div className="agent-layout">
          <div className="agent-main">
            <section className="card">
              <h2>Agent details</h2>
              <p>
                Turn a short product brief into platform-ready ad creatives. You pick the channel,
                fill in brand and offer, generate copy and visuals, then refine layout, type, and
                color before you export. You sign in with your Arena email, and every project stays
                on your account.
              </p>
              <div className="agent-trio">
                <article>
                  <h3>Why you&apos;ll use it</h3>
                  <p>
                    One brief becomes on-brand ads for the formats you need, without waiting on a
                    design back-and-forth.
                  </p>
                </article>
                <article>
                  <h3>How it works</h3>
                  <p>
                    Choose the platform, enter the brief, generate, then edit headline, subline,
                    CTA, brand name, logo, and photo tools on the canvas.
                  </p>
                </article>
                <article>
                  <h3>What you get</h3>
                  <p>
                    Exportable creatives sized for the channel, with your copy, colors, and layout
                    locked in.
                  </p>
                </article>
              </div>
            </section>

            <section>
              <h2>Key capabilities</h2>
              <div className="agent-cap-grid">
                <article className="card agent-cap">
                  <span
                    className="agent-cap-icon"
                    style={{ background: 'linear-gradient(135deg, #5c75f6, #60a5fa)' }}
                    aria-hidden="true"
                  >
                    <svg viewBox="0 0 24 24">
                      <rect x="3" y="5" width="18" height="14" rx="2" />
                      <path d="m8 12 3 3 5-6" />
                    </svg>
                  </span>
                  <div>
                    <h3>Platform-perfect sizes</h3>
                    <p>Generate for the placements you pick, then tweak layout before export.</p>
                  </div>
                </article>
                <article className="card agent-cap">
                  <span
                    className="agent-cap-icon"
                    style={{ background: 'linear-gradient(135deg, #3b82f6, #1d4ed8)' }}
                    aria-hidden="true"
                  >
                    <svg viewBox="0 0 24 24">
                      <path d="M4 7h16M4 12h10M4 17h14" />
                    </svg>
                  </span>
                  <div>
                    <h3>Per-line type and color</h3>
                    <p>
                      Headline, subline, CTA, and brand name each keep their own font and color.
                    </p>
                  </div>
                </article>
                <article className="card agent-cap">
                  <span
                    className="agent-cap-icon"
                    style={{ background: 'linear-gradient(135deg, #14b8a6, #0f766e)' }}
                    aria-hidden="true"
                  >
                    <svg viewBox="0 0 24 24">
                      <circle cx="12" cy="12" r="9" />
                      <path d="M8 12h8M12 8v8" />
                    </svg>
                  </span>
                  <div>
                    <h3>Brand fill</h3>
                    <p>Pull name, site, and colors from a brand, then upload logo or fonts if needed.</p>
                  </div>
                </article>
                <article className="card agent-cap">
                  <span
                    className="agent-cap-icon"
                    style={{ background: 'linear-gradient(135deg, #fb7185, #e11d48)' }}
                    aria-hidden="true"
                  >
                    <svg viewBox="0 0 24 24">
                      <path d="M12 4v11" />
                      <path d="m7 10 5 5 5-5" />
                      <path d="M4 19h16" />
                    </svg>
                  </span>
                  <div>
                    <h3>Exports you can ship</h3>
                    <p>Download finished creatives ready for the channel you chose.</p>
                  </div>
                </article>
              </div>
            </section>

            <section>
              <h2>Where teams use it</h2>
              <div className="agent-cap-grid">
                <article className="card">
                  <h3>Paid social</h3>
                  <p>Instagram and similar placements with on-brand copy and visuals.</p>
                </article>
                <article className="card">
                  <h3>Campaign variants</h3>
                  <p>Spin multiple versions from one brief without starting from a blank canvas.</p>
                </article>
              </div>
            </section>

            <section className="card">
              <h2>Representative output</h2>
              <dl className="agent-output">
                <div>
                  <dt>Brief</dt>
                  <dd>Product, offer, and brand inputs that drive the generate step.</dd>
                </div>
                <div>
                  <dt>Creative</dt>
                  <dd>Laid-out ad with editable type, color, logo, and photo tools.</dd>
                </div>
                <div>
                  <dt>Export</dt>
                  <dd>Downloadable assets sized for the selected platform.</dd>
                </div>
              </dl>
            </section>
          </div>

          <aside className="agent-side">
            <section className="card">
              <h2>{allowed ? 'Open agent' : 'Request access'}</h2>
              <p>
                {allowed
                  ? 'Start a creative or continue one you already have. Sign-in and your projects stay the same.'
                  : 'Your email is not on the allow list for this agent yet. Ask an admin to add it, the same way access is granted for other agents.'}
              </p>
              {allowed ? (
                <Link href="/?open=1" className="btn block">
                  Open agent
                </Link>
              ) : (
                <RequestAccessButton />
              )}
            </section>
            <section className="card">
              <h2>Works with</h2>
              <p className="agent-chip">fal image models</p>
            </section>
            <section className="card">
              <h2>At a glance</h2>
              <dl className="agent-glance">
                <dt>Category</dt>
                <dd>Creative · Ads</dd>
                <dt>Input</dt>
                <dd>Brief and brand</dd>
                <dt>Output</dt>
                <dd>Platform creatives</dd>
                <dt>Setup</dt>
                <dd>Signed-in email</dd>
                <dt>Works with</dt>
                <dd>fal</dd>
              </dl>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
