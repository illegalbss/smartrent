import { Link } from "react-router-dom";
import { SitePage, SiteButton, CtaBand } from "../components/site/SiteUi";
import Reveal from "../components/site/Reveal";
import PhoneShot from "../components/site/PhoneShot";

// The Features page: real RentaFlow screens (demo account, sample data, in
// public/landing/) with plain descriptions. Same look as the homepage.

const d = (ms) => ({ "--d": `${ms}ms` });
const h2 = "m-0 font-display text-[clamp(28px,3.6vw,40px)] font-bold leading-[1.12]";
const h3 = "m-0 font-display text-[26px] font-bold leading-tight";
const body = "m-0 mt-4 text-[17px] leading-relaxed text-site-muted";

// Each row: a screenshot and what it does. Rows alternate sides on wide screens.
const ROWS = [
  {
    title: "One page for each tenant",
    text: [
      "Open a tenant and everything is there: what they owe, what they last paid and when rent is next due.",
      "Record a payment, send them a rent reminder, chat on WhatsApp, or print a receipt, an invoice or a full statement, all from the same page.",
    ],
    shot: {
      src: "/landing/tenant-profile.webp",
      alt: "A shop owner's page in RentaFlow: Shop 4 at Ogbete Plaza, 60,000 naira owed, with buttons to record a payment, send a reminder, and print a receipt, invoice or statement",
      height: 770,
      // The "Record payment" button
      spots: [{ left: 3.3, top: 74.8, width: 30.8, height: 12, round: "18px" }],
    },
  },
  {
    title: "Receipts your tenants can open themselves",
    text: [
      "Every payment you record shows up on the tenant's own phone, with how it was paid (cash, transfer or POS) and the period it covers.",
      "Part-payments are marked as part-paid, so nobody argues about what was agreed. Tenants can download each receipt and their statement.",
    ],
    shot: {
      src: "/landing/tenant-receipts.webp",
      alt: "A tenant's payment history in RentaFlow: 390,000 naira paid in 3 payments, including a part-payment of 90,000 naira paid by POS",
      height: 640,
    },
  },
  {
    title: "Reports ready for your accountant",
    text: [
      "Pick any period and get a clean A4 PDF: all your properties together, one property, your shops, or only the tenants who still owe.",
      "Old debt brought forward is kept apart from rent charged in the period and money received, so the figures add up.",
    ],
    shot: {
      src: "/landing/reports.webp",
      alt: "The RentaFlow financial reports page: choose a period, then preview the general account, a property account or the stores account as a PDF",
      height: 740,
    },
  },
  {
    title: "Let your secretary do the recording",
    text: [
      "Invite a secretary or accountant with their email. They can register tenants and record payments for your properties.",
      "You stay in charge: you can remove them at any time, and you can see everything they have done.",
    ],
    shot: {
      src: "/landing/secretaries.webp",
      alt: "The RentaFlow secretaries page with an Invite secretary button and one invited secretary",
      height: 560,
    },
  },
  {
    title: "Every change is written down",
    text: [
      "The history log records who did what and when: payments, tenants, rent changes, documents opened, notices and more.",
      "Nobody can edit or delete it, not even you. If a figure ever looks wrong, you can see exactly how it got there.",
    ],
    shot: {
      src: "/landing/history.webp",
      alt: "The RentaFlow history log: a read-only record of who did what and when, with 94 entries",
      height: 640,
    },
  },
];

const ALSO = [
  ["Private documents", "Tenancy agreements and IDs. Tenants and shop owners can never open them."],
  ["Repairs and messages", "Tenants report a problem from their phone; you follow it until it's fixed."],
  ["Notices and house rules", "Post once and everyone in that building sees it."],
  ["Old payments", "Add what was paid before you joined, with a note on what it was for."],
  ["Flats and shops", "Residential and commercial buildings side by side, each with its own units."],
  ["Login links on WhatsApp", "Tenants set their own password from a link you send them."],
  ["Works on any phone", "Use it in the browser, or add it to your home screen like an app."],
  ["Your data stays yours", "Each landlord only ever sees their own properties and tenants."],
];

export default function Features() {
  return (
    <SitePage>
      {/* Intro */}
      <section className="mx-auto max-w-[1120px] px-6 pb-4 pt-12 md:pt-16">
        <p style={d(0)} className="anim-rise m-0 text-[15px] font-semibold text-[#8A5B00]">
          What RentaFlow does
        </p>
        <h1 style={d(100)} className="anim-rise m-0 mt-3 max-w-[760px] font-display text-[clamp(34px,5vw,56px)] font-bold leading-[1.08]">
          Made for the way rent is really paid here.
        </h1>
        <p style={d(200)} className="anim-rise m-0 mt-5 max-w-[620px] text-lg leading-relaxed text-site-muted">
          Cash, transfer or POS. Full rent or part of it. Flats and shops. However it comes in, RentaFlow keeps the record
          straight, whoever on your team writes it down.
        </p>
      </section>

      {/* Real screens */}
      <div className="mx-auto flex max-w-[1120px] flex-col gap-20 px-6 pt-14 lg:gap-28">
        {ROWS.map((row, i) => {
          const phoneFirst = i % 2 === 0;
          return (
            <section
              key={row.title}
              className={`grid items-center gap-10 lg:gap-20 ${phoneFirst ? "lg:grid-cols-[320px_1fr]" : "lg:grid-cols-[1fr_320px]"}`}
            >
              <PhoneShot
                src={row.shot.src}
                alt={row.shot.alt}
                width={390}
                height={row.shot.height}
                side={phoneFirst ? "left" : "right"}
                spots={row.shot.spots}
                className={`mx-auto w-full max-w-[290px] lg:max-w-none ${phoneFirst ? "" : "lg:order-2"}`}
              />
              <Reveal delay={150} className="max-w-[520px]">
                <h2 className={h3}>{row.title}</h2>
                {row.text.map((t) => (
                  <p key={t} className={body}>
                    {t}
                  </p>
                ))}
              </Reveal>
            </section>
          );
        })}
      </div>

      {/* Everything else */}
      <section className="mx-auto max-w-[1120px] px-6 pt-20 lg:pt-28">
        <Reveal as="h2" className={h2}>
          Also included
        </Reveal>
        <dl className="m-0 mt-8 grid gap-x-16 sm:grid-cols-2">
          {ALSO.map(([title, text], i) => (
            <Reveal key={title} delay={(i % 2) * 120} className="border-t border-site-border py-5">
              <dt className="text-[17px] font-bold">{title}</dt>
              <dd className="m-0 mt-1 leading-relaxed text-site-muted">{text}</dd>
            </Reveal>
          ))}
        </dl>
        <p className="m-0 mt-4 text-site-muted">
          Questions before you start?{" "}
          <Link to="/register" className="font-semibold text-brand-700 underline underline-offset-2">
            Create an account
          </Link>{" "}
          and use Support inside your dashboard.
        </p>
      </section>

      <CtaBand title="Try it with one building first.">
        <SiteButton to="/register" variant="gold">
          Get started
        </SiteButton>
        <SiteButton to="/login" variant="outlineLight">
          Log in
        </SiteButton>
      </CtaBand>
    </SitePage>
  );
}
