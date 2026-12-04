import React, { useState, useRef, useEffect, useCallback } from "react";
import { API_BASE_URL } from "../../config/api";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import "./MiniAI.css";

function classifyBlueBotError(err, endpointUrl) {
  if (!API_BASE_URL || !/^https?:\/\//i.test(API_BASE_URL)) {
    return {
      text: "⚠️ **Configuration Error:** The backend API URL is not configured properly (`REACT_APP_API_URL`). Please configure your backend URL and reload the page.",
      thinking: "Missing or invalid API_BASE_URL configuration prevented contacting the BlueBot endpoint.",
    };
  }

  if (err?.isInvalidResponse) {
    return {
      text: `⚠️ **Invalid API Response:** The endpoint (${endpointUrl}) did not return a valid BlueBot JSON reply.\n\nMake sure the Express backend is handling \`/ai/chat\` routes instead of serving static HTML.`,
      thinking: `Invalid API response received from ${endpointUrl}. Missing expected 'reply' string or received HTML.`,
    };
  }

  if (err?.code === "ECONNABORTED" || /timeout/i.test(err?.message || "")) {
    return {
      text: "⏱️ **Request Timed Out:** The BlueBot backend took too long to respond (over 10 seconds).\n\nIf the backend just woke up, tap **Retry** below to resend your message.",
      thinking: `Axios timeout after 10000ms calling ${endpointUrl}.`,
    };
  }

  const status = err?.response?.status;
  const serverErrMsg =
    typeof err?.response?.data?.error === "string"
      ? err.response.data.error
      : typeof err?.response?.data?.message === "string"
      ? err.response.data.message
      : null;

  if (status === 401 || status === 403) {
    return {
      text: `🔒 **Unauthorized (${status}):** ${serverErrMsg || "Your request is not authorized to access BlueBot AI. Please sign in and try again."}`,
      thinking: `Backend rejected request with HTTP ${status}.`,
    };
  }

  if (status === 404 || status === 405 || status === 501) {
    return {
      text: `🔧 **BlueBot Endpoint Not Available (${status}):** Could not find \`POST /ai/chat\` at ${endpointUrl}.\n\nEnsure your Express server is updated or \`REACT_APP_API_URL\` points to the live API server.`,
      thinking: `HTTP ${status} from ${endpointUrl} indicates missing backend route or static-only host.`,
    };
  }

  if (status === 503) {
    return {
      text: `🚧 **AI Service Temporarily Unavailable (503):** ${serverErrMsg || "The backend database or AI service is warming up. Please tap Retry in a moment."}`,
      thinking: `Backend responded HTTP 503 Service Unavailable.`,
    };
  }

  if (status >= 500) {
    return {
      text: `🛠️ **Backend Server Error (${status}):** ${serverErrMsg || "The server encountered an internal error while processing your message. Please try again."}`,
      thinking: `HTTP ${status} error returned by ${endpointUrl}.`,
    };
  }

  if (status >= 400) {
    return {
      text: `⚠️ **Request Error (${status}):** ${serverErrMsg || "The backend could not process that message format."}`,
      thinking: `Client request rejected with HTTP ${status}.`,
    };
  }

  const hostHint =
    typeof window !== "undefined" && window.location.hostname === "localhost"
      ? "Run `cd code/server && npm start` (Port 8080) and verify MongoDB is accessible."
      : `Verify the backend at ${API_BASE_URL} is running, reachable over your network, and allows CORS.`;

  return {
    text: `🔌 **Server Is Not Reachable:** Could not connect to BlueBot backend at \`${endpointUrl}\`.\n\n💡 **How to fix:** ${hostHint}`,
    thinking: `Network connection failure (${err?.code || "ERR_NETWORK"}) contacting ${endpointUrl}.`,
  };
}

