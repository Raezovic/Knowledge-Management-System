import {
  ArrowUpRight,
  Brain,
  ChatsCircle,
  Compass,
  FileText,
  PaperPlaneRight,
  Sparkle,
  SpinnerGap,
  TrendUp,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import React, { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  api,
  streamRagChatQuery,
  type RetrievedChunkCitation,
  type SqlMetricSummary,
} from '../lib/api.js';
import type { ActiveCitation } from './CitationDrawer.js';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: RetrievedChunkCitation[];
  sqlMetrics?: SqlMetricSummary[];
  modelUsed?: string;
  isStreaming?: boolean;
}

interface ChatViewProps {
  onSelectCitation: (citation: ActiveCitation) => void;
}

const DEFAULT_FALLBACK_QUESTIONS = [
  'What are the top priorities, wins, and bottlenecks across our company archive right now?',
  'Summarize our latest financial ledger performance and key action items.',
  'What operational or customer risks should leadership focus on this week?',
];

export function ChatView({ onSelectCitation }: ChatViewProps) {
  const [question, setQuestion] = useState('');
  const [deepAnalysis, setDeepAnalysis] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  // Pull the tenant's actual indexed documents, SQL metrics, and latest briefing from TanStack Query cache (0 AI tokens!)
  const docsQuery = useQuery({
    queryKey: ['documents'],
    queryFn: api.getDocuments,
  });

  const metricsQuery = useQuery({
    queryKey: ['metricsSummary'],
    queryFn: api.getMetricsSummary,
  });

  const briefingQuery = useQuery({
    queryKey: ['briefings', 'latest'],
    queryFn: api.getLatestBriefing,
  });

  /**
   * Dynamically generates context-aware suggested questions tailored to the exact
   * documents, KPIs, and briefing risks currently stored in this company's PostgreSQL vault
   * — using 0 Gemini API tokens!
   */
  const dynamicSuggestedQuestions = useMemo(() => {
    const suggestions: string[] = [];
    const docs = docsQuery.data?.documents ?? [];
    const metrics = metricsQuery.data?.metricsSummary ?? [];
    const latestBriefing = briefingQuery.data?.briefing;

    // 1. If the company has uploaded financial/KPI spreadsheets, build a question naming their actual KPIs!
    if (metrics.length > 0) {
      const kpiNames = metrics
        .slice(0, 2)
        .map((m) => m.metricLabel.replace(/_/g, ' '))
        .join(' and ');
      suggestions.push(
        `How did our ${kpiNames} perform across recent periods, and what drove those numbers?`
      );
    }

    // 2. If the company has an active risk in their Morning Dispatch, suggest drilling into it
    if (latestBriefing && latestBriefing.risksAndAnomalies.length > 0) {
      const topRisk = latestBriefing.risksAndAnomalies[0]!;
      suggestions.push(
        `Give me a root-cause breakdown and action plan for "${topRisk.title}".`
      );
    }

    // 3. If the company has uploaded specific documents or memos, build a question referencing the most recent one
    const latestNoteOrDoc = docs.find((d) => d.sourceType !== 'CSV' && d.sourceType !== 'XLSX') ?? docs[0];
    if (latestNoteOrDoc) {
      suggestions.push(
        `What are the key takeaways, commercial impacts, and action items inside "${latestNoteOrDoc.title}"?`
      );
    }

    // 4. Cross-archive synthesis question if there are multiple items
    if (docs.length > 1 && suggestions.length < 3) {
      suggestions.push(
        `Synthesize the biggest wins and leadership commitments across our ${docs.length} archived records.`
      );
    }

    // Pad with general executive inquiries if the vault is brand new / empty
    for (const fallback of DEFAULT_FALLBACK_QUESTIONS) {
      if (suggestions.length >= 3) break;
      if (!suggestions.includes(fallback)) {
        suggestions.push(fallback);
      }
    }

    return suggestions.slice(0, 3);
  }, [docsQuery.data, metricsQuery.data, briefingQuery.data]);

  const handleAsk = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || isStreaming) return;

    const userMsgId = crypto.randomUUID();
    const assistantMsgId = crypto.randomUUID();

    setQuestion('');
    setIsStreaming(true);

    setMessages((prev) => [
      ...prev,
      { id: userMsgId, role: 'user', content: trimmed },
      {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        citations: [],
        sqlMetrics: [],
        isStreaming: true,
      },
    ]);

    await streamRagChatQuery({
      question: trimmed,
      deepAnalysis,
      onContext: (ctx) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? { ...m, citations: ctx.citations, sqlMetrics: ctx.sqlMetrics }
              : m
          )
        );
      },
      onToken: (tokenText) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? { ...m, content: m.content + tokenText }
              : m
          )
        );
      },
      onDone: (meta) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? { ...m, isStreaming: false, modelUsed: meta.modelUsed }
              : m
          )
        );
        setIsStreaming(false);
      },
      onError: (errMsg) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: `**Error:** ${errMsg}`,
                  isStreaming: false,
                }
              : m
          )
        );
        setIsStreaming(false);
      },
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="bg-white border-2 border-palette-creamWarm rounded-3xl shadow-editorial flex flex-col min-h-[640px] overflow-hidden"
    >
      {/* Top Bar */}
      <div className="px-7 py-5 bg-palette-cream/60 border-b border-palette-creamWarm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-palette-navy text-palette-cream flex items-center justify-center shadow-sm">
            <ChatsCircle weight="duotone" className="w-6 h-6 text-palette-coral" />
          </div>
          <div>
            <h2 className="font-serif text-lg font-semibold text-palette-navy">
              Consult Your Chief of Staff
            </h2>
            <p className="text-xs text-palette-umber">
              Answers are synthesized across your notes, reports, and exact spreadsheet
              figures
            </p>
          </div>
        </div>

        {/* Deep Strategy Mode Toggle */}
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-palette-navy cursor-pointer bg-white border border-palette-umber/25 px-4 py-2 rounded-2xl hover:border-palette-coral transition-colors shadow-2xs">
          <input
            type="checkbox"
            checked={deepAnalysis}
            onChange={(e) => setDeepAnalysis(e.target.checked)}
            className="rounded border-palette-umber text-palette-coral focus:ring-palette-coral"
          />
          <Brain weight="duotone" className="w-4 h-4 text-palette-coral" />
          <span>Deep Strategy Mode</span>
        </label>
      </div>

      {/* Conversation Transcript Area */}
      <div className="flex-1 p-7 space-y-6 overflow-y-auto max-h-[520px]">
        {messages.length === 0 ? (
          <div className="py-10 max-w-xl mx-auto text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-palette-cream border border-palette-umber/20 text-palette-coral flex items-center justify-center mx-auto">
              <Compass weight="duotone" className="w-8 h-8" />
            </div>
            <div>
              <h3 className="font-serif text-2xl font-semibold text-palette-navy">
                What would you like to explore today?
              </h3>
              <p className="text-xs text-palette-umber mt-1.5 leading-relaxed">
                Ask about revenue trajectories, operational bottlenecks, or team
                commitments. Every answer includes clickable footnotes from your archive.
              </p>
            </div>
            <div className="space-y-2.5 pt-2 text-left">
              <div className="text-xs font-semibold text-palette-umber text-center uppercase tracking-wider">
                Tailored to Your Archive & Ledger
              </div>
              {dynamicSuggestedQuestions.map((q) => (
                <motion.button
                  whileHover={{ x: 4 }}
                  key={q}
                  type="button"
                  onClick={() => void handleAsk(q)}
                  className="w-full text-left p-4 text-xs font-semibold bg-palette-creamSoft hover:bg-palette-cream border border-palette-creamWarm rounded-2xl text-palette-navy transition-all flex items-center justify-between group cursor-pointer"
                >
                  <span>{q}</span>
                  <ArrowUpRight
                    weight="bold"
                    className="w-4 h-4 text-palette-umber group-hover:text-palette-coral shrink-0"
                  />
                </motion.button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              key={msg.id}
              className={`flex flex-col ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-3xl w-full rounded-3xl p-6 ${
                  msg.role === 'user'
                    ? 'bg-palette-navy text-palette-cream shadow-md'
                    : 'bg-palette-creamSoft border-2 border-palette-creamWarm text-palette-navy'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold opacity-85 mb-2.5">
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkle weight="duotone" className="w-3.5 h-3.5 text-palette-coral" />
                    {msg.role === 'user' ? 'Your Inquiry' : 'Vespera Chief of Staff'}
                  </span>
                  {msg.isStreaming && (
                    <span className="inline-flex items-center gap-1.5 text-palette-coral bg-white px-3 py-0.5 rounded-full border border-palette-coral/30">
                      <SpinnerGap weight="bold" className="w-3.5 h-3.5 animate-spin" />
                      Reading archive...
                    </span>
                  )}
                </div>

                <div className="prose prose-sm max-w-none text-sm leading-relaxed">
                  <ReactMarkdown>{msg.content}</ReactMarkdown>
                </div>

                {/* Clickable Proof & Sources Bar */}
                {msg.role === 'assistant' &&
                  ((msg.citations && msg.citations.length > 0) ||
                    (msg.sqlMetrics && msg.sqlMetrics.length > 0)) && (
                    <div className="mt-5 pt-4 border-t border-palette-creamWarm space-y-2.5">
                      <div className="text-xs font-semibold text-palette-umber">
                        Verified Footnotes (click any tag to open the original source):
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {msg.citations?.map((cit) => (
                          <button
                            key={cit.chunkId}
                            type="button"
                            onClick={() =>
                              onSelectCitation({
                                id: cit.citationId,
                                title: cit.documentTitle,
                                sourceType: cit.sourceType,
                                snippet: cit.snippet,
                                capturedAt: cit.capturedAtIso,
                                similarityScore: cit.similarityScore,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white hover:bg-palette-navy hover:text-palette-cream text-palette-navy border border-palette-umber/25 rounded-xl shadow-2xs transition-all cursor-pointer"
                          >
                            <FileText
                              weight="duotone"
                              className="w-3.5 h-3.5 text-palette-coral"
                            />
                            <span>{cit.documentTitle}</span>
                            <ArrowUpRight weight="bold" className="w-3 h-3 opacity-70" />
                          </button>
                        ))}

                        {msg.sqlMetrics?.map((metric) => (
                          <button
                            key={metric.metricKey}
                            type="button"
                            onClick={() =>
                              onSelectCitation({
                                id: `LEDGER`,
                                title: `Financial Ledger: ${metric.metricLabel}`,
                                sourceType: 'METRIC',
                                snippet: [
                                  `Metric: ${metric.metricLabel}`,
                                  `Latest Recorded Figure: ${metric.latestValue ?? metric.averageValue} ${metric.unit}`,
                                  `Period-over-Period Change: ${
                                    metric.deltaPercent !== null &&
                                    metric.deltaPercent !== undefined
                                      ? `${metric.deltaPercent > 0 ? '+' : ''}${metric.deltaPercent}%`
                                      : 'N/A'
                                  }`,
                                  `Cumulative Total: ${metric.totalSum} ${metric.unit}`,
                                  `Average Across Periods: ${metric.averageValue} ${metric.unit}`,
                                  `Number of Periods Tracked: ${metric.dataPoints}`,
                                ].join('\n'),
                                capturedAt: metric.latestPeriod,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-palette-sage/30 hover:bg-palette-navy hover:text-palette-cream text-palette-navy border border-palette-sage rounded-xl transition-all cursor-pointer"
                          >
                            <TrendUp weight="duotone" className="w-3.5 h-3.5" />
                            <span className="capitalize">
                              Ledger: {metric.metricLabel.replace(/_/g, ' ')}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
              </div>
            </motion.div>
          ))
        )}
      </div>

      {/* Bottom Query Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleAsk(question);
        }}
        className="p-4 bg-palette-cream/50 border-t border-palette-creamWarm flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          disabled={isStreaming}
          placeholder="Ask any question across your meeting notes, PDFs, or spreadsheets..."
          className="flex-1 px-4 py-3 text-sm bg-white border border-palette-sage/60 rounded-2xl focus:outline-none focus:border-palette-navy"
        />
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          type="submit"
          disabled={isStreaming || question.trim().length < 3}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-palette-coral hover:bg-palette-coralHover text-white text-xs font-semibold rounded-2xl shadow-md disabled:opacity-50 transition-all cursor-pointer shrink-0"
        >
          {isStreaming ? (
            <SpinnerGap weight="bold" className="w-4 h-4 animate-spin" />
          ) : (
            <PaperPlaneRight weight="duotone" className="w-4 h-4" />
          )}
          Ask Chief of Staff
        </motion.button>
      </form>
    </motion.div>
  );
}
