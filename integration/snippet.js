/**
 * TradersUtopia Chat Widget - Premium Edition
 * 
 * Include this script in your page and configure via:
 * 
 *   window.TradersUtopiaChat = {
 *     baseUrl: "https://your-chat-service.com",  // Required - no trailing slash
 *     title: "TradersUtopia Assistant",          // Optional
 *     accent: {                                   // Optional - customize colors
 *       gold: "#F5C84B",
 *       blue: "#4B7CFF"
 *     }
 *   };
 * 
 * Usage:
 *   <script>
 *     window.TradersUtopiaChat = { baseUrl: "https://chat-api.tradersutopia.com" };
 *   </script>
 *   <script src="snippet.js"></script>
 */
(function() {
  'use strict';

  // Configuration
  var config = window.TradersUtopiaChat || {};
  var baseUrl = config.baseUrl;
  var title = config.title || 'TradersUtopia Assistant';
  var timeoutMs = config.timeout || 20000;
  var accent = config.accent || {};
  var accentGold = accent.gold || '#F5C84B';
  var accentBlue = accent.blue || '#4B7CFF';

  if (!baseUrl) {
    console.error('[TradersUtopia Chat] ERROR: window.TradersUtopiaChat.baseUrl is required.');
    console.error('[TradersUtopia Chat] Example: window.TradersUtopiaChat = { baseUrl: "https://your-api.com" };');
    return;
  }

  // Remove trailing slash
  baseUrl = baseUrl.replace(/\/$/, '');

  // State
  var isLoading = false;
  var lastUserMessage = '';
  var currentAbortController = null;

  /**
   * Safe text-to-DOM linkifier
   * 
   * Converts plain text to DOM nodes with clickable links.
   * NO innerHTML with untrusted strings - all nodes created via DOM API.
   * 
   * Features:
   * - URLs → <a href target="_blank">
   * - Emails → <a href="mailto:">
   * - Phone numbers → <a href="tel:">
   * - Strips markdown **bold** and __underline__ markers
   * - Preserves line breaks
   */
  function linkifyText(text) {
    var fragment = document.createDocumentFragment();
    
    // Step 1: Strip markdown emphasis markers
    // Replace **text** and __text__ with just text
    // Use non-greedy matching to handle multiple occurrences
    var cleaned = text
      .replace(/\*\*([^*]+)\*\*/g, '$1')  // **bold** → bold
      .replace(/__([^_]+)__/g, '$1')       // __underline__ → underline
      .replace(/\*([^*\n]+)\*/g, '$1')     // *italic* → italic (single asterisks)
      .replace(/_([^_\n]+)_/g, '$1');      // _underline_ → underline (single underscores)
    
    // Step 2: Split by newlines to preserve line breaks
    var lines = cleaned.split('\n');
    
    for (var i = 0; i < lines.length; i++) {
      if (i > 0) {
        fragment.appendChild(document.createElement('br'));
      }
      
      var line = lines[i];
      if (!line) continue;
      
      // Step 3: Tokenize the line for URLs, emails, and phone numbers
      // Combined regex pattern for all linkable items
      // Order matters: URLs first (most specific), then emails, then phones
      
      // URL pattern: http(s)://... or bare domain paths like tradersutopia.com/pricing
      // Email pattern: word@word.tld
      // Phone pattern: +1 (xxx) xxx-xxxx or similar formats
      var tokenPattern = /(https?:\/\/[^\s<>]+|[a-zA-Z0-9][a-zA-Z0-9.-]*\.[a-zA-Z]{2,}\/[^\s<>]*|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}|\+?1?\s*[\-.]?\s*\(?\d{3}\)?[\s.\-]?\d{3}[\s.\-]?\d{4})/g;
      
      var lastIndex = 0;
      var match;
      
      while ((match = tokenPattern.exec(line)) !== null) {
        var token = match[0];
        var trailingPunct = '';
        
        // Strip trailing punctuation from URLs (but not from phone numbers)
        // Common issue: "Visit https://example.com." includes the period
        if (token.match(/^https?:\/\//i) || token.match(/^[a-zA-Z0-9][a-zA-Z0-9.-]*\.[a-zA-Z]{2,}\//)) {
          var stripped = token.replace(/[.,;:!?\)\]]+$/, '');
          if (stripped !== token) {
            trailingPunct = token.slice(stripped.length);
            token = stripped;
            // Adjust the tokenPattern lastIndex to account for the punctuation
            tokenPattern.lastIndex -= trailingPunct.length;
          }
        }
        
        // Add text before the match
        if (match.index > lastIndex) {
          fragment.appendChild(document.createTextNode(line.substring(lastIndex, match.index)));
        }
        
        var link = document.createElement('a');
        
        // Determine link type
        if (token.match(/^https?:\/\//i)) {
          // Full URL
          link.href = token;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = token;
        } else if (token.match(/^[a-zA-Z0-9][a-zA-Z0-9.-]*\.[a-zA-Z]{2,}\//)) {
          // Bare domain with path - prepend https://
          link.href = 'https://' + token;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = token;
        } else if (token.match(/@/)) {
          // Email
          link.href = 'mailto:' + token;
          link.textContent = token;
        } else {
          // Phone number - normalize for tel: href
          var digits = token.replace(/\D/g, '');
          // Ensure US numbers have country code
          if (digits.length === 10) {
            digits = '1' + digits;
          }
          link.href = 'tel:+' + digits;
          link.textContent = token;
        }
        
        fragment.appendChild(link);
        lastIndex = tokenPattern.lastIndex;
      }
      
      // Add remaining text after last match
      if (lastIndex < line.length) {
        fragment.appendChild(document.createTextNode(line.substring(lastIndex)));
      }
    }
    
    return fragment;
  }

  // Generate or retrieve conversation ID
  function getConversationId() {
    var key = 'tu-chat-conversation-id';
    var id = null;
    try {
      id = localStorage.getItem(key);
    } catch (e) {}
    if (!id) {
      id = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        var r = Math.random() * 16 | 0;
        var v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
      });
      try {
        localStorage.setItem(key, id);
      } catch (e) {}
    }
    return id;
  }

  // Get/set panel open state
  function getPanelState() {
    try {
      return localStorage.getItem('tu-chat-panel-open') === 'true';
    } catch (e) {
      return false;
    }
  }

  function setPanelState(open) {
    try {
      localStorage.setItem('tu-chat-panel-open', open ? 'true' : 'false');
    } catch (e) {}
  }

  var conversationId = getConversationId();

  // Inject styles with CSS custom properties for theming
  var styles = '\
#tu-chat-widget {\
  --tu-gold: ' + accentGold + ';\
  --tu-blue: ' + accentBlue + ';\
  --tu-bg-deep: #050612;\
  --tu-bg-panel: rgba(12, 17, 35, 0.85);\
  --tu-glass: rgba(255, 255, 255, 0.06);\
  --tu-glass-hover: rgba(255, 255, 255, 0.10);\
  --tu-border: rgba(255, 255, 255, 0.12);\
  --tu-border-focus: rgba(75, 124, 255, 0.5);\
  --tu-text: #EAF0FF;\
  --tu-text-muted: #A9B4D0;\
  --tu-text-dim: #6B7A99;\
  --tu-user-bubble: linear-gradient(135deg, rgba(75, 124, 255, 0.3) 0%, rgba(61, 90, 254, 0.2) 100%);\
  --tu-assistant-bubble: rgba(255, 255, 255, 0.05);\
  --tu-error-bg: rgba(220, 38, 38, 0.15);\
  --tu-error-text: #FCA5A5;\
  --tu-shadow: 0 8px 32px rgba(0, 0, 0, 0.4), 0 2px 8px rgba(0, 0, 0, 0.3);\
  --tu-glow: 0 0 20px rgba(75, 124, 255, 0.15);\
  --tu-gold-glow: 0 0 16px rgba(245, 200, 75, 0.3);\
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;\
  font-size: 14px;\
  line-height: 1.5;\
  position: fixed;\
  bottom: 24px;\
  right: 24px;\
  z-index: 999999;\
}\
#tu-chat-widget * {\
  box-sizing: border-box;\
  margin: 0;\
  padding: 0;\
}\
#tu-chat-toggle {\
  width: 76px;\
  height: 76px;\
  border-radius: 20px;\
  background: linear-gradient(145deg, rgba(20, 28, 50, 0.95) 0%, rgba(12, 17, 35, 0.98) 100%);\
  backdrop-filter: blur(12px);\
  -webkit-backdrop-filter: blur(12px);\
  border: 2px solid rgba(245, 200, 75, 0.4);\
  cursor: pointer;\
  display: flex;\
  align-items: center;\
  justify-content: center;\
  box-shadow: var(--tu-shadow), 0 0 24px rgba(245, 200, 75, 0.25), inset 0 1px 0 rgba(255,255,255,0.08);\
  transition: all 0.3s ease;\
  position: relative;\
  overflow: visible;\
}\
#tu-chat-toggle::before {\
  content: "";\
  position: absolute;\
  inset: -3px;\
  border-radius: 22px;\
  background: linear-gradient(135deg, var(--tu-gold) 0%, transparent 40%, var(--tu-blue) 100%);\
  opacity: 0.7;\
  z-index: -1;\
  animation: tu-pulse-ring 2.5s ease-in-out infinite;\
}\
@keyframes tu-pulse-ring {\
  0%, 100% { transform: scale(1); opacity: 0.5; }\
  50% { transform: scale(1.08); opacity: 0.8; }\
}\
#tu-chat-toggle::after {\
  content: "";\
  position: absolute;\
  inset: 0;\
  border-radius: 20px;\
  box-shadow: inset 0 0 20px rgba(245, 200, 75, 0.15);\
  pointer-events: none;\
}\
#tu-chat-toggle:hover {\
  transform: translateY(-3px) scale(1.05);\
  box-shadow: var(--tu-shadow), 0 0 32px rgba(245, 200, 75, 0.4);\
  border-color: var(--tu-gold);\
}\
#tu-chat-toggle:hover::before {\
  opacity: 1;\
  animation: none;\
}\
#tu-chat-toggle svg {\
  width: 32px;\
  height: 32px;\
  fill: var(--tu-gold);\
  filter: drop-shadow(0 0 6px rgba(245, 200, 75, 0.5));\
  transition: transform 0.3s ease;\
}\
#tu-chat-toggle:hover svg {\
  transform: scale(1.15);\
}\
#tu-chat-tooltip {\
  position: absolute;\
  right: 88px;\
  top: 50%;\
  transform: translateY(-50%);\
  background: linear-gradient(135deg, rgba(20, 28, 50, 0.98) 0%, rgba(12, 17, 35, 0.98) 100%);\
  border: 1px solid var(--tu-gold);\
  border-radius: 12px;\
  padding: 10px 16px;\
  color: var(--tu-text);\
  font-size: 14px;\
  font-weight: 600;\
  white-space: nowrap;\
  box-shadow: 0 4px 20px rgba(0,0,0,0.4), 0 0 16px rgba(245, 200, 75, 0.2);\
  opacity: 0;\
  pointer-events: none;\
  transition: opacity 0.3s ease, transform 0.3s ease;\
}\
#tu-chat-tooltip::after {\
  content: "";\
  position: absolute;\
  right: -8px;\
  top: 50%;\
  transform: translateY(-50%);\
  border: 8px solid transparent;\
  border-left-color: var(--tu-gold);\
}\
#tu-chat-toggle:hover #tu-chat-tooltip,\
#tu-chat-tooltip.tu-show {\
  opacity: 1;\
  transform: translateY(-50%) translateX(-4px);\
}\
#tu-chat-panel {\
  display: none;\
  position: absolute;\
  bottom: 92px;\
  right: 0;\
  width: 440px;\
  max-width: calc(100vw - 48px);\
  height: 580px;\
  min-height: 480px;\
  max-height: calc(100vh - 140px);\
  background: linear-gradient(180deg, rgba(16, 22, 42, 0.96) 0%, rgba(10, 14, 28, 0.98) 100%);\
  backdrop-filter: blur(24px);\
  -webkit-backdrop-filter: blur(24px);\
  border-radius: 24px;\
  border: 1px solid rgba(255, 255, 255, 0.15);\
  box-shadow: 0 12px 48px rgba(0, 0, 0, 0.5), 0 0 32px rgba(75, 124, 255, 0.12);\
  flex-direction: column;\
  overflow: hidden;\
  animation: tu-slide-up 0.3s cubic-bezier(0.16, 1, 0.3, 1);\
}\
@keyframes tu-slide-up {\
  from { opacity: 0; transform: translateY(20px) scale(0.95); }\
  to { opacity: 1; transform: translateY(0) scale(1); }\
}\
#tu-chat-panel.tu-open {\
  display: flex;\
}\
#tu-chat-header {\
  padding: 18px 20px;\
  background: linear-gradient(180deg, rgba(255,255,255,0.03) 0%, transparent 100%);\
  border-bottom: 1px solid var(--tu-border);\
  display: flex;\
  align-items: center;\
  justify-content: space-between;\
}\
#tu-chat-header-left {\
  display: flex;\
  align-items: center;\
  gap: 12px;\
}\
#tu-chat-header-icon {\
  width: 36px;\
  height: 36px;\
  border-radius: 10px;\
  background: linear-gradient(135deg, var(--tu-gold) 0%, #D4A843 100%);\
  display: flex;\
  align-items: center;\
  justify-content: center;\
  font-weight: 700;\
  font-size: 14px;\
  color: #0A0E1A;\
  box-shadow: 0 2px 8px rgba(245, 200, 75, 0.3);\
}\
#tu-chat-header-info h3 {\
  font-size: 15px;\
  font-weight: 600;\
  color: var(--tu-text);\
  margin-bottom: 2px;\
}\
#tu-chat-header-status {\
  display: flex;\
  align-items: center;\
  gap: 6px;\
  font-size: 12px;\
  color: var(--tu-text-muted);\
}\
#tu-chat-header-status::before {\
  content: "";\
  width: 8px;\
  height: 8px;\
  border-radius: 50%;\
  background: #22C55E;\
  box-shadow: 0 0 8px rgba(34, 197, 94, 0.6);\
}\
#tu-chat-close {\
  width: 32px;\
  height: 32px;\
  border-radius: 8px;\
  background: var(--tu-glass);\
  border: 1px solid var(--tu-border);\
  color: var(--tu-text-muted);\
  cursor: pointer;\
  display: flex;\
  align-items: center;\
  justify-content: center;\
  transition: all 0.2s ease;\
}\
#tu-chat-close:hover {\
  background: var(--tu-glass-hover);\
  color: var(--tu-text);\
  border-color: rgba(255,255,255,0.2);\
}\
#tu-chat-close svg {\
  width: 16px;\
  height: 16px;\
}\
#tu-chat-messages {\
  flex: 1;\
  overflow-y: auto;\
  padding: 20px;\
  display: flex;\
  flex-direction: column;\
  gap: 14px;\
  background: linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.2) 100%);\
}\
#tu-chat-messages::-webkit-scrollbar {\
  width: 6px;\
}\
#tu-chat-messages::-webkit-scrollbar-track {\
  background: transparent;\
}\
#tu-chat-messages::-webkit-scrollbar-thumb {\
  background: rgba(255,255,255,0.1);\
  border-radius: 3px;\
}\
#tu-chat-messages::-webkit-scrollbar-thumb:hover {\
  background: rgba(255,255,255,0.2);\
}\
.tu-message {\
  max-width: 85%;\
  padding: 12px 16px;\
  border-radius: 14px;\
  word-wrap: break-word;\
  white-space: pre-wrap;\
  font-size: 14px;\
  line-height: 1.5;\
  position: relative;\
}\
.tu-message-user {\
  align-self: flex-end;\
  background: var(--tu-user-bubble);\
  border: 1px solid rgba(75, 124, 255, 0.3);\
  color: var(--tu-text);\
  border-bottom-right-radius: 4px;\
}\
.tu-message-assistant {\
  align-self: flex-start;\
  background: var(--tu-assistant-bubble);\
  border: 1px solid var(--tu-border);\
  color: var(--tu-text);\
  border-bottom-left-radius: 4px;\
}\
.tu-message-assistant a {\
  color: var(--tu-gold);\
  text-decoration: none;\
  transition: all 0.2s ease;\
  word-break: break-word;\
}\
.tu-message-assistant a:hover {\
  text-decoration: underline;\
  color: #FFD966;\
}\
.tu-message-assistant a:focus {\
  outline: 2px solid var(--tu-gold);\
  outline-offset: 2px;\
  border-radius: 2px;\
}\
.tu-message-error {\
  align-self: flex-start;\
  background: var(--tu-error-bg);\
  border: 1px solid rgba(220, 38, 38, 0.3);\
  color: var(--tu-error-text);\
  font-size: 13px;\
  border-bottom-left-radius: 4px;\
}\
.tu-message-loading {\
  align-self: flex-start;\
  background: var(--tu-assistant-bubble);\
  border: 1px solid var(--tu-border);\
  color: var(--tu-text-muted);\
  padding: 12px 20px;\
}\
.tu-typing-dots {\
  display: flex;\
  gap: 4px;\
  align-items: center;\
}\
.tu-typing-dots span {\
  width: 6px;\
  height: 6px;\
  border-radius: 50%;\
  background: var(--tu-text-muted);\
  animation: tu-bounce 1.4s ease-in-out infinite;\
}\
.tu-typing-dots span:nth-child(1) { animation-delay: 0s; }\
.tu-typing-dots span:nth-child(2) { animation-delay: 0.2s; }\
.tu-typing-dots span:nth-child(3) { animation-delay: 0.4s; }\
@keyframes tu-bounce {\
  0%, 60%, 100% { transform: translateY(0); opacity: 0.4; }\
  30% { transform: translateY(-4px); opacity: 1; }\
}\
.tu-retry-btn {\
  display: inline-block;\
  margin-top: 8px;\
  padding: 6px 12px;\
  background: rgba(255, 255, 255, 0.1);\
  border: 1px solid rgba(255, 255, 255, 0.2);\
  border-radius: 6px;\
  color: var(--tu-text);\
  font-size: 12px;\
  font-weight: 500;\
  cursor: pointer;\
  transition: all 0.2s ease;\
}\
.tu-retry-btn:hover {\
  background: rgba(255, 255, 255, 0.15);\
  border-color: rgba(255, 255, 255, 0.3);\
}\
.tu-retry-btn:disabled {\
  opacity: 0.5;\
  cursor: not-allowed;\
}\
#tu-chat-actions {\
  padding: 16px 20px 8px 20px;\
  display: flex;\
  flex-direction: column;\
  gap: 10px;\
}\
.tu-action-btn {\
  width: 100%;\
  min-height: 52px;\
  padding: 14px 18px;\
  border-radius: 14px;\
  color: var(--tu-text);\
  font-size: 15px;\
  font-weight: 600;\
  cursor: pointer;\
  transition: all 0.25s ease;\
  display: flex;\
  align-items: center;\
  justify-content: center;\
  gap: 10px;\
  text-shadow: 0 1px 2px rgba(0,0,0,0.3);\
}\
#tu-action-cancel {\
  background: linear-gradient(135deg, rgba(245, 200, 75, 0.12) 0%, rgba(245, 180, 60, 0.08) 100%);\
  border: 2px solid rgba(245, 200, 75, 0.5);\
  box-shadow: 0 2px 12px rgba(245, 200, 75, 0.15), inset 0 1px 0 rgba(255,255,255,0.1);\
}\
#tu-action-cancel:hover {\
  background: linear-gradient(135deg, rgba(245, 200, 75, 0.2) 0%, rgba(245, 180, 60, 0.15) 100%);\
  border-color: var(--tu-gold);\
  box-shadow: 0 4px 20px rgba(245, 200, 75, 0.3), inset 0 1px 0 rgba(255,255,255,0.15);\
  transform: translateY(-1px);\
}\
#tu-action-pricing {\
  background: linear-gradient(135deg, var(--tu-gold) 0%, #D4A843 100%);\
  border: none;\
  color: #0A0E1A;\
  box-shadow: 0 4px 16px rgba(245, 200, 75, 0.35), inset 0 1px 0 rgba(255,255,255,0.25);\
}\
#tu-action-pricing:hover {\
  background: linear-gradient(135deg, #FFD966 0%, var(--tu-gold) 100%);\
  box-shadow: 0 6px 24px rgba(245, 200, 75, 0.5), inset 0 1px 0 rgba(255,255,255,0.3);\
  transform: translateY(-2px);\
}\
.tu-action-btn svg {\
  width: 20px;\
  height: 20px;\
  flex-shrink: 0;\
}\
#tu-action-cancel svg {\
  fill: var(--tu-gold);\
}\
#tu-action-pricing svg {\
  fill: #0A0E1A;\
}\
#tu-chat-input-area {\
  padding: 12px 20px 16px 20px;\
  background: linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.15) 100%);\
  border-top: 1px solid var(--tu-border);\
  display: flex;\
  gap: 10px;\
}\
#tu-chat-input {\
  flex: 1;\
  padding: 12px 16px;\
  background: var(--tu-glass);\
  border: 1px solid var(--tu-border);\
  border-radius: 12px;\
  font-size: 14px;\
  font-family: inherit;\
  color: var(--tu-text);\
  outline: none;\
  transition: all 0.2s ease;\
  resize: none;\
  min-height: 44px;\
  max-height: 120px;\
}\
#tu-chat-input::placeholder {\
  color: var(--tu-text-dim);\
}\
#tu-chat-input:focus {\
  border-color: var(--tu-border-focus);\
  background: var(--tu-glass-hover);\
  box-shadow: 0 0 0 3px rgba(75, 124, 255, 0.1);\
}\
#tu-chat-input:disabled {\
  opacity: 0.5;\
  cursor: not-allowed;\
}\
#tu-chat-send {\
  padding: 12px 20px;\
  background: linear-gradient(135deg, var(--tu-gold) 0%, #D4A843 100%);\
  color: #0A0E1A;\
  border: none;\
  border-radius: 12px;\
  font-size: 14px;\
  font-weight: 600;\
  cursor: pointer;\
  transition: all 0.2s ease;\
  box-shadow: 0 2px 8px rgba(245, 200, 75, 0.25);\
  align-self: flex-end;\
}\
#tu-chat-send:hover:not(:disabled) {\
  transform: translateY(-1px);\
  box-shadow: var(--tu-gold-glow), 0 4px 12px rgba(245, 200, 75, 0.35);\
}\
#tu-chat-send:active:not(:disabled) {\
  transform: translateY(0);\
}\
#tu-chat-send:disabled {\
  opacity: 0.5;\
  cursor: not-allowed;\
  transform: none;\
  box-shadow: none;\
}\
@media (max-width: 480px) {\
  #tu-chat-widget {\
    bottom: 16px;\
    right: 16px;\
    left: 16px;\
  }\
  #tu-chat-toggle {\
    width: 66px;\
    height: 66px;\
    border-radius: 18px;\
    position: fixed;\
    bottom: 16px;\
    right: 16px;\
  }\
  #tu-chat-toggle svg {\
    width: 28px;\
    height: 28px;\
  }\
  #tu-chat-tooltip {\
    display: none;\
  }\
  #tu-chat-panel {\
    position: fixed;\
    width: calc(100vw - 24px);\
    height: 80vh;\
    min-height: 400px;\
    max-height: calc(100vh - 100px);\
    bottom: 12px;\
    left: 12px;\
    right: 12px;\
    border-radius: 20px;\
  }\
  #tu-chat-header {\
    padding: 14px 16px;\
  }\
  #tu-chat-header-icon {\
    width: 32px;\
    height: 32px;\
    font-size: 12px;\
  }\
  #tu-chat-header-info h3 {\
    font-size: 14px;\
  }\
  #tu-chat-messages {\
    padding: 14px;\
    gap: 12px;\
  }\
  .tu-message {\
    max-width: 90%;\
    padding: 10px 14px;\
    font-size: 14px;\
  }\
  #tu-chat-actions {\
    padding: 12px 14px 6px 14px;\
    gap: 8px;\
  }\
  .tu-action-btn {\
    min-height: 48px;\
    padding: 12px 14px;\
    font-size: 14px;\
    border-radius: 12px;\
  }\
  #tu-chat-input-area {\
    padding: 10px 14px 14px 14px;\
    gap: 8px;\
  }\
  #tu-chat-input {\
    padding: 12px 14px;\
    font-size: 16px;\
    border-radius: 12px;\
  }\
  #tu-chat-send {\
    padding: 12px 18px;\
    font-size: 14px;\
    border-radius: 12px;\
  }\
}\
@media (max-width: 380px) {\
  #tu-chat-toggle {\
    width: 60px;\
    height: 60px;\
  }\
  #tu-chat-panel {\
    height: 85vh;\
  }\
  .tu-action-btn {\
    font-size: 13px;\
    gap: 8px;\
  }\
  .tu-action-btn svg {\
    width: 18px;\
    height: 18px;\
  }\
}\
';

  var styleEl = document.createElement('style');
  styleEl.id = 'tu-chat-styles';
  styleEl.textContent = styles;
  document.head.appendChild(styleEl);

  // Inject HTML - using textarea for multiline support
  var html = '\
<button id="tu-chat-toggle" aria-label="Open chat">\
  <span id="tu-chat-tooltip">Need help? Chat</span>\
  <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">\
    <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12z"/>\
  </svg>\
</button>\
<div id="tu-chat-panel">\
  <div id="tu-chat-header">\
    <div id="tu-chat-header-left">\
      <div id="tu-chat-header-icon">TU</div>\
      <div id="tu-chat-header-info">\
        <h3></h3>\
        <div id="tu-chat-header-status">Online</div>\
      </div>\
    </div>\
    <button id="tu-chat-close" aria-label="Close chat">\
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">\
        <path d="M18 6L6 18M6 6l12 12"/>\
      </svg>\
    </button>\
  </div>\
  <div id="tu-chat-messages"></div>\
  <div id="tu-chat-actions">\
    <button class="tu-action-btn" id="tu-action-cancel">\
      <svg viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm5 11H7v-2h10v2z"/></svg>\
      Cancel Subscription\
    </button>\
    <button class="tu-action-btn" id="tu-action-pricing">\
      <svg viewBox="0 0 24 24"><path d="M11.8 10.9c-2.27-.59-3-1.2-3-2.15 0-1.09 1.01-1.85 2.7-1.85 1.78 0 2.44.85 2.5 2.1h2.21c-.07-1.72-1.12-3.3-3.21-3.81V3h-3v2.16c-1.94.42-3.5 1.68-3.5 3.61 0 2.31 1.91 3.46 4.7 4.13 2.5.6 3 1.48 3 2.41 0 .69-.49 1.79-2.7 1.79-2.06 0-2.87-.92-2.98-2.1h-2.2c.12 2.19 1.76 3.42 3.68 3.83V21h3v-2.15c1.95-.37 3.5-1.5 3.5-3.55 0-2.84-2.43-3.81-4.7-4.4z"/></svg>\
      View Pricing\
    </button>\
  </div>\
  <div id="tu-chat-input-area">\
    <textarea id="tu-chat-input" placeholder="Ask about TradersUtopia..." rows="1"></textarea>\
    <button id="tu-chat-send">Send</button>\
  </div>\
</div>\
';

  var container = document.createElement('div');
  container.id = 'tu-chat-widget';
  container.innerHTML = html;
  document.body.appendChild(container);

  // DOM elements
  var toggle = document.getElementById('tu-chat-toggle');
  var panel = document.getElementById('tu-chat-panel');
  var closeBtn = document.getElementById('tu-chat-close');
  var messages = document.getElementById('tu-chat-messages');
  var input = document.getElementById('tu-chat-input');
  var sendBtn = document.getElementById('tu-chat-send');
  var headerTitle = document.querySelector('#tu-chat-header-info h3');
  var cancelBtn = document.getElementById('tu-action-cancel');
  var pricingBtn = document.getElementById('tu-action-pricing');

  headerTitle.textContent = title;

  // Action button handlers
  cancelBtn.addEventListener('click', function() {
    if (isLoading) return;
    doSendMessage('__ACTION_CANCEL__');
  });

  pricingBtn.addEventListener('click', function() {
    if (isLoading) return;
    doSendMessage('__ACTION_PRICING__');
  });

  // Smart scroll: check if user is near bottom
  function isNearBottom() {
    var threshold = 100; // pixels from bottom
    var scrollTop = messages.scrollTop;
    var scrollHeight = messages.scrollHeight;
    var clientHeight = messages.clientHeight;
    return (scrollHeight - scrollTop - clientHeight) < threshold;
  }

  // Scroll to bottom (forced or smart)
  function scrollToBottom(force) {
    if (force || isNearBottom()) {
      messages.scrollTop = messages.scrollHeight;
    }
  }

  // Auto-resize textarea
  function autoResize() {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 120) + 'px';
  }

  // Toggle panel open/closed
  // Welcome message (shown on first open)
  var welcomeMessage = 'Welcome to TradersUtopia Support!\n\nI can help you with:\n- Cancel your subscription\n- View pricing\n- What\'s included in the membership\n- Platform features & schedule\n- Track record & results\n- Sign in / Sign up help\n\nUse the buttons below or just type your question!';
  var welcomeShownKey = 'tu-chat-welcome-shown';
  
  function showWelcomeIfNeeded() {
    try {
      if (!localStorage.getItem(welcomeShownKey) && messages.children.length === 0) {
        addMessage(welcomeMessage, 'assistant', false);
        localStorage.setItem(welcomeShownKey, 'true');
      }
    } catch (e) {
      // If no messages, still show welcome
      if (messages.children.length === 0) {
        addMessage(welcomeMessage, 'assistant', false);
      }
    }
  }
  
  function togglePanel(forceState) {
    var shouldOpen = typeof forceState === 'boolean' ? forceState : !panel.classList.contains('tu-open');
    
    if (shouldOpen) {
      panel.classList.add('tu-open');
      showWelcomeIfNeeded();
      input.focus();
      scrollToBottom(true);
    } else {
      panel.classList.remove('tu-open');
    }
    
    setPanelState(shouldOpen);
  }

  // Restore panel state on load
  if (getPanelState()) {
    showWelcomeIfNeeded();
    panel.classList.add('tu-open');
    // Delay scroll to ensure DOM is ready
    setTimeout(function() { scrollToBottom(true); }, 100);
  }

  // First-time visitor tooltip (shows for 6 seconds, then fades)
  var tooltip = document.getElementById('tu-chat-tooltip');
  var tooltipShownKey = 'tu-chat-tooltip-shown';
  try {
    if (!localStorage.getItem(tooltipShownKey) && !getPanelState()) {
      setTimeout(function() {
        tooltip.classList.add('tu-show');
        setTimeout(function() {
          tooltip.classList.remove('tu-show');
          localStorage.setItem(tooltipShownKey, 'true');
        }, 6000);
      }, 1500);
    }
  } catch (e) {}

  // Toggle handlers
  toggle.addEventListener('click', function() {
    togglePanel();
    // Hide tooltip when clicked
    tooltip.classList.remove('tu-show');
    try { localStorage.setItem(tooltipShownKey, 'true'); } catch (e) {}
  });

  closeBtn.addEventListener('click', function() {
    togglePanel(false);
  });

  // ESC key closes panel
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' && panel.classList.contains('tu-open')) {
      togglePanel(false);
    }
  });

  // Add message to UI
  function addMessage(text, type, includeRetry) {
    var div = document.createElement('div');
    div.className = 'tu-message tu-message-' + type;
    
    if (type === 'loading') {
      div.innerHTML = '<div class="tu-typing-dots"><span></span><span></span><span></span></div>';
    } else if (type === 'error' && includeRetry) {
      // Error with retry button
      var textSpan = document.createElement('div');
      textSpan.textContent = text;
      div.appendChild(textSpan);
      
      var retryBtn = document.createElement('button');
      retryBtn.className = 'tu-retry-btn';
      retryBtn.textContent = 'Retry';
      retryBtn.addEventListener('click', function() {
        retryLastMessage(div, retryBtn);
      });
      div.appendChild(retryBtn);
    } else if (type === 'assistant') {
      // Assistant messages: linkify URLs, emails, phones + strip markdown
      div.appendChild(linkifyText(text));
    } else {
      // User messages: plain text (safe)
      div.textContent = text;
    }
    
    messages.appendChild(div);
    scrollToBottom(type === 'user'); // Force scroll on user message
    return div;
  }

  // Remove a message element
  function removeMessage(el) {
    if (el && el.parentNode) {
      el.parentNode.removeChild(el);
    }
  }

  // Set loading state
  function setLoading(loading) {
    isLoading = loading;
    sendBtn.disabled = loading;
    // Keep input enabled so user can type next message
  }

  // Retry the last failed message
  function retryLastMessage(errorEl, retryBtn) {
    if (isLoading || !lastUserMessage) return;
    
    retryBtn.disabled = true;
    removeMessage(errorEl);
    doSendMessage(lastUserMessage);
  }

  // Core send logic
  function doSendMessage(text) {
    lastUserMessage = text;
    setLoading(true);

    var loadingEl = addMessage('', 'loading', false);

    // Abort any existing request
    if (currentAbortController) {
      currentAbortController.abort();
    }
    currentAbortController = new AbortController();

    var timeoutId = setTimeout(function() {
      currentAbortController.abort();
    }, timeoutMs);

    fetch(baseUrl + '/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text, conversationId: conversationId }),
      signal: currentAbortController.signal
    })
    .then(function(response) {
      clearTimeout(timeoutId);
      if (!response.ok) {
        return response.json().catch(function() {
          return { error: 'Request failed' };
        }).then(function(data) {
          throw new Error(data.error || 'Request failed (' + response.status + ')');
        });
      }
      return response.json();
    })
    .then(function(data) {
      removeMessage(loadingEl);
      addMessage(data.reply, 'assistant', false);
      lastUserMessage = ''; // Clear on success
    })
    .catch(function(err) {
      clearTimeout(timeoutId);
      removeMessage(loadingEl);
      
      var errorMsg = 'Something went wrong. Please try again.';
      if (err.name === 'AbortError') {
        errorMsg = 'Request timed out. Check your connection and retry.';
      } else if (err.message) {
        errorMsg = err.message;
      }
      
      // Add error with retry button
      addMessage(errorMsg, 'error', true);
    })
    .finally(function() {
      currentAbortController = null;
      setLoading(false);
      input.focus();
    });
  }

  // Send message (validates and triggers send)
  function sendMessage() {
    var text = input.value.trim();
    if (!text || isLoading) return;

    input.value = '';
    autoResize();
    addMessage(text, 'user', false);
    scrollToBottom(true); // Force scroll on send
    doSendMessage(text);
  }

  // Event listeners
  sendBtn.addEventListener('click', sendMessage);

  input.addEventListener('keydown', function(e) {
    if (e.key === 'Enter') {
      if (e.shiftKey) {
        // Shift+Enter: allow newline (default behavior)
        return;
      } else {
        // Enter: send message
        e.preventDefault();
        sendMessage();
      }
    }
  });

  input.addEventListener('input', autoResize);

  // Log successful initialization
  console.log('[TradersUtopia Chat] Widget initialized. API: ' + baseUrl);
})();
