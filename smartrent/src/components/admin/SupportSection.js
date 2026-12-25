import { useCallback, useEffect, useRef, useState } from "react";
import { FaArrowLeft, FaCheck, FaEnvelope, FaPaperPlane, FaPhoneAlt, FaRedo } from "react-icons/fa";
import { supportApi } from "../../api/support";

const STATUS = {
  OPEN: ["bg-[#FFF1CC] text-[#6B4E00]", "Needs reply"],
  ANSWERED: ["bg-[#E3F2E7] text-[#1F6B3A]", "Replied"],
  CLOSED: ["bg-[#EEEAE3] text-[#4A443D]", "Closed"],
};
const box = "rounded-[18px] border border-[#EFE6D6] bg-white p-5";
const when = (d) => new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function Chip({ status }) {
  const [tone, label] = STATUS[status] || STATUS.OPEN;
  return <span className={`inline-flex whitespace-nowrap rounded-xl px-2.5 py-1 text-xs font-semibold ${tone}`}>{label}</span>;
}

function ThreadView({ id, onBack, onChanged }) {
  const [t, setT] = useState(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef(null);

  const load = useCallback(() => {
    supportApi
      .adminGet(id)
      .then((r) => {
        setT(r.data);
        onChanged();
      })
      .catch((e) => setError(e.message));
  }, [id, onChanged]);
  useEffect(load, [load]);
  useEffect(() => endRef.current?.scrollIntoView({ block: "end" }), [t]);

  async function reply(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await supportApi.adminReply(id, text.trim());
      setText("");
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(status) {
    try {
      await supportApi.adminSetStatus(id, status);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className={box}>
      <button onClick={onBack} className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700">
        <FaArrowLeft size={11} aria-hidden="true" /> All messages
      </button>
      {t && (
        <>
          <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-base font-bold text-ink-900">{t.topic}</div>
              <div className="text-sm text-ink-600">
                {t.landlord?.name} · opened by {t.openedByName} ({t.openedByRole === "SECRETARY" ? "secretary" : "landlord"})
              </div>
              <div className="mt-1 flex flex-wrap gap-3 text-xs text-ink-500">
                {t.landlord?.email && (
                  <a href={`mailto:${t.landlord.email}`} className="inline-flex items-center gap-1 hover:text-brand-700">
                    <FaEnvelope size={10} aria-hidden="true" /> {t.landlord.email}
                  </a>
                )}
                {t.landlord?.phone && (
                  <a href={`tel:${t.landlord.phone}`} className="inline-flex items-center gap-1 hover:text-brand-700">
                    <FaPhoneAlt size={10} aria-hidden="true" /> {t.landlord.phone}
                  </a>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Chip status={t.status} />
              {t.status === "CLOSED" ? (
                <button onClick={() => setStatus("OPEN")} className="inline-flex items-center gap-1 rounded-lg border border-ink-200 px-2.5 py-1 text-xs font-bold text-ink-700">
                  <FaRedo size={9} aria-hidden="true" /> Reopen
                </button>
              ) : (
                <button onClick={() => setStatus("CLOSED")} className="inline-flex items-center gap-1 rounded-lg border border-ink-200 px-2.5 py-1 text-xs font-bold text-ink-700">
                  <FaCheck size={9} aria-hidden="true" /> Mark solved
                </button>
              )}
            </div>
          </div>
          <div className="max-h-[55vh] space-y-3 overflow-y-auto rounded-xl bg-[#FBF7EF] p-3">
            {t.messages.map((m) => (
              <div key={m.id} className={`flex ${m.fromAdmin ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${m.fromAdmin ? "bg-brand-700 text-white" : "bg-white text-ink-900 shadow-sm"}`}>
                  <div className={`mb-0.5 text-[11px] font-semibold ${m.fromAdmin ? "text-[#F3D9A0]" : "text-brand-700"}`}>
                    {m.authorName} · {when(m.createdAt)}
                  </div>
                  <div className="whitespace-pre-line">{m.body}</div>
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>
          <form onSubmit={reply} className="mt-3 flex gap-2">
            <textarea
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Type your reply — the landlord gets it here and by email"
              maxLength={2000}
              className="w-full resize-none rounded-xl border border-ink-200 px-4 py-3 text-sm outline-none focus:border-brand-700"
            />
            <button type="submit" disabled={busy || !text.trim()} className="inline-flex shrink-0 items-center gap-1.5 self-end rounded-xl bg-brand-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">
              <FaPaperPlane size={12} aria-hidden="true" /> Reply
            </button>
          </form>
        </>
      )}
      {error && <p className="m-0 mt-2 text-sm font-medium text-red-600">{error}</p>}
    </div>
  );
}

export default function SupportSection({ onUnreadChange }) {
  const [filter, setFilter] = useState("");
  const [data, setData] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    supportApi
      .adminList(filter)
      .then((r) => {
        setData(r.data);
        onUnreadChange?.(r.data.unread);
      })
      .catch((e) => setError(e.message));
  }, [filter, onUnreadChange]);
  useEffect(load, [load]);

  if (openId) return <ThreadView id={openId} onBack={() => setOpenId(null)} onChanged={load} />;

  return (
    <div className="space-y-4">
      {error && <div className="rounded-xl bg-[#FBE6E6] px-4 py-3 text-sm font-medium text-[#8A1C1C]">{error}</div>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="m-0 text-sm font-bold text-ink-900">
          Messages from landlords {data?.unread ? <span className="ml-1 rounded-full bg-gold-500 px-2 py-0.5 text-xs text-ink-900">{data.unread} new</span> : null}
        </h2>
        <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Show" className="rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm">
          <option value="">All</option>
          <option value="OPEN">Needs reply</option>
          <option value="ANSWERED">Replied</option>
          <option value="CLOSED">Closed</option>
        </select>
      </div>
      <div className={`${box} p-0`}>
        {data && data.threads.length === 0 && <p className="m-0 p-5 text-sm text-ink-500">No messages yet. When a landlord or secretary writes, you get an email and it shows here.</p>}
        <div className="divide-y divide-[#F1EADF]">
          {(data?.threads || []).map((t) => (
            <button key={t.id} onClick={() => setOpenId(t.id)} className="flex w-full items-start gap-3 px-5 py-3.5 text-left hover:bg-[#FBF7EF]">
              <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${t.adminUnread ? "bg-gold-500" : "bg-transparent"}`} aria-label={t.adminUnread ? "New" : undefined} />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`text-ink-900 ${t.adminUnread ? "font-bold" : "font-semibold"}`}>
                    {t.landlord?.name} — {t.topic}
                  </span>
                  <Chip status={t.status} />
                </span>
                <span className="block truncate text-xs text-ink-500">
                  {when(t.lastMessageAt)} · {t.openedByName}: {t.lastMessage}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
