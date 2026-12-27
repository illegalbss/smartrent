import { useCallback, useEffect, useRef, useState } from "react";
import { FaArrowLeft, FaCheck, FaEnvelope, FaPaperPlane, FaPhoneAlt, FaRedo } from "react-icons/fa";
import { supportApi } from "../../api/support";

const STATUS = {
  OPEN: ["bg-[#FFF1CC] text-[#6B4E00]", "Needs reply"],
  ANSWERED: ["bg-[#E3F2E7] text-[#1F6B3A]", "Replied"],
  CLOSED: ["bg-[#EEEAE3] text-[#4A443D]", "Closed"],
};
const when = (d) => new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function Initials({ name }) {
  const letters = String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#F6E7BC] to-[#E6C26A] text-xs font-bold text-brand-700" aria-hidden="true">
      {letters || "?"}
    </span>
  );
}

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
    <div className="overflow-hidden rounded-[22px] border border-[#EFE6D6] bg-white">
      <div className="px-4 pt-3 sm:px-5">
      <button onClick={onBack} className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold text-brand-700">
        <FaArrowLeft size={11} aria-hidden="true" /> All messages
      </button>
      </div>
      {t && (
        <>
          <div className="mx-4 mb-3 mt-1 flex flex-wrap items-start justify-between gap-3 rounded-[18px] bg-gradient-to-r from-brand-700 to-[#4A0F0F] p-4 text-white sm:mx-5">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F3D9A0]">Support message</div>
              <div className="break-words font-display text-lg font-bold leading-tight">{t.topic}</div>
              <div className="text-sm text-[#EBD9D9]">
                {t.landlord?.name} · opened by {t.openedByName} ({t.openedByRole === "SECRETARY" ? "secretary" : "landlord"})
              </div>
              <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-[#F3D9A0]">
                {t.landlord?.email && (
                  <a href={`mailto:${t.landlord.email}`} className="inline-flex items-center gap-1 break-all hover:text-white">
                    <FaEnvelope size={10} aria-hidden="true" /> {t.landlord.email}
                  </a>
                )}
                {t.landlord?.phone && (
                  <a href={`tel:${t.landlord.phone}`} className="inline-flex items-center gap-1 hover:text-white">
                    <FaPhoneAlt size={10} aria-hidden="true" /> {t.landlord.phone}
                  </a>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Chip status={t.status} />
              {t.status === "CLOSED" ? (
                <button onClick={() => setStatus("OPEN")} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-white/15 px-3 text-xs font-bold text-white ring-1 ring-white/25 hover:bg-white/25">
                  <FaRedo size={9} aria-hidden="true" /> Reopen
                </button>
              ) : (
                <button onClick={() => setStatus("CLOSED")} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-white/15 px-3 text-xs font-bold text-white ring-1 ring-white/25 hover:bg-white/25">
                  <FaCheck size={9} aria-hidden="true" /> Mark solved
                </button>
              )}
            </div>
          </div>
          <div className="mx-4 max-h-[55vh] space-y-3 overflow-y-auto rounded-[18px] bg-[#FBF7EF] p-3 sm:mx-5">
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
          <form onSubmit={reply} className="flex flex-col gap-2 p-4 sm:flex-row sm:p-5">
            <textarea
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Type your reply — the landlord gets it here and by email"
              maxLength={2000}
              className="w-full resize-none rounded-xl border border-ink-200 bg-site-cream px-4 py-3 text-sm outline-none focus:border-brand-700 focus:bg-white"
            />
            <button type="submit" disabled={busy || !text.trim()} className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-5 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-50 sm:self-end">
              <FaPaperPlane size={12} aria-hidden="true" /> Reply
            </button>
          </form>
        </>
      )}
      {error && <p className="m-0 px-5 pb-4 text-sm font-medium text-red-600">{error}</p>}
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
      <h2 className="m-0 font-display text-lg font-bold text-ink-900">
        Messages from landlords {data?.unread ? <span className="ml-1 rounded-full bg-gold-500 px-2 py-0.5 align-middle font-sans text-xs text-ink-900">{data.unread} new</span> : null}
      </h2>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Show">
        {[["", "All"], ["OPEN", "Needs reply"], ["ANSWERED", "Replied"], ["CLOSED", "Closed"]].map(([k, label]) => (
          <button
            key={k || "all"}
            role="tab"
            aria-selected={filter === k}
            onClick={() => setFilter(k)}
            className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-semibold transition ${filter === k ? "bg-brand-700 text-white" : "border border-[#E6D8BF] bg-white text-ink-700 hover:bg-[#FBF3E2]"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="overflow-hidden rounded-[18px] border border-[#EFE6D6] bg-white">
        {data && data.threads.length === 0 && <p className="m-0 p-5 text-sm text-ink-500">No messages yet. When a landlord or secretary writes, you get an email and it shows here.</p>}
        <div className="divide-y divide-[#F1EADF]">
          {(data?.threads || []).map((t) => (
            <button key={t.id} onClick={() => setOpenId(t.id)} className={`relative flex w-full items-start gap-3 px-4 py-4 text-left transition hover:bg-[#FBF7EF] sm:px-5 ${t.adminUnread ? "bg-[#FFFBF0]" : ""}`}>
              {t.adminUnread && <span className="absolute bottom-3 left-0 top-3 w-1 rounded-r-full bg-gold-500" aria-hidden="true" />}
              <Initials name={t.landlord?.name} />
              <span className="min-w-0 flex-1">
                <span className="flex items-start justify-between gap-2">
                  <span className="min-w-0">
                    <span className={`block break-words text-ink-900 ${t.adminUnread ? "font-bold" : "font-semibold"}`}>{t.landlord?.name}</span>
                    <span className="block break-words text-sm text-brand-700">{t.topic}</span>
                  </span>
                  <Chip status={t.status} />
                </span>
                <span className="mt-1 line-clamp-2 block text-xs text-ink-500">
                  <b className="font-semibold text-ink-700">{t.openedByName}:</b> {t.lastMessage}
                </span>
                <span className="mt-1 block text-[11px] text-ink-400">
                  {when(t.lastMessageAt)}
                  {t.adminUnread ? <b className="ml-2 text-[#8A5A00]">New</b> : null}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
