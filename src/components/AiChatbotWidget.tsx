import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bot,
  Check,
  Copy,
  Info,
  Maximize2,
  Minimize2,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  model?: string;
}

export interface AiChatbotWidgetProps {
  open: boolean;
  onToggleOpen: (open: boolean) => void;
  messages: ChatMessage[];
  input: string;
  onInputChange: (val: string) => void;
  typing: boolean;
  onSend: (overrideText?: string) => void;
  onClearChat: () => void;
  activeTab: string;
  constScope?: string | null;
  apiNotice?: string | null;
  offsetAboveCompareBar?: boolean;
}

function getTabQuickPrompts(activeTab: string, constScope?: string | null): string[] {
  if (constScope) {
    return [
      `How is ${constScope} performing overall?`,
      `Show stalled projects in ${constScope}`,
      'What are the top transparency gaps right now?',
    ];
  }
  switch (activeTab) {
    case 'constituencies':
      return [
        'How is Bangweulu constituency performing?',
        'Rank top constituencies by transparency',
        'Which province has highest disbursement?',
      ];
    case 'analytics':
      return [
        'Compare all 10 provinces by disbursement',
        'Show sector budget split and stalled counts',
        'How many whistleblower reports are escalated to ACC?',
      ];
    case 'requests':
      return [
        'How many community project requests are pending?',
        'How is request eligibility checked under CDF Act?',
        'Show stalled projects by province',
      ];
    case 'support':
      return [
        'How do citizens apply for CDF bursaries and grants?',
        'What are typical CDF grant limits?',
        'Summarize live empowerment applications',
      ];
    case 'admin':
      return [
        'Which projects have stalled disbursements?',
        'Summarize ACC escalations and risk alerts',
        'Give me the exact national totals right now',
      ];
    default:
      return [
        'Give me the national CDF totals right now',
        'Show stalled projects and funds blocked',
        'How is Mandevu constituency performing?',
      ];
  }
}

/**
 * Safely renders inline **bold** segments without raw markdown noise or innerHTML injection.
 */
function renderInlineText(line: string): React.ReactNode {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderFormattedAssistantMessage(text: string): React.ReactNode {
  const clean = (text || '')
    .replace(/^#+\s*/gm, '')
    .trim();
  const lines = clean.split('\n');

  return (
    <div className="space-y-1.5">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;
        const isBullet = /^[•\-*]\s+/.test(line);
        if (isBullet) {
          const content = line.replace(/^[•\-*]\s+/, '');
          return (
            <div key={idx} className="flex items-start gap-1.5 pl-0.5">
              <span className="text-forest font-bold mt-0.5">•</span>
              <span className="flex-1 leading-relaxed">{renderInlineText(content)}</span>
            </div>
          );
        }
        return (
          <p key={idx} className="leading-relaxed">
            {renderInlineText(line)}
          </p>
        );
      })}
    </div>
  );
}

