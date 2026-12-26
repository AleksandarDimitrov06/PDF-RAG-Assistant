import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";


const API = "/api"; // proxied to FastAPI by vite.config.js


async function readError(res) {
  try {
    const body = await res.json();
    if (typeof body.detail === "string") return body.detail;
  } catch {
    /* not JSON */
  }
  return `Request failed (${res.status}).`;
}


async function apiFetch(url, token, options = {}) {
  const headers = new Headers(options.headers);
  headers.set("Authorization", `Bearer ${token}`);

  return fetch(url, { ...options, headers });
}


const newId = () => Math.random().toString(36).slice(2);

/* ---------- Icons (inline SVG, inherit currentColor) ---------- */
function Icon({ children }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const FileIcon = () => (
  <Icon>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <path d="M14 2v6h6" />
    <path d="M9 13h6M9 17h6" />
  </Icon>
);
const UploadIcon = () => (
  <Icon>
    <path d="M12 16V4" />
    <path d="m7 9 5-5 5 5" />
    <path d="M5 20h14" />
  </Icon>
);
const SendIcon = () => (
  <Icon>
    <path d="M12 19V5" />
    <path d="m5 12 7-7 7 7" />
  </Icon>
);
const ChevronIcon = () => (
  <Icon>
    <path d="m6 9 6 6 6-6" />
  </Icon>
);
const SparkIcon = () => (
  <Icon>
    <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
  </Icon>
);
const TrashBinIcon = () =>(
  <Icon>
    <path d="M3 6h18" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <path d="M10 11v6M14 11v6" />
  </Icon>
)
const UserIcon = () => (
  <Icon>
    <circle cx="12" cy="8" r="4" />
    <path d="M5 21a7 7 0 0 1 14 0" />
  </Icon>
);

const LogOutIcon = () => (
  <Icon>
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <path d="m16 17 5-5-5-5" />
    <path d="M21 12H9" />
  </Icon>
);

function formatFileSize(bytes) {
  if (!bytes) return "0 KB";

  const kilobytes = bytes / 1024;

  if (kilobytes < 1024) {
    return `${Math.round(kilobytes)} KB`;
  }

  return `${(kilobytes / 1024).toFixed(1)} MB`;
}


export default function App({token, onLogout}) {
  const [chatSessionId, setChatSessionId] = useState(null);
  const [chatSessions, setChatSessions] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState("");
  const sessionBootstrapStarted = useRef(false);
  const [creatingSession, setCreatingSession] = useState(false);
  const [deletingSessionId, setDeletingSessionId] = useState(null);
  const [sessionDeleteError, setSessionDeleteError] = useState("");

  const [selectedDocument, setDoc] = useState(null); // { name, hash, url }
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [messages, setMessages] = useState([]);
  const [pending, setPending] = useState(false);
  const [input, setInput] = useState("");
  const [copiedId, setCopiedId] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [documentsError, setDocumentsError] = useState("");
  const [docPaneWidth, setDocPaneWidth] = useState(null);
  const appRef = useRef(null);
  const [deletingHash, setDeletingHash] = useState(null);
  const [deleteError, setDeleteError] = useState("");

  const [accountDeleteOpen, setAccountDeleteOpen] = useState(false);
  const [accountDeletePassword, setAccountDeletePassword] = useState("");
  const [accountDeleteError, setAccountDeleteError] = useState("");
  const [accountDeleteBusy, setAccountDeleteBusy] = useState(false);

  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const previewRequestId = useRef(0);

  const fileInput = useRef(null);
  const endRef = useRef(null);
  const textareaRef = useRef(null);
  const blobUrls = useRef({}); // document_hash -> object URL for PDFs uploaded in this page visit

  const [historyError, setHistoryError] = useState("");
  const [sessionsPanelOpen, setSessionsPanelOpen] = useState(true);

  const canAsk =
    Boolean(chatSessionId) &&
    documents.length > 0 &&
    !documentsLoading;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, pending]);

  // Revoke object URLs only when the whole app unmounts, so switching
  // between documents can reuse them.
  useEffect(() => {
    const urls = blobUrls.current;
    return () => Object.values(urls).forEach((u) => URL.revokeObjectURL(u));
  }, []);


  useEffect(() => {
    if (sessionBootstrapStarted.current) return;
    sessionBootstrapStarted.current = true;

    async function loadOrCreateSession() {
      try {
        const response = await apiFetch(`${API}/sessions`, token);
        if (!response.ok) throw new Error(await readError(response));

        const sessions = await response.json();
        setChatSessions(sessions);

        if (sessions.length > 0) {
          setChatSessionId(sessions[0].id);
        } else {
          const createdResponse = await apiFetch(`${API}/sessions`, token, {
            method: "POST",
          });
          if (!createdResponse.ok) {
            throw new Error(await readError(createdResponse));
          }

          const created = await createdResponse.json();
          setChatSessions([created]);
          setChatSessionId(created.id);
        }
      } catch (err) {
        setSessionsError(err.message);
      } finally {
        setSessionsLoading(false);
      }
    }

    loadOrCreateSession();
  }, [token]);

  useEffect(() => {
    if (!chatSessionId) return;
    loadDocuments();
    loadMessages(chatSessionId);
  }, [chatSessionId]);

  async function uploadFile(file) {
    if (!file) return;

    if (!chatSessionId) {
      setUploadError("Create a chat before uploading a PDF.");
      return;
    }

    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setUploadError("That file isn't a PDF. Choose a .pdf file.");
      return;
    }
    setUploadError("");
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file, file.name);
      const res = await apiFetch(
        `${API}/upload?session_id=${encodeURIComponent(chatSessionId)}`,
        token,
        { method: "POST", body: form }
      );
      if (!res.ok) throw new Error(await readError(res));
      const result = await res.json();
      const url = URL.createObjectURL(file);
      if (blobUrls.current[result.document_hash]) {
        URL.revokeObjectURL(blobUrls.current[result.document_hash]);
      }
      blobUrls.current[result.document_hash] = url;
      previewRequestId.current += 1;
      setPreviewLoading(false);
      setPreviewError("");
      setDoc({ name: file.name, hash: result.document_hash, url });
      await loadDocuments();
    } catch (err) {
      setUploadError(`Could not upload the PDF. ${err.message}`);
    } finally {
      setUploading(false);
    }
  }

  async function deleteSessionDocument(item) {
    if (!window.confirm(`Delete "${item.name}" from this session?`)) return;

    setDeletingHash(item.hash);
    setDeleteError("");
    try {
      const params = new URLSearchParams({
        session_id: chatSessionId,
        document_hash: item.hash,
        filename: item.name,
      });
      const res = await apiFetch(
        `${API}/documents/file/delete?${params}`,
        token,
        { method: "POST" }
      );
      if (!res.ok) throw new Error(await readError(res));

      setDocuments((prev) =>
        prev.filter((document) => !(document.hash === item.hash && document.name === item.name))
      );

      if (selectedDocument?.hash === item.hash && selectedDocument?.name === item.name) {
        setDoc(null);
        setUploadError("");
      }

      if (blobUrls.current[item.hash]) {
        URL.revokeObjectURL(blobUrls.current[item.hash]);
        delete blobUrls.current[item.hash];
      }
    } catch (err) {
      setDeleteError(`Could not delete the document. ${err.message}`);
    } finally {
      setDeletingHash(null);
    }
  }

  async function ask(question, { retryOf } = {}) {
    setMessages((prev) => {
      const base = retryOf ? prev.filter((m) => m.id !== retryOf) : prev;
      return retryOf ? base : [...base, { id: newId(), role: "user", content: question }];
    });
    setPending(true);
    try {
      const res = await apiFetch(`${API}/query`, token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: chatSessionId,
          question,
        }),
      });
      if (!res.ok) throw new Error(await readError(res));
      const { answer } = await res.json();
      setMessages((prev) => [...prev, { id: newId(), role: "assistant", content: answer }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { id: newId(), role: "assistant", content: err.message, error: true, question },
      ]);
    } finally {
      setPending(false);
    }
  }

  function submit() {
    const question = input.trim();
    if (!question || pending || !canAsk) return;
    setInput("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    ask(question);
  }

  function onKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  }

  function onInput(e) {
    setInput(e.target.value);
    e.target.style.height = "auto";
    e.target.style.height = Math.min(e.target.scrollHeight, 180) + "px";
  }

  async function copy(m) {
    try {
      await navigator.clipboard.writeText(m.content);
      setCopiedId(m.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      /* clipboard unavailable */
    }
  }

  async function loadDocuments() {
    setDocumentsLoading(true);
    setDocumentsError("");
    try {
      const res = await apiFetch(
        `${API}/documents?session_id=${encodeURIComponent(chatSessionId)}`,
        token
      );
      if (!res.ok) throw new Error(await readError(res));
      const data = await res.json();
      // Accept either [...] or { documents: [...] } and a few common field names.
      const list = Array.isArray(data) ? data : data.documents ?? [];
      setDocuments(
        list.map((d) => ({
          hash: d.document_hash ?? d.hash,
          name: d.filename ?? d.name ?? "Untitled.pdf",
          size: d.size ?? d.file_size,
        }))
      );
    } catch (err) {
      setDocumentsError(`Could not load documents. ${err.message}`);
    } finally {
      setDocumentsLoading(false);
    }
  }

  async function selectDocument(item) {
    if (pending || selectedDocument?.hash === item.hash) return;

    const requestId = ++previewRequestId.current;
    setPreviewError("");

    const cachedUrl = blobUrls.current[item.hash];
    if (cachedUrl) {
      setPreviewLoading(false);
      setDoc({ name: item.name, hash: item.hash, url: cachedUrl });
      return;
    }

    setPreviewLoading(true);
    setDoc({ name: item.name, hash: item.hash, url: null });

    try {
      const params = new URLSearchParams({
        session_id: chatSessionId,
        document_hash: item.hash,
        filename: item.name,
      });
      const response = await apiFetch(
        `${API}/documents/file?${params}`,
        token
      );
      if (!response.ok) throw new Error(await readError(response));

      const url = URL.createObjectURL(await response.blob());

    
      if (requestId !== previewRequestId.current) {
        URL.revokeObjectURL(url);
        return;
      }

      blobUrls.current[item.hash] = url;
      setDoc({ name: item.name, hash: item.hash, url });
    } catch (err) {
      if (requestId === previewRequestId.current) {
        setPreviewError(err.message || "Could not load the PDF preview.");
      }
    } finally {
      if (requestId === previewRequestId.current) {
        setPreviewLoading(false);
      }
    }
  }

  function resizePanes(e) {
    const app = appRef.current;
    if (!app || !e.currentTarget.hasPointerCapture(e.pointerId)) return;

    const rect = app.getBoundingClientRect();
    const contentWidth = rect.width - 28; 
    const sidebarWidth = sessionsPanelOpen ? 220 : 0;
    const maxDocWidth = contentWidth - sidebarWidth - 10 - 360;

    if (maxDocWidth < 300) return;

    const requestedWidth = rect.right - e.clientX - 14 - 10;
    setDocPaneWidth(Math.min(Math.max(requestedWidth, 300), maxDocWidth));
  }

  async function createChatSession() {
    setSessionsError("");
    setCreatingSession(true);

    try {
      const response = await apiFetch(`${API}/sessions`, token, {
        method: "POST",
      });
      if (!response.ok) throw new Error(await readError(response));

      const created = await response.json();
      setChatSessions((current) => [created, ...current]);
      setChatSessionId(created.id);

      previewRequestId.current += 1;
      setPreviewLoading(false);
      setPreviewError("");

      setDoc(null);
      setDocuments([]);
      setMessages([]);
    } catch (err) {
      setSessionsError(err.message || "Could not create a chat.");
    } finally {
      setCreatingSession(false);
    }
  }

  function selectChatSession(session) {
    if (session.id === chatSessionId) return;

    previewRequestId.current += 1;
    setPreviewLoading(false);
    setPreviewError("");

    setChatSessionId(session.id);
    setDoc(null);
    setDocuments([]);
    setMessages([]);
    setUploadError("");
    setDocumentsError("");
  }



  async function deleteChatSession(session) {
    const date = new Date(session.created_at).toLocaleString();

    if (
      !window.confirm(
        `Delete the chat from ${date}? Its messages and documents will also be deleted.`
      )
    ) {
      return;
    }

    setDeletingSessionId(session.id);
    setSessionDeleteError("");

    try {
      const response = await apiFetch(
        `${API}/sessions/${encodeURIComponent(session.id)}/delete`,
        token,
        { method: "POST" }
      );
      if (!response.ok) throw new Error(await readError(response));

      const remaining = chatSessions.filter((item) => item.id !== session.id);
      setChatSessions(remaining);

      if (session.id === chatSessionId) {
        if (remaining.length > 0) {
          selectChatSession(remaining[0]);
        } else {
            previewRequestId.current += 1;
            setPreviewLoading(false);
            setPreviewError("");
            setChatSessionId(null);
            setDoc(null);
            setDocuments([]);
            setMessages([]);
            setUploadError("");
            setDocumentsError("");
            setHistoryError("");
        }
      }
    } catch (err) {
      setSessionDeleteError(err.message || "Could not delete the chat.");
    } finally {
      setDeletingSessionId(null);
    }
  }


  async function loadMessages(sessionId) {
    setHistoryError("");

    try {
      const response = await apiFetch(
        `${API}/sessions/${encodeURIComponent(sessionId)}/messages`,
        token
      );
      if (!response.ok) throw new Error(await readError(response));

      const savedMessages = await response.json();
      setMessages(
        savedMessages.map((message) => ({
          id: message.id,
          role: message.role,
          content: message.content,
        }))
      );
    } catch (err) {
      setHistoryError(err.message || "Could not load chat messages.");
    }
  }

  async function submitAccountDeletion(event) {
  event.preventDefault();
  setAccountDeleteBusy(true);
  setAccountDeleteError("");

  try {
    const response = await apiFetch(`${API}/auth/delete`, token, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: accountDeletePassword }),
    });

    if (!response.ok) throw new Error(await readError(response));
  } catch (err) {
    setAccountDeleteError(err.message || "Could not delete the account.");
    setAccountDeleteBusy(false);
    return;
  }

  onLogout();
}

  return (
    <div
      className={`app ${sessionsPanelOpen ? "" : "sessions-collapsed"}`}
      ref={appRef}
      style={{
        "--doc-pane-width": docPaneWidth ? `${docPaneWidth}px` : undefined,
      }}
    >
      <aside
        id="chat-sessions"
        className="pane session-sidebar"
        aria-label="Chat sessions"
      >
        <header className="session-sidebar-head">
          <h1>Chats</h1>
          <button
            className="btn"
            type="button"
            onClick={createChatSession}
            disabled={sessionsLoading || creatingSession}
          >
            {creatingSession ? "Creating…" : "New chat"}
          </button>
        </header>

        {sessionsLoading ? (
          <p className="session-state">Loading chats…</p>
        ) : sessionsError ? (
          <p className="session-state is-error" role="alert">{sessionsError}</p>
        ) : (
          <nav className="session-list" aria-label="Your chats">
            {sessionDeleteError && (
              <p className="session-state is-error" role="alert">
                {sessionDeleteError}
              </p>
            )}

            {chatSessions.map((session) => (
              <div
                className={`session-row ${
                  session.id === chatSessionId ? "is-active" : ""
                }`}
                key={session.id}
              >
                <button
                  className="session-item"
                  type="button"
                  onClick={() => selectChatSession(session)}
                  aria-current={session.id === chatSessionId ? "page" : undefined}
                >
                  {new Date(session.created_at).toLocaleDateString(undefined, {
                    dateStyle: "medium",
                  })}
                  <br />
                  {new Date(session.created_at).toLocaleTimeString(undefined, {
                    timeStyle: "short",
                  })}
                </button>

                <button
                  className="session-delete"
                  type="button"
                  onClick={() => deleteChatSession(session)}
                  aria-label={`Delete chat from ${new Date(session.created_at).toLocaleString()}`}
                  title="Delete chat"
                >
                  <TrashBinIcon />
                </button>
              </div>
            ))}
          </nav>
        )}
        <footer className="account-footer">
          <details className="account-menu">
            <summary className="account-trigger">
              <span className="account-avatar"><UserIcon /></span>
              <span>Account</span>
              <span className="account-menu-chevron"><ChevronIcon /></span>
            </summary>

            <div className="account-menu-popover">
              <button
                className="account-menu-item"
                type="button"
                onClick={onLogout}
              >
                <LogOutIcon /> Log out
              </button>

              <div className="account-menu-divider" />

              <button
                className="account-menu-item is-danger"
                type="button"
                onClick={() => {
                  setAccountDeletePassword("");
                  setAccountDeleteError("");
                  setAccountDeleteOpen(true);
                }}
              >
                <TrashBinIcon /> Delete
              </button>
            </div>
          </details>
        </footer>
      </aside>

      <button
        className="sessions-toggle"
        type="button"
        onClick={() => setSessionsPanelOpen((open) => !open)}
        aria-label={
          sessionsPanelOpen ? "Hide chat sessions" : "Show chat sessions"
        }
        aria-expanded={sessionsPanelOpen}
        aria-controls="chat-sessions"
        title={sessionsPanelOpen ? "Hide chat sessions" : "Show chat sessions"}
      >
        <ChevronIcon />
      </button>

      <section className="pane chat-pane" aria-label="Conversation">
        <div className="chat-scroll" role="log" aria-live="polite">
          {!sessionsLoading &&
            !sessionsError &&
            chatSessions.length === 0 && (
              <div className="empty">
                <p>No chats yet. Create a chat to upload PDFs and ask questions.</p>
                <button
                  className="btn"
                  type="button"
                  onClick={createChatSession}
                  disabled={creatingSession}
                >
                  {creatingSession ? "Creating…" : "Create a chat"}
                </button>
              </div>
            )}

          {chatSessionId && documents.length === 0 && (
            <p className="empty">Upload a PDF, then ask questions about it here.</p>
          )}

          {chatSessionId && documents.length > 0 && messages.length === 0 && (
            <p className="empty">Ask a question about any PDF in this chat.</p>
          )}
          {historyError && <p className="error" role="alert">{historyError}</p>}

          {messages.map((m) => (
            <article key={m.id} className={`msg ${m.role} ${m.error ? "failed" : ""}`}>
              {m.role === "user" && <p>{m.content}</p>}
              {m.role === "system" && <p>{m.content}</p>}
              {m.role === "assistant" && (
                <>
                  <span className="avatar"><SparkIcon /></span>
                  <div className="msg-body">
                    {m.error ? <p>{m.content}</p> : <ReactMarkdown
                                                      remarkPlugins={[remarkMath]}
                                                      rehypePlugins={[rehypeKatex]}
                                                    >
                                                      {m.content}
                                                    </ReactMarkdown>}
                    <div className="msg-actions">
                      {m.error ? (
                        <button className="link-btn" onClick={() => ask(m.question, { retryOf: m.id })}>
                          Try again
                        </button>
                      ) : (
                        <button className="link-btn" onClick={() => copy(m)}>
                          {copiedId === m.id ? "Copied" : "Copy"}
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </article>
          ))}

          {pending && (
            <div className="msg assistant" aria-label="Assistant is thinking">
              <span className="avatar"><SparkIcon /></span>
              <span className="dots"><i /><i /><i /></span>
            </div>
          )}
          <div ref={endRef} />
        </div>

        <div className="composer">
          <div className="composer-row">
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={onInput}
              onKeyDown={onKeyDown}
              placeholder={canAsk ? "Ask a question about the PDFs in this chat" : "Upload a PDF to start"}
              disabled={!canAsk}
              aria-label="Your question"
            />
            <button
              className="btn send"
              onClick={submit}
              disabled={!canAsk || pending || !input.trim()}
              aria-label="Ask"
              title="Ask"
            >
              <SendIcon />
            </button>
          </div>
        </div>
      </section>

      <div
        className="pane-resizer"
        title="Change the width of the panes"
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={resizePanes}
      />

      <section className="pane doc-pane" aria-label="Document">
        <header className="pane-head">
          <div className="brand">
            <span className="brand-mark"><FileIcon /></span>
            <h1>PDF Assistant</h1>
          </div>
          <button
            className="link-btn"
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={!chatSessionId || uploading}
          >
            <UploadIcon />
            Add document to session
          </button>
        </header>
        
        <details className="document-library">
          <summary className="document-library-head">
            <span className="document-library-title">
              <span className="section-label">Session documents</span>
              <span className="document-count">{documents.length}</span>
            </span>
            <span className="document-library-current" title={selectedDocument?.name ?? ""}>
              {selectedDocument?.name ?? "No document selected"}
            </span>
            <span className="document-library-chevron"><ChevronIcon /></span>
          </summary>

          {deleteError && (
            <p className="library-state is-error" role="alert">{deleteError}</p>
          )}

          {documentsError ? (
            <p className="library-state is-error">{documentsError}</p>
          ) : documentsLoading && documents.length === 0 ? (
            <p className="library-state">Loading documents…</p>
          ) : documents.length === 0 ? (
            <p className="library-state">No PDFs uploaded in this session.</p>
          ) : (
            <div className="document-list">
              {documents.map((item) => {
                const active = selectedDocument?.hash === item.hash;
                return (
                  <div
                    className="document-card-row"
                    key={`${item.hash}-${item.name}`}
                  >
                    <button
                      type="button"
                      className={`document-card ${active ? "is-active" : ""}`}
                      onClick={() => selectDocument(item)}
                      aria-pressed={active}
                    >
                      <span className="document-card-icon"><FileIcon /></span>
                      <span className="document-card-info">
                        <span className="document-card-name" title={item.name}>
                          {item.name}
                        </span>
                        {item.size ? (
                          <span className="document-card-meta">
                            {formatFileSize(item.size)}
                          </span>
                        ) : null}
                      </span>
                    </button>

                    <button
                      type="button"
                      className="document-delete"
                      onClick={() => deleteSessionDocument(item)}
                      disabled={deletingHash !== null}
                      aria-label={
                        deletingHash === item.hash
                          ? `Deleting ${item.name}`
                          : `Delete ${item.name}`
                      }
                      title={`Delete ${item.name}`}
                    >
                      {deletingHash === item.hash ? "Deleting…" : <TrashBinIcon />}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </details>

        <input
            ref={fileInput}
            type="file"
            accept="application/pdf,.pdf"
            hidden
            onChange={(e) => {
              uploadFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        {uploading && selectedDocument && (
          <div className="upload-status" role="status" aria-live="polite">
            <span className="spinner" aria-hidden="true" />
            <span>Processing your PDF…</span>
          </div>
        )}

        {selectedDocument ? (
          selectedDocument.url ? (
            <iframe
              className="viewer"
              src={selectedDocument.url}
              title={selectedDocument.name}
            />
          ) : (
            <div className="viewer viewer-empty" role={previewError ? "alert" : undefined}>
              {previewLoading
                ? <p>Loading PDF preview…</p>
                : <p>{previewError || "Preview is unavailable."}</p>}
            </div>
          )
        ) : (
          <div
            className={`dropzone ${dragging ? "is-dragging" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              if (chatSessionId && !uploading) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              if (chatSessionId && !uploading) {
                uploadFile(e.dataTransfer.files?.[0]);
              }
            }}
          >
            {!chatSessionId ? (
              <>
                <p className="dz-title">No active chat</p>
                <p className="dz-sub">Create a chat before uploading a PDF.</p>
              </>
            ) : uploading ? (
              <>
                <span className="spinner" aria-hidden="true" />
                <p className="dz-title">Processing your PDF…</p>
                <p className="dz-sub">Large files can take a minute.</p>
              </>
            ) : (
              <>
                <span className="dz-icon"><UploadIcon /></span>
                <p className="dz-title">Drop a PDF here</p>
                <p className="dz-sub">or</p>
                <button
                  className="btn"
                  type="button"
                  disabled={!chatSessionId || uploading}
                  onClick={() => fileInput.current?.click()}
                >
                  Choose a file
                </button>
              </>
            )}
            {uploadError && <p className="error" role="alert">{uploadError}</p>}
          </div>
        )}
      </section>
      
        {accountDeleteOpen && (
          <div className="account-dialog-backdrop">
            <form
              className="account-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="account-delete-title"
              onSubmit={submitAccountDeletion}
            >
              <h2 id="account-delete-title">Delete your account?</h2>
              <p>This permanently deletes your account, chats, and uploaded documents.</p>

              <label htmlFor="account-delete-password">Confirm your password</label>
              <input
                id="account-delete-password"
                type="password"
                autoComplete="current-password"
                required
                value={accountDeletePassword}
                onChange={(event) => setAccountDeletePassword(event.target.value)}
              />

              {accountDeleteError && (
                <p className="error" role="alert">{accountDeleteError}</p>
              )}

              <div className="account-dialog-actions">
                <button
                  className="link-btn"
                  type="button"
                  disabled={accountDeleteBusy}
                  onClick={() => setAccountDeleteOpen(false)}
                >
                  Cancel
                </button>
                <button
                  className="btn account-delete-confirm"
                  type="submit"
                  disabled={accountDeleteBusy || !accountDeletePassword}
                >
                  {accountDeleteBusy ? "Deleting…" : "Delete account"}
                </button>
              </div>
            </form>
          </div>
        )}



    </div>
  );
}