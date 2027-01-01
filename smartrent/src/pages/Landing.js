import { Link } from "react-router-dom";
import { SitePage, SiteButton, CtaBand } from "../components/site/SiteUi";
import Reveal from "../components/site/Reveal";
import PhoneShot from "../components/site/PhoneShot";

const d = (ms) => ({ "--d": `${ms}ms` });

// The homepage. Screens shown are real RentaFlow screenshots (demo account,
// sample data) from public/landing/ — retake them when the app's look changes.

const h2 = "m-0 font-display text-[clamp(28px,3.6vw,40px)] font-bold leading-[1.12]";

const ALSO = [
  ["Receipts", "A receipt for every payment, ready to print or send."],
  ["Old payments", "Add what was paid before you joined, with a note on what it was for."],
  ["A login for your secretary", "They record payments. You see everything they did in the history log."],
  ["Documents", "Tenancy agreements and IDs, kept private to you and your staff."],
  ["Repairs and messages", "Tenants report a problem; you follow it until it's fixed."],
  ["Notices and house rules", "Post once and everyone in that building sees it."],
  ["Reports", "Rent collected and still owing, by month or year, ready to download."],
  ["Flats and shops", "Residential and commercial buildings side by side, each with its own units."],
];

export default function Landing() {
  return (
    <SitePage>
      {/* Hero */}
      <section className="mx-auto grid max-w-[1120px] items-center gap-12 px-6 pb-16 pt-12 md:pt-16 lg:grid-cols-[1fr_320px] lg:gap-20 lg:pb-24">
        <div className="max-w-[600px]">
          <p style={d(0)} className="anim-rise m-0 text-[15px] font-semibold text-[#8A5B00]">For landlords with flats, shops, or both</p>
          <h1 style={d(100)} className="anim-rise m-0 mt-3 font-display text-[clamp(36px,5vw,58px)] font-bold leading-[1.06]">
            Rent records for your flats and shops, on your phone.
          </h1>
          <p style={d(200)} className="anim-rise m-0 mt-5 text-lg leading-relaxed text-site-muted">
            Write down each payment once. RentaFlow then shows who has paid in full, who has paid part, and who is still owing,
            and gives you a receipt for every naira.
          </p>
          <div style={d(300)} className="anim-rise mt-8 flex flex-wrap gap-3">
            <SiteButton to="/register">Get started</SiteButton>
            <SiteButton href="#how" variant="outline">
              See how it works
            </SiteButton>
          </div>
          <p style={d(400)} className="anim-rise m-0 mt-5 text-sm text-site-muted">
            Works in the browser on any phone or laptop. Already using it?{" "}
            <Link to="/login" className="font-semibold text-brand-700 underline underline-offset-2">
              Log in
            </Link>
          </p>
        </div>
        <PhoneShot
          src="/landing/overview.webp"
          alt="RentaFlow landlord dashboard: rent collected this year, amount owed by tenants, and units occupied"
          width={390}
          height={760}
          eager
          side="right"
          delay={250}
          className="mx-auto w-full max-w-[290px] lg:max-w-none"
        />
      </section>

      {/* How it works, with real screens */}
      <section id="how" className="scroll-mt-4 border-t border-site-border bg-white">
        <div className="mx-auto max-w-[1120px] px-6 py-16 lg:py-24">
          <Reveal as="h2" className={`${h2} max-w-[640px]`}>What a normal month looks like</Reveal>

          <div className="mt-12 grid items-center gap-10 lg:grid-cols-[320px_1fr] lg:gap-20">
            <PhoneShot
              src="/landing/shop-owners.webp"
              alt="List of shop owners in Ogbete Plaza marked Partial, Overdue and Paid, with the amount owing and next due date"
              width={390}
              height={700}
              side="left"
              spots={[{ left: 72.9, top: 33.6, width: 19.3, height: 4.2, round: "999px" }]}
              className="mx-auto w-full max-w-[290px] lg:max-w-none"
            />
            <Reveal delay={150} className="max-w-[520px]">
              <h3 className="m-0 font-display text-[26px] font-bold leading-tight">Every flat and shop, with what is owed</h3>
              <p className="m-0 mt-4 text-[17px] leading-relaxed text-site-muted">
                Each tenant shows as <strong className="font-semibold text-site-text">Paid</strong>,{" "}
                <strong className="font-semibold text-site-text">Partial</strong> or{" "}
                <strong className="font-semibold text-site-text">Overdue</strong>, with the amount still owing and when rent is
                next due. When rent comes in bits, record each part as it arrives. The balance keeps itself correct.
              </p>
              <p className="m-0 mt-4 text-[17px] leading-relaxed text-site-muted">
                No more turning pages in a notebook or scrolling through old WhatsApp chats to remember who paid what.
              </p>
            </Reveal>
          </div>

          <div className="mt-20 grid items-center gap-10 lg:grid-cols-[1fr_320px] lg:gap-20">
            <Reveal className="max-w-[520px]">
              <h3 className="m-0 font-display text-[26px] font-bold leading-tight">Tenants can check their own balance</h3>
              <p className="m-0 mt-4 text-[17px] leading-relaxed text-site-muted">
                Send each tenant or shop owner their login link on WhatsApp. They see what they owe, their receipts and your
                notices, and they can report a repair, so you get fewer calls asking &ldquo;how much do I still have to
                pay?&rdquo;
              </p>
              <p className="m-0 mt-4 text-[17px] leading-relaxed text-site-muted">
                They only ever see their own unit, never anyone else&rsquo;s.
              </p>
            </Reveal>
            <PhoneShot
              src="/landing/tenant-home.webp"
              alt="A shop owner's RentaFlow home screen showing Shop 4 in Ogbete Plaza and a balance due of 60,000 naira"
              width={390}
              height={430}
              side="right"
              className="mx-auto w-full max-w-[290px] lg:max-w-none"
            />
          </div>
        </div>
      </section>

      {/* Everything else, as a plain list */}
      <section className="mx-auto max-w-[1120px] px-6 pt-16 lg:pt-24">
        <Reveal as="h2" className={h2}>Also in RentaFlow</Reveal>
        <dl className="m-0 mt-8 grid gap-x-16 sm:grid-cols-2">
          {ALSO.map(([title, body], i) => (
            <Reveal key={title} delay={(i % 2) * 120} className="border-t border-site-border py-5">
              <dt className="text-[17px] font-bold">{title}</dt>
              <dd className="m-0 mt-1 leading-relaxed text-site-muted">{body}</dd>
            </Reveal>
          ))}
        </dl>
        <p className="m-0 mt-4">
          <Link to="/features" className="font-semibold text-brand-700 underline underline-offset-2">
            See everything RentaFlow does
          </Link>
        </p>
      </section>

      <CtaBand title="Start with one building. Add the rest when you're ready.">
        <SiteButton to="/register" variant="gold">
          Get started
        </SiteButton>
      </CtaBand>
    </SitePage>
  );
}
