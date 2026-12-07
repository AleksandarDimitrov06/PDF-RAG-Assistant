import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";


const API = "/api"; // proxied to FastAPI by vite.config.js

// Persisted so a page refresh keeps the same session.
// (Your Streamlit code used a fixed "test_session_id"; swap it in here if you need that.)
function getSessionId() {
  // try {
  //   let id = localStorage.getItem("rag_session_id");
  //   if (!id) {
  //     id = crypto.randomUUID();
  //     localStorage.setItem("rag_session_id", id);
  //   }
  //   return id;
  // } catch {
  //   return crypto.randomUUID();
  // }
  return "test_session_id";
}

async function readError(res) {
  try {
    const body = await res.json();
    if (typeof body.detail === "string") return body.detail;
  } catch {
    /* not JSON */
  }
  return `Request failed (${res.status}).`;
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
const SwapIcon = () => (
  <Icon>
    <path d="M3 12a9 9 0 0 1 15-6.7L21 8" />
    <path d="M21 3v5h-5" />
    <path d="M21 12a9 9 0 0 1-15 6.7L3 16" />
    <path d="M3 21v-5h5" />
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
const CheckIcon = () => (
  <Icon>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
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

function formatFileSize(bytes) {
  if (!bytes) return "0 KB";

  const kilobytes = bytes / 1024;

  if (kilobytes < 1024) {
    return `${Math.round(kilobytes)} KB`;
  }

  return `${(kilobytes / 1024).toFixed(1)} MB`;
}


export default function App() {
  const [sessionId] = useState(getSessionId);
  const [doc, setDoc] = useState(null); // { name, hash, url }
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

  const fileInput = useRef(null);
  const endRef = useRef(null);
  const textareaRef = useRef(null);
  const blobUrls = useRef({}); // document_hash -> object URL for PDFs uploaded in this page visit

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
    loadDocuments();
  }, [sessionId]);

  async function uploadFile(file) {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setUploadError("That file isn't a PDF. Choose a .pdf file.");
      return;
    }
    setUploadError("");
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file, file.name);
      const res = await fetch(
        `${API}/upload?session_id=${encodeURIComponent(sessionId)}`,
        { method: "POST", body: form }
      );
      if (!res.ok) throw new Error(await readError(res));
      const result = await res.json();
      const url = URL.createObjectURL(file);
      if (blobUrls.current[result.document_hash]) {
        URL.revokeObjectURL(blobUrls.current[result.document_hash]);
      }
      blobUrls.current[result.document_hash] = url;
      setDoc({ name: file.name, hash: result.document_hash, url });
      setMessages([
        {
          id: newId(),
          role: "system",
          content: result.message || "Document ready.",
        },
      ]);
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
        session_id: sessionId,
        document_hash: item.hash,
        filename: item.name,
      });
      const res = await fetch(`${API}/documents/file/delete?${params}`, {
        method: "POST",
      });
      if (!res.ok) throw new Error(await readError(res));

      setDocuments((prev) =>
        prev.filter((document) => !(document.hash === item.hash && document.name === item.name))
      );

      if (doc?.hash === item.hash && doc?.name === item.name) {
        replaceDocument();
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
      const res = await fetch(`${API}/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: sessionId,
          document_hash: doc.hash,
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
    if (!question || pending || !doc) return;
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

  function replaceDocument() {
    setDoc(null);
    setMessages([]);
    setUploadError("");
  }

  async function loadDocuments() {
    setDocumentsLoading(true);
    setDocumentsError("");
    try {
      const res = await fetch(
        `${API}/documents?session_id=${encodeURIComponent(sessionId)}`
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

  function selectDocument(item) {
    if (pending || doc?.hash === item.hash) return;
    setUploadError("");

    const previewUrl = blobUrls.current[item.hash] || `${API}/documents/file?session_id=${encodeURIComponent(sessionId)}&document_hash=${encodeURIComponent(item.hash)}&filename=${encodeURIComponent(item.name)}`;

    setDoc({ name: item.name, hash: item.hash, url: previewUrl });
    setMessages([
      { id: newId(), role: "system", content: `Now asking about ${item.name}.` },
    ]);
  }

  function resizePanes(e) {
    const app = appRef.current;
    if (!app || !e.currentTarget.hasPointerCapture(e.pointerId)) return;

    const rect = app.getBoundingClientRect();
    const contentWidth = rect.width - 28; // .app има padding 14px от двете страни
    const maxDocWidth = contentWidth - 10 - 360; // разделител 10px, чат минимум 360px

    if (maxDocWidth < 300) return;

    const requestedWidth = e.clientX - rect.left - 14;
    setDocPaneWidth(Math.min(Math.max(requestedWidth, 300), maxDocWidth));
  }

  return (
    <div 
      className="app"
      ref={appRef}
      style={{
        "--doc-pane-width": docPaneWidth ? `${docPaneWidth}px` : undefined,
      }}
    >
      <section className="pane doc-pane" aria-label="Document">
        <header className="pane-head">
          <div className="brand">
            <span className="brand-mark"><FileIcon /></span>
            <h1>PDF Assistant</h1>
          </div>
          {doc && (
            <button className="link-btn" onClick={replaceDocument}>
              <SwapIcon />
              Replace PDF
            </button>
          )}
        </header>
        
        <details className="document-library">
          <summary className="document-library-head">
            <span className="document-library-title">
              <span className="section-label">Session documents</span>
              <span className="document-count">{documents.length}</span>
            </span>
            <span className="document-library-current" title={doc?.name ?? ""}>
              {doc?.name ?? "No document selected"}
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
                const active = doc?.hash === item.hash;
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
                      {active && (
                        <span className="document-card-check"><CheckIcon /></span>
                      )}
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

        {doc ? (
          <>
            {doc.url ? (
              <iframe className="viewer" src={doc.url} title={doc.name} />
            ) : (
              <div className="viewer viewer-empty">
                <p>Preview isn't available for documents from an earlier visit.</p>
                <p>You can still ask questions about it.</p>
              </div>
            )}
          </>
        ) : (
          <div
            className={`dropzone ${dragging ? "is-dragging" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              uploadFile(e.dataTransfer.files?.[0]);
            }}
          >
            {uploading ? (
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
                <button className="btn" onClick={() => fileInput.current?.click()}>
                  Choose a file
                </button>
              </>
            )}
            {uploadError && <p className="error" role="alert">{uploadError}</p>}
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
          </div>
        )}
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

      <section className="pane chat-pane" aria-label="Conversation">
        <div className="chat-scroll" role="log" aria-live="polite">
          {!doc && (
            <p className="empty">Upload a PDF, then ask questions about it here.</p>
          )}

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
          {messages.length > 1 && (
            <button className="link-btn clear" onClick={() => setMessages(messages.slice(0, 1))}>
              Clear chat
            </button>
          )}
          <div className="composer-row">
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={onInput}
              onKeyDown={onKeyDown}
              placeholder={doc ? "Ask a question about the PDF" : "Upload a PDF to start"}
              disabled={!doc}
              aria-label="Your question"
            />
            <button
              className="btn send"
              onClick={submit}
              disabled={!doc || pending || !input.trim()}
              aria-label="Ask"
              title="Ask"
            >
              <SendIcon />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}