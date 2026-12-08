import { useState, useEffect, useRef } from 'react';
import {
  Paperclip,
  Mic,
  MicOff,
  ArrowUp,
  Square,
  ArrowRight,
  Copy,
  Check,
  Bookmark,
  X,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import MarkdownContent from '../Components/MarkdownContent';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  API_URL,
  SUPPORTED_LANGUAGES,
  getAuthHeaders,
  getPreferences,
  readFileSnippet,
  saveReportToLocal,
} from '../utils/api';

const SUGGESTED_PROMPTS = [
  'Review a non-disclosure agreement for unusual indemnity or non-compete terms',
  'Explain standard residential lease notice requirements before termination',
  'Summarize key obligations, deadlines, and termination clauses in a contract',
  'Draft clear questions to ask legal counsel before signing a consulting agreement',
];

function ChatWorkspace() {
  const {
    activeConversationId,
    setActiveConversationId,
    setGuestUsage,
    refreshConversations,
  } = useWorkspace();

  const [messages, setMessages] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [input, setInput] = useState('');
  const [language, setLanguage] = useState(() => getPreferences().defaultLang || 'en');
  const [attachment, setAttachment] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [error, setError] = useState('');
  const [copiedIdx, setCopiedIdx] = useState(null);
  const [savedIdx, setSavedIdx] = useState(null);

  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);
  const scrollRef = useRef(null);
  const abortRef = useRef(null);
  const recognitionRef = useRef(null);
  const skipNextFetchRef = useRef(false);

  const [prevConvId, setPrevConvId] = useState(activeConversationId);
  if (activeConversationId !== prevConvId) {
    setPrevConvId(activeConversationId);
    if (!activeConversationId) {
      setMessages([]);
      setError('');
    }
  }

  // Load messages when activeConversationId changes
  useEffect(() => {
    if (!activeConversationId) {
      return;
    }

    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }

    if (String(activeConversationId).startsWith('local_')) {
      Promise.resolve().then(() => {
        try {
          const cached = JSON.parse(
            localStorage.getItem(`leximind_conv_${activeConversationId}`) || '[]'
          );
          setMessages(cached);
        } catch {
          setMessages([]);
        }
      });
      return;
    }

    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        setLoadingHistory(true);
        setError('');
      }
    });

    fetch(`${API_URL}/api/conversations/${activeConversationId}/messages`, {
      headers: getAuthHeaders(),
      credentials: 'include',
    })
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && Array.isArray(data.messages)) {
          setMessages(
            data.messages.map((m) => ({
              role: m.role,
              content: m.content,
            }))
          );
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Unable to load conversation messages.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingHistory(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeConversationId]);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isGenerating]);

  // Cleanup speech recognition on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore
        }
      }
    };
  }, []);

  const adjustTextareaHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  };

  const handleAttachFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');

    const snippet = await readFileSnippet(file);
    let uploadedDocId = null;

    // Upload document metadata to backend if available
    try {
      const formData = new FormData();
      formData.append('document', file);
      const res = await fetch(`${API_URL}/api/documents/upload`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: formData,
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        uploadedDocId = data.documentId;
      }
    } catch {
      // Proceed even if backend upload endpoint is unavailable
    }

    setAttachment({
      name: file.name,
      size: file.size,
      text: snippet,
      documentId: uploadedDocId,
    });
    e.target.value = '';
  };

  const toggleMicrophone = () => {
    if (isRecording) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      setIsRecording(false);
      return;
    }

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError('Voice dictation is not supported in this browser. Use the Transcription workspace to record or upload audio.');
      return;
    }

    setError('');
    const rec = new SpeechRecognition();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = language === 'en' ? 'en-US' : language;

    rec.onresult = (event) => {
      let transcript = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        if (event.results[i].isFinal) {
          transcript += `${event.results[i][0].transcript} `;
        }
      }
      if (transcript.trim()) {
        setInput((prev) => `${prev}${prev ? ' ' : ''}${transcript.trim()}`);
        setTimeout(adjustTextareaHeight, 0);
      }
    };

    rec.onerror = () => {
      setIsRecording(false);
    };

    rec.onend = () => {
      setIsRecording(false);
    };

    recognitionRef.current = rec;
    rec.start();
    setIsRecording(true);
  };

  const sendMessage = async (overrideText) => {
    const rawText = (overrideText ?? input).trim();
    if (!rawText && !attachment) return;
    if (isGenerating) return;

    setError('');
    const displayMessage = attachment
      ? `${rawText || 'Please review the attached document.'}\n\n[Attached: ${attachment.name}]`
      : rawText;

    const promptPayload = attachment?.text
      ? `${rawText || 'Please analyze the attached document.'}\n\n--- Document: ${attachment.name} ---\n${attachment.text}`
      : attachment
      ? `${rawText || 'Please review the attached document.'}\n\n[Attached file: ${attachment.name} (${Math.round(attachment.size / 1024)} KB)]`
      : rawText;

    const userMsg = { role: 'user', content: displayMessage };
    const optimisticMessages = [...messages, userMsg];
    setMessages(optimisticMessages);
    setInput('');
    setAttachment(null);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    setIsGenerating(true);
    const controller = new AbortController();
    abortRef.current = controller;

    const prefs = getPreferences();

    try {
      const res = await fetch(`${API_URL}/api/chat`, {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        signal: controller.signal,
        body: JSON.stringify({
          message: promptPayload,
          conversationId:
            activeConversationId && !String(activeConversationId).startsWith('local_')
              ? activeConversationId
              : undefined,
          language,
          model: prefs.model,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (res.status === 429 || data.limitReached) {
          setGuestUsage({
            used: data.used ?? 20,
            limit: data.limit ?? 20,
            remaining: 0,
          });
          throw new Error(data.error || 'Guest usage limit reached. Sign in to continue.');
        }
        throw new Error(data.error || `Unable to complete request (${res.status}).`);
      }

      const assistantMsg = { role: 'assistant', content: data.response };
      setMessages([...optimisticMessages, assistantMsg]);

      if (data.usage) {
        setGuestUsage(data.usage);
      }

      if (data.conversationId && String(data.conversationId) !== String(activeConversationId)) {
        skipNextFetchRef.current = true;
        setActiveConversationId(data.conversationId);
      }
      refreshConversations();
    } catch (err) {
      if (err.name === 'AbortError') {
        setIsGenerating(false);
        return;
      }
      setError(
        err instanceof TypeError && err.message === 'Failed to fetch'
          ? `Unable to reach the API server at ${API_URL}. Confirm the backend is running and its database is connected.`
          : err.message || 'Unable to connect to the server.'
      );
    } finally {
      setIsGenerating(false);
      abortRef.current = null;
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
    setIsGenerating(false);
  };

  const handleCopy = (content, idx) => {
    navigator.clipboard.writeText(content);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1800);
  };

  const handleSaveResponse = (content, idx) => {
    const prevUser = messages
      .slice(0, idx)
      .reverse()
      .find((m) => m.role === 'user');
    const titleSource = prevUser?.content || 'Legal Research Note';
    saveReportToLocal({
      type: 'summary',
      title: titleSource.slice(0, 48) + (titleSource.length > 48 ? '...' : ''),
      originalText: prevUser?.content || '',
      resultText: content,
    });
    setSavedIdx(idx);
    setTimeout(() => setSavedIdx(null), 2000);
  };

  return (
    <div className="chat-workspace">
      <div className="chat-scroll-area" ref={scrollRef}>
        <div className="chat-column">
          {loadingHistory ? (
            <div className="message-loading-row">
              <Loader2 size={16} className="spin" />
              <span>Loading conversation...</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="chat-empty-state">
              <h1 className="welcome-heading">What can we help you with?</h1>
              <p className="welcome-subtitle">
                Ask a legal research question, examine a contract clause, or attach a document
                to review key obligations and terms.
              </p>

              <div className="suggested-list" role="list" aria-label="Suggested prompts">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    className="suggested-item"
                    onClick={() => {
                      setInput(prompt);
                      textareaRef.current?.focus();
                    }}
                  >
                    <span>{prompt}</span>
                    <ArrowRight size={14} className="suggested-item-arrow" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="messages-thread">
              {messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`message-entry ${msg.role === 'user' ? 'user' : 'assistant'}`}
                >
                  {msg.role === 'user' ? (
                    <div className="message-user-box">{msg.content}</div>
                  ) : (
                    <article className="message-assistant-doc">
                      <div className="message-doc-header">
                        <span className="message-author-label">LexiMind</span>
                        <div className="message-doc-actions">
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => handleCopy(msg.content, idx)}
                          >
                            {copiedIdx === idx ? <Check size={13} /> : <Copy size={13} />}
                            <span>{copiedIdx === idx ? 'Copied' : 'Copy'}</span>
                          </button>
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => handleSaveResponse(msg.content, idx)}
                          >
                            <Bookmark size={13} />
                            <span>{savedIdx === idx ? 'Saved' : 'Save'}</span>
                          </button>
                        </div>
                      </div>
                      <MarkdownContent content={msg.content} />
                    </article>
                  )}
                </div>
              ))}

              {isGenerating && (
                <div className="message-loading-row">
                  <Loader2 size={15} className="spin" />
                  <span>Drafting response...</span>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="notice error" style={{ marginTop: 12 }}>
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>{error}</div>
            </div>
          )}
        </div>
      </div>

      <div className="composer-dock">
        <div className="composer-inner">
          <form
            className="composer-box"
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
          >
            {attachment && (
              <div className="composer-attachment-row">
                <span className="attachment-chip">
                  <Paperclip size={12} />
                  <span>{attachment.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachment(null)}
                    aria-label="Remove attachment"
                  >
                    <X size={13} />
                  </button>
                </span>
              </div>
            )}

            <textarea
              ref={textareaRef}
              className="composer-textarea"
              rows={1}
              placeholder="Ask a legal question, paste a clause, or attach a document..."
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                adjustTextareaHeight();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              aria-label="Message input"
            />

            <div className="composer-toolbar">
              <div className="composer-tools-left">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.md,.csv,.pdf,.doc,.docx"
                  onChange={handleAttachFile}
                  style={{ display: 'none' }}
                />
                <button
                  type="button"
                  className="composer-icon-btn"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach document"
                  aria-label="Attach document"
                >
                  <Paperclip size={15} />
                  <span>Attach</span>
                </button>

                <button
                  type="button"
                  className={`composer-icon-btn ${isRecording ? 'recording' : ''}`}
                  onClick={toggleMicrophone}
                  title={isRecording ? 'Stop dictation' : 'Voice dictation'}
                  aria-label={isRecording ? 'Stop dictation' : 'Voice dictation'}
                >
                  {isRecording ? <MicOff size={15} /> : <Mic size={15} />}
                  <span>{isRecording ? 'Stop' : 'Dictate'}</span>
                </button>
              </div>

              <div className="composer-tools-right">
                <select
                  className="composer-lang-select"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  aria-label="Response language"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.name}
                    </option>
                  ))}
                </select>

                {isGenerating ? (
                  <button
                    type="button"
                    className="btn-stop"
                    onClick={handleStop}
                    aria-label="Stop generation"
                  >
                    <Square size={12} />
                    <span>Stop</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="btn-send"
                    disabled={!input.trim() && !attachment}
                    aria-label="Send message"
                  >
                    <ArrowUp size={15} />
                    <span>Send</span>
                  </button>
                )}
              </div>
            </div>
          </form>

          <p className="composer-disclaimer">
            LexiMind provides general legal information, not professional legal advice.
          </p>
        </div>
      </div>
    </div>
  );
}

export default ChatWorkspace;
