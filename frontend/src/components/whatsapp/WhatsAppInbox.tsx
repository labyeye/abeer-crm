import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw, Search, Send } from "lucide-react";
import WhatsAppIcon from "../ui/WhatsAppIcon";
import { whatsappAPI } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";

type Message = {
  _id: string; phone: string; contactName?: string; direction: "incoming" | "outgoing";
  text?: string; sentAt: string; type: string;
};
type Conversation = { _id: string; latest: Message; unread: number; avatarUrl?: string };

function ContactAvatar({ photo }: { photo?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [photo]);
  return <span className="wa-avatar">
    {photo && !failed ? <img src={photo} alt="" onError={() => setFailed(true)} /> : <WhatsAppIcon width={20} height={20} />}
  </span>;
}

const timeLabel = (date: string) => new Date(date).toLocaleString("en-IN", {
  day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
});

export default function WhatsAppInbox() {
  const { addNotification } = useNotification();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [messageLoading, setMessageLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const bottom = useRef<HTMLDivElement>(null);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  const refreshList = useCallback(async () => {
    try {
      const res = await whatsappAPI.getInbox();
      setConversations(res.data || []);
      setError("");
    } catch { setError("Could not load conversations."); }
    finally { setLoading(false); }
  }, []);

  const loadMessages = useCallback(async (phone: string) => {
    try {
      const res = await whatsappAPI.getInboxMessages(phone);
      if (selectedRef.current === phone) setMessages(res.data || []);
    } catch {
      if (selectedRef.current === phone) setError("Could not load messages.");
    }
  }, []);

  useEffect(() => {
    void refreshList();
    const timer = window.setInterval(() => {
      void refreshList();
      if (selectedRef.current) void loadMessages(selectedRef.current);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [refreshList, loadMessages]);

  useEffect(() => {
    setMessages([]);
    setDraft("");
    if (!selected) return;
    let active = true;
    setMessageLoading(true);
    void loadMessages(selected).finally(() => { if (active) setMessageLoading(false); });
    return () => { active = false; };
  }, [selected, loadMessages]);

  const lastMessageId = messages[messages.length - 1]?._id;
  useEffect(() => { bottom.current?.scrollIntoView({ block: "nearest" }); }, [lastMessageId]);

  const send = async () => {
    const text = draft.trim();
    if (!text || !selected || sending) return;
    const phone = selected;
    setSending(true);
    try {
      await whatsappAPI.sendInboxReply(phone, text);
      if (selectedRef.current === phone) {
        setDraft("");
        await loadMessages(phone);
      }
      await refreshList();
    } catch {
      addNotification({ type: "error", title: "Reply failed",
        message: "Check the WhatsApp conversation window and try again." });
    } finally { setSending(false); }
  };

  const visible = conversations.filter(c =>
    `${c.latest.contactName || ""} ${c._id}`.toLowerCase().includes(search.toLowerCase()));
  const contact = conversations.find(c => c._id === selected);

  return <div className="wa-inbox">
    <div className="wa-inbox-header">
      <div><h2>Conversations</h2><p>Incoming WhatsApp messages and inbox replies</p></div>
      <button type="button" className="wa-inbox-refresh" onClick={() => {
        void refreshList();
        if (selected) void loadMessages(selected);
      }}><RefreshCw size={16} /> Refresh</button>
    </div>
    {error && <p role="alert" className="wa-inbox-error">{error}</p>}
    <div className="wa-inbox-layout">
      <aside className="wa-inbox-list">
        <div className="wa-inbox-search"><Search size={16} />
          <input placeholder="Search name or number" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        {loading ? <p className="wa-inbox-empty">Loading conversations…</p> :
          visible.length === 0 ? <p className="wa-inbox-empty">No conversations yet.</p> :
          visible.map(c => <button type="button" key={c._id}
            className={`wa-conversation ${selected === c._id ? "is-selected" : ""}`}
            onClick={() => setSelected(c._id)}>
            <ContactAvatar photo={c.avatarUrl} />
            <span className="wa-conversation-text"><strong>{c.latest.contactName || `+${c._id}`}</strong>
              <small>{c.latest.text || c.latest.type}</small></span>
            {!!c.unread && <span className="wa-unread">{c.unread}</span>}
          </button>)}
      </aside>
      <section className="wa-thread">
        {!selected ? <div className="wa-thread-empty"><WhatsAppIcon width={32} height={32} /><strong>Select a conversation</strong>
          <span>Messages received after inbox activation appear here.</span></div> : <>
          <header className="wa-thread-header"><ContactAvatar photo={contact?.avatarUrl} />
            <div><strong>{contact?.latest.contactName || `+${selected}`}</strong>
              {contact?.latest.contactName && <small>+${selected}</small>}</div>
          </header>
          <div className="wa-thread-messages">
            {messageLoading && <p className="wa-inbox-empty">Loading messages…</p>}
            {messages.map(m => <div key={m._id} className={`wa-message ${m.direction}`}>
              <p>{m.text || `[${m.type}]`}</p><small>{timeLabel(m.sentAt)}</small>
            </div>)}<div ref={bottom} />
          </div>
          <form className="wa-compose" onSubmit={e => { e.preventDefault(); void send(); }}>
            <input value={draft} maxLength={4096} onChange={e => setDraft(e.target.value)} placeholder="Type a reply…" />
            <button type="submit" disabled={!draft.trim() || sending}><Send size={17} /> {sending ? "Sending…" : "Send"}</button>
          </form>
        </>}
      </section>
    </div>
  </div>;
}