function MiniAI() {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [connectionOk, setConnectionOk] = useState(true);
  const [openThinking, setOpenThinking] = useState({});

  const initialGreeting = {
    sender: "ai",
    text: "👋 Hi! I am **BlueBot AI**, your smart Bus Booking & Support Assistant.\n\nI can help you **find buses**, **check PNR status**, explain **pink & blue seats**, show **payment methods**, or troubleshoot **booking issues**!\n\nTry asking me anything below!",
    thinking: "Initialized BlueBot AI assistant. Ready to answer passenger queries and solve booking issues.",
  };

  const [messages, setMessages] = useState([initialGreeting]);

  const messagesEndRef = useRef(null);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const navigate = useNavigate();

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages, loading, isOpen]);

  const handleSend = useCallback(async (textToSend) => {
    if (loading) return;
    const query = (textToSend !== undefined ? textToSend : input).trim();
    if (!query) return;

    const endpointUrl = `${API_BASE_URL}/ai/chat`;

    const history = messagesRef.current
      .filter((m) => !m.isError)
      .slice(-6)
      .map((m) => ({ sender: m.sender, text: m.text }));

    const userMsg = { sender: "user", text: query };
    setMessages((prev) => [...prev, userMsg]);
    if (textToSend === undefined) {
      setInput("");
    }
    setLoading(true);

    try {
      if (!API_BASE_URL || !/^https?:\/\//i.test(API_BASE_URL)) {
        throw new Error("Missing or invalid API_BASE_URL");
      }

      const res = await axios.post(
        endpointUrl,
        { message: query, history },
        {
          timeout: 10000,
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
        }
      );

      const contentType = String(res.headers?.["content-type"] || "").toLowerCase();
      if (
        contentType.includes("text/html") ||
        !res.data ||
        typeof res.data.reply !== "string" ||
        !res.data.reply.trim()
      ) {
        const invalidErr = new Error("Invalid non-JSON response from BlueBot API");
        invalidErr.isInvalidResponse = true;
        throw invalidErr;
      }

      const aiReply = res.data.reply;
      const thinkingText =
        res.data.thinking || "Processed your request via live BlueBot AI backend.";

      setConnectionOk(true);
      setMessages((prev) => [
        ...prev,
        { sender: "ai", text: aiReply, thinking: thinkingText },
      ]);
    } catch (err) {
      setConnectionOk(false);
      const classified = classifyBlueBotError(err, endpointUrl);
      setMessages((prev) => [
        ...prev,
        {
          sender: "ai",
          isError: true,
          retryQuery: query,
          text: classified.text,
          thinking: classified.thinking,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }, [input, loading]);

  useEffect(() => {
    const handleOpenBlueBot = (e) => {
      setIsOpen(true);
      if (e.detail?.initialQuery) {
        handleSend(e.detail.initialQuery);
      }
    };
    window.addEventListener("open-bluebot", handleOpenBlueBot);
    return () => window.removeEventListener("open-bluebot", handleOpenBlueBot);
  }, [handleSend]);

  const toggleThinking = (index) => {
    setOpenThinking((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  };

  const handleClearChat = () => {
    setMessages([initialGreeting]);
    setOpenThinking({});
    setConnectionOk(true);
  };

  const handleKeyPress = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Render markdown with bold (**text**), links [text](url), and linebreaks
  const renderMessageText = (text) => {
    const linkRegex = /\[(.*?)\]\((.*?)\)/g;
    const parts = [];
    let lastIndex = 0;
    let match;

    while ((match = linkRegex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parts.push(text.substring(lastIndex, match.index));
      }
      const label = match[1];
      const url = match[2];
      parts.push(
        <button
          key={match.index}
          onClick={() => {
            setIsOpen(false);
            navigate(url);
          }}
          style={{
            background: "linear-gradient(135deg, #1446a0 0%, #0d2f6c 100%)",
            color: "#fff",
            border: "none",
            borderRadius: "6px",
            padding: "5px 12px",
            fontSize: "12.5px",
            fontWeight: "700",
            cursor: "pointer",
            margin: "6px 0",
            display: "inline-flex",
            alignItems: "center",
            gap: "5px",
            boxShadow: "0 2px 6px rgba(20, 70, 160, 0.25)",
          }}
        >
          {label} ➔
        </button>
      );
      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < text.length) {
      parts.push(text.substring(lastIndex));
    }

    return (
      <div style={{ whiteSpace: "pre-wrap", lineHeight: "1.55" }}>
        {parts.map((p, i) => {
          if (typeof p === "string") {
            const boldParts = p.split(/(\*\*.*?\*\*)/g);
            return (
              <span key={i}>
                {boldParts.map((bp, bi) => {
                  if (bp.startsWith("**") && bp.endsWith("**")) {
                    return <strong key={bi}>{bp.slice(2, -2)}</strong>;
                  }
                  return bp;
                })}
              </span>
            );
          }
          return p;
        })}
      </div>
    );
  };

  return (
    <>
      {/* Floating AI Trigger Button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="bluebot-trigger"
          onMouseEnter={(e) => (e.currentTarget.style.transform = "scale(1.05)")}
          onMouseLeave={(e) => (e.currentTarget.style.transform = "scale(1)")}
          title="Ask BlueBot AI Assistant"
        >
          <span style={{ fontSize: "20px" }}>🤖</span>
          <span>Ask BlueBot AI</span>
          <span
            style={{
              width: "8px",
              height: "8px",
              borderRadius: "50%",
              backgroundColor: "#22c55e",
              boxShadow: "0 0 8px #22c55e",
              display: "inline-block",
            }}
          />
        </button>
      )}

      {/* Modern AI Chat Window */}
      {isOpen && (
        <div
          className={`chat-window-anim bluebot-window ${isExpanded ? "expanded" : ""}`}
        >
          {/* Header */}
          <div
            style={{
              background: "linear-gradient(135deg, #1446A0 0%, #0d2f6c 100%)",
              color: "#ffffff",
              padding: "12px 16px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <div
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "50%",
                  backgroundColor: "rgba(255,255,255,0.2)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "19px",
                }}
              >
                🤖
              </div>
              <div>
                <h6 style={{ margin: 0, fontWeight: "800", fontSize: "15px" }}>BlueBot AI</h6>
                <small style={{ color: connectionOk ? "#86efac" : "#fca5a5", fontSize: "11px", fontWeight: "600" }}>
                  {connectionOk ? "● Live Travel & Support Assistant" : "● Backend Connection Issue"}
                </small>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              {/* Clear chat button */}
              <button
                onClick={handleClearChat}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#ffffff",
                  fontSize: "14px",
                  cursor: "pointer",
                  padding: "4px",
                  opacity: 0.8,
                }}
                title="Clear Chat History"
              >
                🗑️
              </button>

              {/* Expand / Shrink Toggle */}
              <button
                className="bluebot-expand-btn"
                onClick={() => setIsExpanded(!isExpanded)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#ffffff",
                  fontSize: "14px",
                  cursor: "pointer",
                  padding: "4px",
                  opacity: 0.8,
                }}
                title={isExpanded ? "Collapse Width" : "Expand Width"}
              >
                {isExpanded ? "⤢" : "⤡"}
              </button>

              {/* Close Button */}
              <button
                onClick={() => setIsOpen(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#ffffff",
                  fontSize: "18px",
                  cursor: "pointer",
                  padding: "0 4px",
                  lineHeight: "1",
                  opacity: 0.85,
                }}
                title="Close Chat"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Quick Suggestion Chips */}
          <div
            style={{
              backgroundColor: "#f8fafc",
              padding: "8px 10px",
              display: "flex",
              gap: "6px",
              overflowX: "auto",
              borderBottom: "1px solid #edf2f7",
            }}
          >
            {[
              "👥 Book 2 tickets (Male & Female)",
              "🌸 Pink vs Blue seats",
              "🎟️ Check PNR Status",
              "💳 Payment options",
              "🚌 Mumbai to Pune",
              "💰 Cheapest buses",
              "🎫 How to book",
              "📋 Refund policy",
              "💻 Run commands",
            ].map((chip, idx) => (
              <button
                key={idx}
                className="suggestion-chip"
                onClick={() => handleSend(chip.replace(/^[^\w\s]+/, "").trim())}
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Message Area */}
          <div
            style={{
              flex: 1,
              padding: "12px",
              overflowY: "auto",
              backgroundColor: "#f8fafc",
              display: "flex",
              flexDirection: "column",
              gap: "10px",
            }}
          >
            {messages.map((m, i) => (
              <div
                key={i}
                style={{
                  alignSelf: m.sender === "user" ? "flex-end" : "flex-start",
                  maxWidth: "90%",
                  backgroundColor:
                    m.sender === "user"
                      ? "#1446A0"
                      : m.isError
                      ? "#fef2f2"
                      : "#ffffff",
                  color:
                    m.sender === "user"
                      ? "#ffffff"
                      : m.isError
                      ? "#7f1d1d"
                      : "#1e293b",
                  padding: "10px 14px",
                  borderRadius:
                    m.sender === "user" ? "14px 14px 2px 14px" : "14px 14px 14px 2px",
                  fontSize: "13px",
                  boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
                  border:
                    m.sender === "user"
                      ? "none"
                      : m.isError
                      ? "1px solid #fecaca"
                      : "1px solid #e2e8f0",
                }}
              >
                {/* Expandable Thinking Process Badge */}
                {m.sender === "ai" && m.thinking && (
                  <div className="thinking-accordion">
                    <div
                      className="thinking-toggle"
                      onClick={() => toggleThinking(i)}
                      title="Click to view or hide AI thinking process"
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                        <span>🧠</span>
                        <span>Thought Process</span>
                      </div>
                      <span style={{ fontSize: "10px" }}>{openThinking[i] ? "▲" : "▼"}</span>
                    </div>
                    {openThinking[i] && (
                      <div className="thinking-body">
                        {m.thinking}
                      </div>
                    )}
                  </div>
                )}

                {renderMessageText(m.text)}

                {m.isError && m.retryQuery && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleSend(m.retryQuery)}
                    style={{
                      marginTop: "8px",
                      background: "#dc2626",
                      color: "#ffffff",
                      border: "none",
                      borderRadius: "6px",
                      padding: "4px 10px",
                      fontSize: "12px",
                      fontWeight: "700",
                      cursor: loading ? "not-allowed" : "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                    }}
                  >
                    ↻ Retry
                  </button>
                )}
              </div>
            ))}

            {/* Animated Thinking State */}
            {loading && (
              <div className="ai-thinking-card">
                <div className="ai-thinking-header">
                  <span className="brain-icon-pulse">🧠</span>
                  <span>BlueBot is analyzing & thinking...</span>
                </div>
                <div className="ai-dots-row">
                  <span className="ai-dot" />
                  <span className="ai-dot" />
                  <span className="ai-dot" />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Bar */}
          <div
            style={{
              padding: "10px 12px",
              borderTop: "1px solid #e2e8f0",
              backgroundColor: "#ffffff",
              display: "flex",
              gap: "8px",
              alignItems: "center",
            }}
          >
            <input
              type="text"
              placeholder="Ask anything (e.g. 'Check PNR', 'Mumbai to Pune', 'Pink seats')..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyPress}
              disabled={loading}
              style={{
                flex: 1,
                padding: "9px 14px",
                borderRadius: "20px",
                border: "1.5px solid #cbd5e1",
                outline: "none",
                fontSize: "13px",
                transition: "border-color 0.2s",
              }}
              onFocus={(e) => (e.target.style.borderColor = "#1446A0")}
              onBlur={(e) => (e.target.style.borderColor = "#cbd5e1")}
            />
            <button
              onClick={() => handleSend()}
              disabled={loading || !input.trim()}
              style={{
                background: input.trim()
                  ? "linear-gradient(135deg, #1446A0 0%, #0d2f6c 100%)"
                  : "#cbd5e1",
                color: "#ffffff",
                border: "none",
                borderRadius: "50%",
                width: "38px",
                height: "38px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: input.trim() && !loading ? "pointer" : "not-allowed",
                transition: "all 0.2s ease",
                fontSize: "14px",
                fontWeight: "bold",
                flexShrink: 0,
              }}
            >
              ➔
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export default MiniAI;
