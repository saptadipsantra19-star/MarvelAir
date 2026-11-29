import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Send,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Globe,
  Trash2,
  ExternalLink,
} from 'lucide-react';
import type {
  AccessibilitySettings,
  ChatMessage,
  EnvironmentSnapshot,
  FamilyMember,
  LifestylePreferences,
} from '../types';
import { apiFetch, ApiError } from '../utils/api';
import { BotanicalLeafMark } from './BotanicalAccents';

interface AssistantViewProps {
  token: string;
  env: EnvironmentSnapshot | null;
  lifestyle: LifestylePreferences;
  familyMembers: FamilyMember[];
  accessibility: AccessibilitySettings;
  messages: ChatMessage[];
  onUpdateMessages: (next: ChatMessage[]) => void;
}

const QUICK_PROMPTS = [
  'Is it safe to exercise outdoors right now?',
  'When should I open windows to air out my home today?',
  'Explain today’s dominant pollutant and how it affects health.',
  'Suggest the cleanest commute option for my daily trip.',
  'What precautions should my family take this afternoon?',
];

export function AssistantView({
  token,
  env,
  lifestyle,
  familyMembers,
  accessibility,
  messages,
  onUpdateMessages,
}: AssistantViewProps) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const recognitionRef = useRef<any>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = transcriptRef.current;
    if (!el || messages.length === 0) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: accessibility.reducedMotion ? 'auto' : 'smooth',
    });
  }, [messages.length, loading, accessibility.reducedMotion]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch { /* ignore */ }
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function speakText(id: string, text: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speakingId === id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.replace(/[*#_`]/g, ''));
    utterance.rate = 0.98;
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(id);
    window.speechSynthesis.speak(utterance);
  }

  function toggleVoiceInput() {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setError('Voice input is not supported in this browser. You can type your question below.');
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    setError(null);
    const recognition = new SpeechRec();
    recognition.lang = 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => {
      setListening(false);
      setError('Could not access the microphone. Check browser permissions and try again.');
    };
    recognition.onresult = (event: any) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      setInput(transcript.trim());
    };

    recognitionRef.current = recognition;
    recognition.start();
  }

  async function handleSend(customPrompt?: string) {
    const text = (customPrompt ?? input).trim();
    if (!text || loading) return;
    setError(null);
    setLastFailedPrompt(null);

    const userMsg: ChatMessage = {
      id: `msg_${Date.now()}_u`,
      role: 'user',
      text,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    onUpdateMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const context = {
        location: env?.location?.name || 'Local neighborhood',
        observedAt: env?.observedAt,
        aqi: env?.airQuality?.aqi,
        uaqi: env?.airQuality?.uaqi,
        category: env?.airQuality?.category,
        pm25: env?.airQuality?.pm25,
        pm10: env?.airQuality?.pm10,
        dominantPollutant: env?.airQuality?.dominantPollutant,
        bestOutdoorWindow: env?.airQuality?.bestOutdoorWindow,
        pollutants: (env?.airQuality?.pollutants || []).map((p) => ({
          name: p.displayName,
          value: p.value,
          units: p.units,
        })),
        next12hForecast: (env?.airQuality?.hourlyForecast || []).slice(0, 12).map((h) => ({
          time: h.label,
          aqi: h.aqi,
          pm25: h.pm25,
        })),
        activeAlerts: (env?.alerts || []).map((a) => `${a.title}: ${a.message}`),
        weather: env?.weather,
        lifestyle,
        familySummary: familyMembers.map((m) => `${m.name} (${m.ageGroup}, age ${m.age}, sensitivities: ${m.sensitivities.join(', ') || 'none'})`),
      };

      const data = await apiFetch<{
        reply: string;
        sources?: Array<{ title: string; uri: string }>;
      }>('/api/ai/chat', {
        method: 'POST',
        token,
        body: {
          message: text,
          history: messages.slice(-8).map((m) => ({ role: m.role, text: m.text })),
          context,
          useWebSearch,
        },
      });

      const advisorMsg: ChatMessage = {
        id: `msg_${Date.now()}_m`,
        role: 'model',
        text: data.reply,
        timestamp: new Date().toISOString(),
        sources: data.sources,
      };

      onUpdateMessages([...nextHistory, advisorMsg]);

      if (accessibility.voiceAutoRead) {
        speakText(advisorMsg.id, advisorMsg.text);
      }
    } catch (err) {
      setLastFailedPrompt(text);
      setError(err instanceof ApiError ? err.message : 'Unable to get a response right now. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto flex flex-col h-[calc(100dvh-10.5rem)] lg:h-[calc(100dvh-8.5rem)] min-h-[400px]">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
            Personal Air Quality Advisor
          </h1>
          <p className="text-xs sm:text-sm text-[#4D5E53] dark:text-[#A6B8AC] mt-0.5">
            Tailored guidance for {env?.location?.name || 'your area'} · AQI{' '}
            <span className="font-mono tabular-nums font-medium">{env?.airQuality?.aqi ?? '—'}</span> ·{' '}
            {env?.weather?.condition || 'Local weather'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setUseWebSearch((v) => !v)}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              useWebSearch
                ? 'bg-[#23533A] text-white border-[#23533A] dark:bg-[#68B388] dark:text-[#111814] dark:border-[#68B388]'
                : 'bg-white dark:bg-[#18221D] text-[#3B4C41] dark:text-[#C8D6CD] border-[#DCE0D3] dark:border-[#2B3B32]'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Local Web Advisories: {useWebSearch ? 'On' : 'Off'}</span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => onUpdateMessages([])}
              className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl border border-[#DCE0D3] dark:border-[#2B3B32] bg-white dark:bg-[#18221D] text-[#55675C] dark:text-[#9CB0A3] hover:text-[#9B222C] transition-colors flex items-center justify-center"
              aria-label="Clear conversation"
              title="Clear conversation"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Chat Transcript Container */}
      <div
        ref={transcriptRef}
        className="flex-1 min-h-0 organic-card rounded-3xl p-4 sm:p-6 overflow-y-auto overscroll-contain space-y-5"
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-3 py-6">
            <BotanicalLeafMark className="w-11 h-11 mb-3" />
            <h2 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC] mb-1.5">
              How can I help with today’s air?
            </h2>
            <p className="text-sm text-[#4D5E53] dark:text-[#A6B8AC] max-w-md mb-6">
              Ask about outdoor workouts, window ventilation, household sensitivities, or cleaner commute choices—by typing or using your voice.
            </p>
            <div className="w-full max-w-2xl grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleSend(q)}
                  className="min-h-[46px] px-4 py-3 rounded-2xl bg-[#FAF9F5] dark:bg-[#131C17] border border-[#E4E6DC] dark:border-[#2B3B32] hover:border-[#23533A] dark:hover:border-[#68B388] text-xs sm:text-sm text-[#2A3B31] dark:text-[#DCE6DF] transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3.5 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#23533A] text-white dark:bg-[#6DC090] dark:text-[#0C1611]'
                      : 'bg-[#F4F3EC] dark:bg-white/[0.06] dark:backdrop-blur-md text-[#1A241E] dark:text-[#F1F4EC] border border-[#E4E6DC] dark:border-white/12'
                  }`}
                >
                  {msg.role === 'model' ? (
                    <FormattedAdvisorText text={msg.text} />
                  ) : (
                    <div className="whitespace-pre-wrap">{msg.text}</div>
                  )}

                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-[#DCE0D3] dark:border-[#31453A] space-y-1">
                      <p className="text-[11px] font-medium text-[#55675C] dark:text-[#9CB0A3]">
                        Referenced sources
                      </p>
                      <div className="flex flex-wrap gap-x-3 gap-y-1">
                        {msg.sources.map((src) => (
                          <a
                            key={src.uri}
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-[#23533A] dark:text-[#84CAA1] hover:underline inline-flex items-center gap-1"
                          >
                            <span>{src.title}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  <div
                    className={`mt-2 flex items-center justify-between gap-3 text-[11px] ${
                      msg.role === 'user'
                        ? 'text-white/75 dark:text-[#111814]/70'
                        : 'text-[#617367] dark:text-[#95A99C]'
                    }`}
                  >
                    <span>
                      {new Date(msg.timestamp).toLocaleTimeString([], {
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </span>
                    {msg.role === 'model' && (
                      <button
                        type="button"
                        onClick={() => speakText(msg.id, msg.text)}
                        className="inline-flex items-center gap-1 hover:text-[#23533A] dark:hover:text-[#7AC69B] font-medium"
                        aria-label={speakingId === msg.id ? 'Stop reading' : 'Read aloud'}
                      >
                        {speakingId === msg.id ? (
                          <>
                            <VolumeX className="w-3.5 h-3.5" />
                            <span>Stop</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>Listen</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="rounded-2xl px-4 py-3 bg-[#F4F3EC] dark:bg-[#202D26] border border-[#E4E6DC] dark:border-[#2C3E34] text-sm text-[#4D5E53] dark:text-[#A6B8AC]">
                  Preparing personalized guidance...
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-2 flex items-center justify-between gap-3 rounded-xl bg-[#FCF0F1] dark:bg-[#32171A]/90 border border-[#E8B4B8] dark:border-[#6E2A31] px-3.5 py-2 text-xs text-[#9B222C] dark:text-[#F29BA2]"
        >
          <span>{error}</span>
          {lastFailedPrompt && (
            <button
              type="button"
              onClick={() => handleSend(lastFailedPrompt)}
              className="font-semibold underline shrink-0"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="mt-3 flex items-center gap-2"
      >
        <button
          type="button"
          onClick={toggleVoiceInput}
          className={`min-h-[48px] min-w-[48px] rounded-2xl border flex items-center justify-center transition-colors shrink-0 ${
            listening
              ? 'bg-[#B4232E] text-white border-[#B4232E]'
              : 'bg-white dark:bg-[#18221D] border-[#DCE0D3] dark:border-[#2B3B32] text-[#23533A] dark:text-[#68B388] hover:border-[#23533A]'
          }`}
          aria-label={listening ? 'Stop voice input' : 'Speak your question'}
          title={listening ? 'Stop listening' : 'Speak your question'}
        >
          {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={listening ? 'Listening to your voice...' : 'Ask about outdoor air, ventilation, travel, or health...'}
          className="flex-1 min-h-[48px] px-4 py-2.5 rounded-2xl bg-white dark:bg-[#18221D] border border-[#DCE0D3] dark:border-[#2B3B32] text-sm text-[#1A241E] dark:text-[#F1F4EC] placeholder:text-[#7E8F84] focus:outline-none focus:ring-2 focus:ring-[#23533A] dark:focus:ring-[#68B388]"
        />

        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="min-h-[48px] px-5 rounded-2xl bg-[#23533A] hover:bg-[#1B422D] dark:bg-[#68B388] dark:hover:bg-[#7BC198] text-white dark:text-[#111814] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 shrink-0"
          aria-label="Send question"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </div>
  );
}

function renderInlineBold(line: string): React.ReactNode {
  const segments = line.split(/(\*\*[^*]+\*\*)/g);
  return segments.map((seg, i) => {
    if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
      return (
        <strong key={i} className="font-semibold text-[#132219] dark:text-white">
          {seg.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={i}>{seg}</React.Fragment>;
  });
}

function FormattedAdvisorText({ text }: { text: string }) {
  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`ul-${keyPrefix}`} className="list-disc pl-5 space-y-1 my-1.5">
        {listItems.map((item, idx) => (
          <li key={idx} className="leading-relaxed">
            {renderInlineBold(item)}
          </li>
        ))}
      </ul>,
    );
    listItems = [];
  };

  lines.forEach((rawLine, index) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushList(`empty-${index}`);
      return;
    }

    const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      listItems.push(bulletMatch[1]);
      return;
    }

    flushList(`line-${index}`);

    const headingMatch = trimmed.match(/^#{1,4}\s+(.*)$/);
    if (headingMatch) {
      blocks.push(
        <h4
          key={`h-${index}`}
          className="font-semibold text-sm text-[#1A241E] dark:text-[#F2F7F3] mt-3 first:mt-0 mb-1"
        >
          {renderInlineBold(headingMatch[1])}
        </h4>,
      );
      return;
    }

    blocks.push(
      <p key={`p-${index}`} className="my-1.5 first:mt-0 last:mb-0 leading-relaxed">
        {renderInlineBold(trimmed)}
      </p>,
    );
  });

  flushList('end');

  return <div className="space-y-0.5">{blocks}</div>;
}
