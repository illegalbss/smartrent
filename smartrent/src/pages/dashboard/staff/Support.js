import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FaArrowLeft, FaHeadset, FaLightbulb, FaPaperPlane, FaSearch } from "react-icons/fa";
import DashboardShell from "../../../components/dashboard/DashboardShell";
import { Card, Badge } from "../../../components/dashboard/UiKit";
import HelpBox from "../../../components/dashboard/HelpBox";
import { STAFF_NAV } from "../../../config/navigation";
import { supportApi } from "../../../api/support";
import { searchHelp } from "../../../config/helpArticles";
import { useAuth } from "../../../context/AuthContext";
import PageHero from "../../../components/dashboard/PageHero";
import useAutoRefresh from "../../../hooks/useAutoRefresh";

const STATUS = { OPEN: ["amber", "Waiting for RentaFlow"], ANSWERED: ["green", "RentaFlow replied"], CLOSED: ["ink", "Closed"] };
const when = (d) => new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const inputCls = "w-full rounded-xl border border-ink-200 bg-white px-4 py-3 text-sm outline-none focus:border-brand-700";

function Thread({ id, onBack, onChanged }) {
  const [thread, setThread] = useState(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef(null);

  function load() {
    supportApi
      .get(id)
      .then((r) => {
        setThread(r.data);
        onChanged();
      })
      .catch((e) => setError(e.message));
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, [id]);
  useAutoRefresh(load);
  useEffect(() => endRef.current?.scrollIntoView({ block: "end" }), [thread]);

  async function send(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setError("");
    try {
      await supportApi.reply(id, text.trim());
      setText("");
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <button onClick={onBack} className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700">
        <FaArrowLeft size={11} aria-hidden="true" /> All conversations
      </button>
      {thread && (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 font-display text-lg font-bold text-site-text">{thread.topic}</h2>
            <Badge tone={STATUS[thread.status]?.[0]}>{STATUS[thread.status]?.[1]}</Badge>
          </div>
          <div className="max-h-[55vh] space-y-3 overflow-y-auto rounded-xl bg-site-cream p-3">
            {thread.messages.map((m) => (
              <div key={m.id} className={`flex ${m.fromAdmin ? "justify-start" : "justify-end"}`}>
                <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${m.fromAdmin ? "bg-white text-site-text shadow-sm" : "bg-brand-700 text-white"}`}>
                  <div className={`mb-0.5 text-[11px] font-semibold ${m.fromAdmin ? "text-brand-700" : "text-[#F3D9A0]"}`}>
                    {m.authorName} · {when(m.createdAt)}
                  </div>
                  <div className="whitespace-pre-line">{m.body}</div>
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>
          <form onSubmit={send} className="mt-3 flex gap-2">
            <textarea
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={thread.status === "CLOSED" ? "Write to reopen this conversation…" : "Type your reply…"}
              className={`${inputCls} resize-none`}
              maxLength={2000}
            />
            <button type="submit" disabled={busy || !text.trim()} className="inline-flex shrink-0 items-center gap-1.5 self-end rounded-xl bg-brand-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">
              <FaPaperPlane size={12} aria-hidden="true" /> Send
            </button>
          </form>
        </>
      )}
      {error && <p className="m-0 mt-2 text-sm font-medium text-red-600">{error}</p>}
    </Card>
  );
}

export default function Support() {
  const { user } = useAuth();
  const isLandlord = user?.role === "landlord";
  const [params, setParams] = useSearchParams();
  const [question, setQuestion] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(Boolean(params.get("topic")));
  const [topic, setTopic] = useState(params.get("topic") || "Using RentaFlow");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const openId = params.get("thread");

  const answers = useMemo(() => searchHelp(question, { isLandlord }), [question, isLandlord]);

  function load() {
    supportApi
      .list()
      .then((r) => setData(r.data))
      .catch((e) => setError(e.message));
  }
  useEffect(load, []);
  useAutoRefresh(load);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await supportApi.create(topic, message.trim());
      setMessage("");
      setShowForm(false);
      setSent(true);
      load();
      setParams({ thread: r.data.id });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function openForm() {
    setShowForm(true);
    setSent(false);
    if (!message && question.trim()) setMessage(question.trim());
  }

  return (
    <DashboardShell hideHeading navItems={STAFF_NAV} title="Help & Support" subtitle="Find an answer, or message RentaFlow">
      <PageHero icon={FaHeadset} eyebrow="We are here to help" title="Help & support" subtitle="Find a quick answer, or send RentaFlow a message" />
      {error && <div className="mb-4 rounded-xl bg-[#FBE6E6] px-4 py-3 text-sm font-medium text-[#8A1C1C]">{error}</div>}
      <div className="mx-auto max-w-3xl space-y-4">
        {openId ? (
          <Thread id={openId} onBack={() => setParams({})} onChanged={load} />
        ) : (
          <>
            <Card>
              <h2 className="m-0 flex items-center gap-2 font-display text-lg font-bold text-site-text">
                <FaLightbulb size={15} className="text-gold-500" aria-hidden="true" /> What do you need help with?
              </h2>
              <div className="relative mt-3">
                <FaSearch size={13} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-400" aria-hidden="true" />
                <input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Type your question, e.g. how do I record a payment?"
                  className={`${inputCls} pl-10`}
                  aria-label="Your question"
                />
              </div>

              {question.trim() && (
                <div className="mt-3 space-y-2">
                  {answers.length === 0 && <p className="m-0 text-sm text-ink-500">No ready answer for that — send it to RentaFlow support below.</p>}
                  {answers.map((a) => (
                    <div key={a.title} className="rounded-xl border border-[#EFE6D6] bg-[#FFFCF5] p-3.5">
                      <div className="font-bold text-site-text">{a.title}</div>
                      <p className="m-0 mt-1 text-sm text-ink-600">{a.body}</p>
                      {a.link && (
                        <Link to={a.link.to} className="mt-1.5 inline-block text-sm font-semibold text-brand-700 underline">
                          {a.link.label} →
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {sent && <p className="m-0 mt-3 rounded-lg bg-[#E3F2E7] px-3 py-2 text-sm font-medium text-[#1F6B3A]">Sent. RentaFlow will reply here and by email.</p>}

              {!showForm ? (
                <button onClick={openForm} className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border-[1.5px] border-brand-700 px-5 text-sm font-bold text-brand-700 hover:bg-[#FBF5E6]">
                  <FaHeadset size={13} aria-hidden="true" /> {question.trim() ? "That didn't help — message RentaFlow" : "Message RentaFlow support"}
                </button>
              ) : (
                <form onSubmit={submit} className="mt-4 space-y-3 rounded-xl border border-[#EFE6D6] p-4">
                  <div className="font-bold text-site-text">Message RentaFlow support</div>
                  <div>
                    <label htmlFor="sp-topic" className="mb-1.5 block text-sm font-semibold text-ink-700">
                      About
                    </label>
                    <select id="sp-topic" value={topic} onChange={(e) => setTopic(e.target.value)} className={inputCls}>
                      {(data?.topics || ["Using RentaFlow", "Other"]).map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="sp-msg" className="mb-1.5 block text-sm font-semibold text-ink-700">
                      Your message <span className="text-red-500">*</span>
                    </label>
                    <textarea id="sp-msg" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} required minLength={5} maxLength={2000} placeholder="Tell us what's happening and what you've tried" className={inputCls} />
                  </div>
                  <div className="flex gap-2">
                    <button type="submit" disabled={busy || message.trim().length < 5} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand-700 px-5 text-sm font-bold text-white disabled:opacity-50">
                      <FaPaperPlane size={12} aria-hidden="true" /> {busy ? "Sending…" : "Send"}
                    </button>
                    <button type="button" onClick={() => setShowForm(false)} className="min-h-[44px] rounded-xl border border-ink-200 px-5 text-sm font-bold text-ink-600">
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </Card>

            {data?.threads?.length > 0 && (
              <Card title="Your conversations">
                <div className="divide-y divide-ink-100">
                  {data.threads.map((t) => (
                    <button key={t.id} onClick={() => setParams({ thread: t.id })} className="flex w-full items-start gap-3 py-3 text-left hover:bg-site-cream">
                      <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${t.staffUnread ? "bg-gold-500" : "bg-transparent"}`} aria-label={t.staffUnread ? "New reply" : undefined} />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center justify-between gap-2">
                          <span className={`text-site-text ${t.staffUnread ? "font-bold" : "font-semibold"}`}>{t.topic}</span>
                          <Badge tone={STATUS[t.status]?.[0]}>{STATUS[t.status]?.[1]}</Badge>
                        </span>
                        <span className="block truncate text-xs text-ink-500">
                          {when(t.lastMessageAt)} · {t.lastMessage}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </Card>
            )}

            <HelpBox />
          </>
        )}
      </div>
    </DashboardShell>
  );
}