export const AiChatbotWidget: React.FC<AiChatbotWidgetProps> = ({
  open,
  onToggleOpen,
  messages,
  input,
  onInputChange,
  typing,
  onSend,
  onClearChat,
  activeTab,
  constScope,
  apiNotice,
  offsetAboveCompareBar = false,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, typing, open]);

  const handleCopy = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx((curr) => (curr === idx ? null : curr)), 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const quickPrompts = getTabQuickPrompts(activeTab, constScope);

  return (
    <div
      className={`fixed right-4 md:right-6 z-50 transition-all ${
        offsetAboveCompareBar && !open ? 'bottom-24 md:bottom-6' : 'bottom-6'
      }`}
    >
      <AnimatePresence mode="wait" initial={false}>
        {!open ? (
          <motion.button
            key="chatbot-launcher"
            type="button"
            data-testid="chatbot-open-btn"
            onClick={() => onToggleOpen(true)}
            initial={{ opacity: 0, scale: 0.9, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 8 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.97 }}
            className="bg-forest hover:bg-leaf text-white rounded-full px-4 py-3.5 shadow-xl flex items-center gap-2 cursor-pointer transition-colors border border-emerald-700/40"
            title="Ask CDF Intelligent Advisor"
            aria-label="Open CDF Intelligent Advisor"
          >
            <Bot className="w-5 h-5" />
            <span className="text-xs font-semibold hidden sm:inline">CDF AI Advisor</span>
          </motion.button>
        ) : (
          <motion.div
            key="chatbot-window"
            data-testid="chatbot-panel"
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className={`${
              expanded ? 'w-[92vw] sm:w-[480px] h-[600px]' : 'w-80 sm:w-96 h-[500px]'
            } max-h-[85vh] bg-white border border-bo rounded-2xl shadow-2xl overflow-hidden flex flex-col origin-bottom-right transition-[width,height] duration-200`}
          >
          {/* Header */}
          <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between border-b border-slate-800 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-forest text-white flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h4 className="font-bold text-xs truncate">CDF Intelligent Advisor</h4>
                <p className="text-[11px] text-slate-300 truncate">
                  {constScope ? `Scope: ${constScope}` : 'Live National CDF Registry'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                data-testid="chatbot-reset-btn"
                onClick={onClearChat}
                title="Reset conversation"
                className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-testid="chatbot-expand-btn"
                onClick={() => setExpanded((prev) => !prev)}
                title={expanded ? 'Compact size' : 'Expand chat window'}
                className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer transition-colors"
              >
                {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                data-testid="chatbot-close-btn"
                onClick={() => onToggleOpen(false)}
                title="Close advisor"
                className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {apiNotice && (
            <div
              data-testid="chatbot-api-notice"
              className="px-3.5 py-2 bg-amber-50 border-b border-amber-200 text-[11px] text-amber-900 flex items-start gap-2 shrink-0"
            >
              <Info className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
              <span>{apiNotice}</span>
            </div>
          )}

          {/* Chat Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50">
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs ${
                    msg.role === 'user'
                      ? 'bg-forest text-white rounded-br-none'
                      : 'bg-white text-ink border border-bo rounded-bl-none shadow-sm'
                  }`}
                >
                  {msg.role === 'assistant' ? (
                    <div className="space-y-2">
                      {renderFormattedAssistantMessage(msg.text)}
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[10px] text-mu">
                        <span>{msg.model ? `Gemini (${msg.model})` : 'Verified Registry'}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(msg.text, i)}
                          className="inline-flex items-center gap-1 hover:text-ink cursor-pointer"
                          title="Copy answer"
                        >
                          {copiedIdx === i ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span className="text-emerald-700">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="whitespace-pre-line leading-relaxed">{msg.text}</div>
                  )}
                </div>
              </div>
            ))}
            {typing && (
              <div className="flex justify-start">
                <div className="bg-white text-mu border border-bo rounded-2xl rounded-bl-none px-3.5 py-2 text-xs shadow-sm flex items-center gap-2">
                  <span className="animate-spin inline-block w-3.5 h-3.5 border-2 border-forest border-t-transparent rounded-full" />
                  <span>Checking live CDF figures...</span>
                </div>
              </div>
            )}
          </div>

          {/* Tab-Aware Quick Prompts */}
          <div className="px-3 py-2 bg-slate-100 border-t border-bo flex gap-1.5 overflow-x-auto whitespace-nowrap shrink-0">
            {quickPrompts.map((q) => (
              <button
                key={q}
                type="button"
                disabled={typing}
                onClick={() => onSend(q)}
                className="bg-white hover:bg-emerald-50 border border-bo rounded-lg px-2.5 py-1 text-[11px] font-medium text-ink hover:text-forest cursor-pointer transition-colors disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Input Footer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!typing && input.trim()) onSend();
            }}
            className="p-2.5 border-t border-bo flex gap-2 bg-white shrink-0"
          >
            <input
              type="text"
              data-testid="chatbot-input"
              placeholder="Ask about any project, MP, province, or totals..."
              value={input}
              onChange={(e) => onInputChange(e.target.value)}
              className="flex-1 bg-slate-50 border border-bo rounded-xl px-3 py-2 text-xs text-ink focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest/30 focus:border-forest"
            />
            <button
              type="submit"
              data-testid="chatbot-send-btn"
              disabled={typing || !input.trim()}
              className="bg-forest hover:bg-leaf text-white font-semibold text-xs px-3.5 py-2 rounded-xl cursor-pointer transition-colors inline-flex items-center gap-1 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          </form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
