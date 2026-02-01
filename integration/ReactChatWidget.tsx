/**
 * TradersUtopia Chat Widget - React Component (Premium Edition)
 * 
 * Usage:
 *   import { ChatWidget } from './ReactChatWidget';
 *   
 *   <ChatWidget baseUrl="https://chat-api.tradersutopia.com" />
 * 
 * Props:
 *   - baseUrl (required): Your deployed chat service URL (no trailing slash)
 *   - title (optional): Widget header title, defaults to "TradersUtopia Assistant"
 *   - timeout (optional): Request timeout in ms, defaults to 20000
 *   - accent (optional): { gold: string, blue: string } - customize accent colors
 * 
 * UX Features:
 *   - Enter to send, Shift+Enter for newline
 *   - Smart auto-scroll (doesn't fight user scrolling up)
 *   - Retry button on failed messages
 *   - ESC key to close
 *   - Persists open state in localStorage
 */

import React, { useState, useRef, useEffect, useCallback, CSSProperties, KeyboardEvent } from 'react';

interface ChatWidgetProps {
  baseUrl: string;
  title?: string;
  timeout?: number;
  accent?: {
    gold?: string;
    blue?: string;
  };
}

interface Message {
  id: string;
  text: string;
  type: 'user' | 'assistant' | 'error' | 'loading';
  canRetry?: boolean;
}

function generateId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function getConversationId(): string {
  const key = 'tu-chat-conversation-id';
  let id = localStorage.getItem(key);
  if (!id) {
    id = generateId();
    localStorage.setItem(key, id);
  }
  return id;
}

function getPanelState(): boolean {
  try {
    return localStorage.getItem('tu-chat-panel-open') === 'true';
  } catch {
    return false;
  }
}

function setPanelState(open: boolean): void {
  try {
    localStorage.setItem('tu-chat-panel-open', open ? 'true' : 'false');
  } catch {}
}

/**
 * Safe text linkifier for React
 * 
 * Converts plain text to React nodes with clickable links.
 * NO dangerouslySetInnerHTML - all safe React elements.
 * 
 * Features:
 * - URLs → <a href target="_blank">
 * - Emails → <a href="mailto:">
 * - Phone numbers → <a href="tel:">
 * - Strips markdown **bold** and __underline__ markers
 * - Preserves line breaks
 */
function linkifyText(text: string, gold: string): React.ReactNode[] {
  // Step 1: Strip markdown emphasis markers
  const cleaned = text
    .replace(/\*\*([^*]+)\*\*/g, '$1')  // **bold** → bold
    .replace(/__([^_]+)__/g, '$1')       // __underline__ → underline
    .replace(/\*([^*\n]+)\*/g, '$1')     // *italic* → italic
    .replace(/_([^_\n]+)_/g, '$1');      // _underline_ → underline

  // Step 2: Split by newlines to preserve line breaks
  const lines = cleaned.split('\n');
  const result: React.ReactNode[] = [];

  // Link styles
  const linkStyle: CSSProperties = {
    color: gold,
    textDecoration: 'none',
    wordBreak: 'break-word',
    transition: 'all 0.2s ease',
  };

  lines.forEach((line, lineIndex) => {
    if (lineIndex > 0) {
      result.push(<br key={`br-${lineIndex}`} />);
    }

    if (!line) return;

    // Token pattern for URLs, emails, phones
    const tokenPattern = /(https?:\/\/[^\s<>]+|[a-zA-Z0-9][a-zA-Z0-9.-]*\.[a-zA-Z]{2,}\/[^\s<>]*|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}|\+?1?\s*[-.]?\s*\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4})/g;

    let lastIndex = 0;
    let match;
    let tokenIndex = 0;

    while ((match = tokenPattern.exec(line)) !== null) {
      let token = match[0];
      
      // Strip trailing punctuation from URLs (common issue: "Visit https://example.com.")
      if (token.match(/^https?:\/\//i) || token.match(/^[a-zA-Z0-9][a-zA-Z0-9.-]*\.[a-zA-Z]{2,}\//)) {
        const stripped = token.replace(/[.,;:!?\)\]]+$/, '');
        if (stripped !== token) {
          tokenPattern.lastIndex -= (token.length - stripped.length);
          token = stripped;
        }
      }
      
      // Add text before the match
      if (match.index > lastIndex) {
        result.push(line.substring(lastIndex, match.index));
      }

      const key = `link-${lineIndex}-${tokenIndex++}`;

      if (token.match(/^https?:\/\//i)) {
        // Full URL
        result.push(
          <a key={key} href={token} target="_blank" rel="noopener noreferrer" style={linkStyle}>
            {token}
          </a>
        );
      } else if (token.match(/^[a-zA-Z0-9][a-zA-Z0-9.-]*\.[a-zA-Z]{2,}\//)) {
        // Bare domain with path
        result.push(
          <a key={key} href={`https://${token}`} target="_blank" rel="noopener noreferrer" style={linkStyle}>
            {token}
          </a>
        );
      } else if (token.includes('@')) {
        // Email
        result.push(
          <a key={key} href={`mailto:${token}`} style={linkStyle}>
            {token}
          </a>
        );
      } else {
        // Phone number
        let digits = token.replace(/\D/g, '');
        if (digits.length === 10) {
          digits = '1' + digits;
        }
        result.push(
          <a key={key} href={`tel:+${digits}`} style={linkStyle}>
            {token}
          </a>
        );
      }

      lastIndex = tokenPattern.lastIndex;
    }

    // Add remaining text
    if (lastIndex < line.length) {
      result.push(line.substring(lastIndex));
    }
  });

  return result;
}

export function ChatWidget({ 
  baseUrl, 
  title = 'TradersUtopia Assistant',
  timeout = 20000,
  accent = {}
}: ChatWidgetProps) {
  const accentGold = accent.gold || '#F5C84B';
  const accentBlue = accent.blue || '#4B7CFF';
  
  // Welcome message shown on first open
  const welcomeMessage = `Welcome to TradersUtopia Support!

I can help you with:
- Cancel your subscription
- View pricing
- What's included in the membership
- Platform features & schedule
- Track record & results
- Sign in / Sign up help

Use the buttons below or just type your question!`;
  
  const getInitialMessages = (): Message[] => {
    try {
      const welcomeShown = localStorage.getItem('tu-chat-welcome-shown');
      if (!welcomeShown) {
        localStorage.setItem('tu-chat-welcome-shown', 'true');
        return [{ id: generateId(), text: welcomeMessage, type: 'assistant' }];
      }
    } catch {}
    return [];
  };
  
  const [isOpen, setIsOpen] = useState(() => getPanelState());
  const [messages, setMessages] = useState<Message[]>(() => getInitialMessages());
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  
  const messagesRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const conversationIdRef = useRef<string>(getConversationId());
  const lastUserMessageRef = useRef<string>('');
  const abortControllerRef = useRef<AbortController | null>(null);
  const userScrolledRef = useRef<boolean>(false);

  // Check if user is near bottom
  const isNearBottom = useCallback((): boolean => {
    const el = messagesRef.current;
    if (!el) return true;
    const threshold = 100;
    return (el.scrollHeight - el.scrollTop - el.clientHeight) < threshold;
  }, []);

  // Smart scroll to bottom
  const scrollToBottom = useCallback((force: boolean = false) => {
    if (force || isNearBottom()) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isNearBottom]);

  // Track user scroll
  const handleScroll = useCallback(() => {
    userScrolledRef.current = !isNearBottom();
  }, [isNearBottom]);

  // Scroll on new messages (smart)
  useEffect(() => {
    if (!userScrolledRef.current) {
      scrollToBottom();
    }
  }, [messages, scrollToBottom]);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
      scrollToBottom(true);
    }
  }, [isOpen, scrollToBottom]);

  // ESC key handler
  useEffect(() => {
    const handleEsc = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        togglePanel(false);
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isOpen]);

  const togglePanel = useCallback((forceState?: boolean) => {
    const newState = typeof forceState === 'boolean' ? forceState : !isOpen;
    setIsOpen(newState);
    setPanelState(newState);
  }, [isOpen]);

  const addMessage = useCallback((text: string, type: Message['type'], canRetry: boolean = false): string => {
    const id = generateId();
    setMessages(prev => [...prev, { id, text, type, canRetry }]);
    return id;
  }, []);

  const removeMessage = useCallback((id: string) => {
    setMessages(prev => prev.filter(m => m.id !== id));
  }, []);

  const updateMessage = useCallback((id: string, updates: Partial<Message>) => {
    setMessages(prev => prev.map(m => m.id === id ? { ...m, ...updates } : m));
  }, []);

  // Core send logic
  const doSendMessage = useCallback(async (text: string, loadingId?: string) => {
    lastUserMessageRef.current = text;
    setIsLoading(true);

    const actualLoadingId = loadingId || addMessage('', 'loading');

    // Abort any existing request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    const timeoutId = setTimeout(() => {
      abortControllerRef.current?.abort();
    }, timeout);

    try {
      const response = await fetch(`${baseUrl.replace(/\/$/, '')}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          message: text, 
          conversationId: conversationIdRef.current 
        }),
        signal: abortControllerRef.current.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Request failed' }));
        throw new Error(errorData.error || `Request failed (${response.status})`);
      }

      const data = await response.json();
      removeMessage(actualLoadingId);
      addMessage(data.reply, 'assistant');
      lastUserMessageRef.current = '';
    } catch (err) {
      clearTimeout(timeoutId);
      removeMessage(actualLoadingId);

      let errorMsg = 'Something went wrong. Please try again.';
      if (err instanceof Error) {
        if (err.name === 'AbortError') {
          errorMsg = 'Request timed out. Check your connection and retry.';
        } else if (err.message) {
          errorMsg = err.message;
        }
      }
      addMessage(errorMsg, 'error', true);
    } finally {
      abortControllerRef.current = null;
      setIsLoading(false);
      inputRef.current?.focus();
    }
  }, [baseUrl, timeout, addMessage, removeMessage]);

  const sendMessage = useCallback(() => {
    const text = inputValue.trim();
    if (!text || isLoading) return;

    setInputValue('');
    addMessage(text, 'user');
    userScrolledRef.current = false; // Reset scroll tracking on send
    scrollToBottom(true);
    doSendMessage(text);
  }, [inputValue, isLoading, addMessage, doSendMessage, scrollToBottom]);

  const handleRetry = useCallback((messageId: string) => {
    if (isLoading || !lastUserMessageRef.current) return;
    removeMessage(messageId);
    doSendMessage(lastUserMessageRef.current);
  }, [isLoading, removeMessage, doSendMessage]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter') {
      if (e.shiftKey) {
        // Shift+Enter: allow newline
        return;
      } else {
        // Enter: send message
        e.preventDefault();
        sendMessage();
      }
    }
  };

  // Auto-resize textarea
  const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputValue(e.target.value);
    const el = e.target;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 120) + 'px';
  };

  const styles = createStyles(accentGold, accentBlue);

  return (
    <div style={styles.widget}>
      <style>{`
        @keyframes tu-slide-up {
          from { opacity: 0; transform: translateY(16px) scale(0.96); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes tu-bounce {
          0%, 60%, 100% { transform: translateY(0); opacity: 0.4; }
          30% { transform: translateY(-4px); opacity: 1; }
        }
      `}</style>

      <button
        onClick={() => togglePanel()}
        style={styles.toggle}
        aria-label="Open chat"
      >
        <svg viewBox="0 0 24 24" style={styles.toggleIcon}>
          <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12z" />
        </svg>
      </button>

      {isOpen && (
        <div style={styles.panel}>
          <div style={styles.header}>
            <div style={styles.headerLeft}>
              <div style={styles.headerIcon}>TU</div>
              <div>
                <h3 style={styles.headerTitle}>{title}</h3>
                <div style={styles.headerStatus}>
                  <span style={styles.statusDot} />
                  Online
                </div>
              </div>
            </div>
            <button
              onClick={() => togglePanel(false)}
              style={styles.closeButton}
              aria-label="Close chat"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div 
            ref={messagesRef} 
            style={styles.messages}
            onScroll={handleScroll}
          >
            {messages.map((msg) => (
              <div key={msg.id} style={getMessageStyle(msg.type, accentBlue)}>
                {msg.type === 'loading' ? (
                  <div style={styles.typingDots}>
                    <span style={{ ...styles.dot, animationDelay: '0s' }} />
                    <span style={{ ...styles.dot, animationDelay: '0.2s' }} />
                    <span style={{ ...styles.dot, animationDelay: '0.4s' }} />
                  </div>
                ) : msg.type === 'assistant' ? (
                  <div>{linkifyText(msg.text, accentGold)}</div>
                ) : (
                  <>
                    <div>{msg.text}</div>
                    {msg.canRetry && (
                      <button
                        onClick={() => handleRetry(msg.id)}
                        disabled={isLoading}
                        style={{
                          ...styles.retryButton,
                          ...(isLoading ? styles.retryButtonDisabled : {}),
                        }}
                      >
                        Retry
                      </button>
                    )}
                  </>
                )}
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          <div style={styles.actionButtons}>
            <button
              onClick={() => !isLoading && doSendMessage('__ACTION_CANCEL__')}
              style={styles.actionButton}
              disabled={isLoading}
            >
              <svg viewBox="0 0 24 24" style={styles.actionIcon}>
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm5 11H7v-2h10v2z" fill={accentGold} />
              </svg>
              Cancel Subscription
            </button>
            <button
              onClick={() => !isLoading && doSendMessage('__ACTION_PRICING__')}
              style={styles.actionButton}
              disabled={isLoading}
            >
              <svg viewBox="0 0 24 24" style={styles.actionIcon}>
                <path d="M11.8 10.9c-2.27-.59-3-1.2-3-2.15 0-1.09 1.01-1.85 2.7-1.85 1.78 0 2.44.85 2.5 2.1h2.21c-.07-1.72-1.12-3.3-3.21-3.81V3h-3v2.16c-1.94.42-3.5 1.68-3.5 3.61 0 2.31 1.91 3.46 4.7 4.13 2.5.6 3 1.48 3 2.41 0 .69-.49 1.79-2.7 1.79-2.06 0-2.87-.92-2.98-2.1h-2.2c.12 2.19 1.76 3.42 3.68 3.83V21h3v-2.15c1.95-.37 3.5-1.5 3.5-3.55 0-2.84-2.43-3.81-4.7-4.4z" fill={accentGold} />
              </svg>
              View Pricing
            </button>
          </div>

          <div style={styles.inputArea}>
            <textarea
              ref={inputRef}
              value={inputValue}
              onChange={handleInput}
              onKeyDown={handleKeyDown}
              placeholder="Ask about TradersUtopia..."
              rows={1}
              style={styles.input}
            />
            <button
              onClick={sendMessage}
              disabled={isLoading}
              style={{
                ...styles.sendButton,
                ...(isLoading ? styles.sendButtonDisabled : {}),
              }}
            >
              Send
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function createStyles(gold: string, blue: string): Record<string, CSSProperties> {
  return {
    widget: {
      position: 'fixed',
      bottom: 24,
      right: 24,
      zIndex: 999999,
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      fontSize: 14,
      lineHeight: 1.5,
    },
    toggle: {
      width: 60,
      height: 60,
      borderRadius: 16,
      background: 'rgba(12, 17, 35, 0.85)',
      backdropFilter: 'blur(12px)',
      WebkitBackdropFilter: 'blur(12px)',
      border: '1px solid rgba(255, 255, 255, 0.12)',
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      boxShadow: '0 8px 32px rgba(0, 0, 0, 0.4), 0 2px 8px rgba(0, 0, 0, 0.3), 0 0 20px rgba(75, 124, 255, 0.15)',
    },
    toggleIcon: {
      width: 26,
      height: 26,
      fill: gold,
      filter: `drop-shadow(0 0 4px ${gold}66)`,
    },
    panel: {
      position: 'absolute',
      bottom: 76,
      right: 0,
      width: 400,
      maxWidth: 'calc(100vw - 48px)',
      height: 540,
      maxHeight: 'calc(100vh - 120px)',
      background: 'rgba(12, 17, 35, 0.85)',
      backdropFilter: 'blur(20px)',
      WebkitBackdropFilter: 'blur(20px)',
      borderRadius: 20,
      border: '1px solid rgba(255, 255, 255, 0.12)',
      boxShadow: '0 8px 32px rgba(0, 0, 0, 0.4), 0 0 20px rgba(75, 124, 255, 0.15)',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
      animation: 'tu-slide-up 0.3s ease',
    },
    header: {
      padding: '18px 20px',
      background: 'linear-gradient(180deg, rgba(255,255,255,0.03) 0%, transparent 100%)',
      borderBottom: '1px solid rgba(255, 255, 255, 0.12)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    headerLeft: {
      display: 'flex',
      alignItems: 'center',
      gap: 12,
    },
    headerIcon: {
      width: 36,
      height: 36,
      borderRadius: 10,
      background: `linear-gradient(135deg, ${gold} 0%, #D4A843 100%)`,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontWeight: 700,
      fontSize: 14,
      color: '#0A0E1A',
      boxShadow: `0 2px 8px ${gold}4D`,
    },
    headerTitle: {
      margin: 0,
      fontSize: 15,
      fontWeight: 600,
      color: '#EAF0FF',
      marginBottom: 2,
    },
    headerStatus: {
      display: 'flex',
      alignItems: 'center',
      gap: 6,
      fontSize: 12,
      color: '#A9B4D0',
    },
    statusDot: {
      width: 8,
      height: 8,
      borderRadius: '50%',
      background: '#22C55E',
      boxShadow: '0 0 8px rgba(34, 197, 94, 0.6)',
    },
    closeButton: {
      width: 32,
      height: 32,
      borderRadius: 8,
      background: 'rgba(255, 255, 255, 0.06)',
      border: '1px solid rgba(255, 255, 255, 0.12)',
      color: '#A9B4D0',
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
    },
    messages: {
      flex: 1,
      overflowY: 'auto',
      padding: 20,
      display: 'flex',
      flexDirection: 'column',
      gap: 14,
      background: 'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.2) 100%)',
    },
    typingDots: {
      display: 'flex',
      gap: 4,
      alignItems: 'center',
    },
    dot: {
      width: 6,
      height: 6,
      borderRadius: '50%',
      background: '#A9B4D0',
      animation: 'tu-bounce 1.4s ease-in-out infinite',
    },
    retryButton: {
      display: 'inline-block',
      marginTop: 8,
      padding: '6px 12px',
      background: 'rgba(255, 255, 255, 0.1)',
      border: '1px solid rgba(255, 255, 255, 0.2)',
      borderRadius: 6,
      color: '#EAF0FF',
      fontSize: 12,
      fontWeight: 500,
      cursor: 'pointer',
    },
    retryButtonDisabled: {
      opacity: 0.5,
      cursor: 'not-allowed',
    },
    actionButtons: {
      padding: '12px 20px 0 20px',
      display: 'flex',
      gap: 10,
    },
    actionButton: {
      flex: 1,
      padding: '10px 12px',
      background: 'rgba(255, 255, 255, 0.06)',
      border: '1px solid rgba(255, 255, 255, 0.12)',
      borderRadius: 10,
      color: '#EAF0FF',
      fontSize: 13,
      fontWeight: 500,
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      transition: 'all 0.2s ease',
    },
    actionIcon: {
      width: 16,
      height: 16,
    },
    inputArea: {
      padding: '12px 20px 16px 20px',
      background: 'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.15) 100%)',
      borderTop: '1px solid rgba(255, 255, 255, 0.12)',
      display: 'flex',
      gap: 10,
    },
    input: {
      flex: 1,
      padding: '12px 16px',
      background: 'rgba(255, 255, 255, 0.06)',
      border: '1px solid rgba(255, 255, 255, 0.12)',
      borderRadius: 12,
      fontSize: 14,
      color: '#EAF0FF',
      outline: 'none',
      resize: 'none',
      minHeight: 44,
      maxHeight: 120,
      fontFamily: 'inherit',
    },
    sendButton: {
      padding: '12px 20px',
      background: `linear-gradient(135deg, ${gold} 0%, #D4A843 100%)`,
      color: '#0A0E1A',
      border: 'none',
      borderRadius: 12,
      fontSize: 14,
      fontWeight: 600,
      cursor: 'pointer',
      boxShadow: `0 2px 8px ${gold}40`,
      alignSelf: 'flex-end',
    },
    sendButtonDisabled: {
      opacity: 0.5,
      cursor: 'not-allowed',
    },
  };
}

const messageBaseStyle: CSSProperties = {
  maxWidth: '85%',
  padding: '12px 16px',
  borderRadius: 14,
  wordWrap: 'break-word',
  whiteSpace: 'pre-wrap',
  fontSize: 14,
  lineHeight: 1.5,
};

function getMessageStyle(type: Message['type'], blue: string): CSSProperties {
  switch (type) {
    case 'user':
      return {
        ...messageBaseStyle,
        alignSelf: 'flex-end',
        background: `linear-gradient(135deg, ${blue}4D 0%, ${blue}33 100%)`,
        border: `1px solid ${blue}4D`,
        color: '#EAF0FF',
        borderBottomRightRadius: 4,
      };
    case 'assistant':
    case 'loading':
      return {
        ...messageBaseStyle,
        alignSelf: 'flex-start',
        background: 'rgba(255, 255, 255, 0.05)',
        border: '1px solid rgba(255, 255, 255, 0.12)',
        color: '#EAF0FF',
        borderBottomLeftRadius: 4,
      };
    case 'error':
      return {
        ...messageBaseStyle,
        alignSelf: 'flex-start',
        background: 'rgba(220, 38, 38, 0.15)',
        border: '1px solid rgba(220, 38, 38, 0.3)',
        color: '#FCA5A5',
        fontSize: 13,
        borderBottomLeftRadius: 4,
      };
    default:
      return messageBaseStyle;
  }
}

export default ChatWidget;
