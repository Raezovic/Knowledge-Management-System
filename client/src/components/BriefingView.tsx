import {
  ArrowUpRight,
  CalendarBlank,
  Check,
  CheckCircle,
  ClockCounterClockwise,
  Compass,
  Copy,
  Fire,
  LightbulbFilament,
  Newspaper,
  NotePencil,
  Quotes,
  SealCheck,
  SpinnerGap,
  SunHorizon,
  TrendUp,
  WarningDiamond,
} from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import React, { useState } from 'react';
import { api, type BriefingCitation, type ExecutiveBriefing } from '../lib/api.js';
import { formatIsoDate, getTimeOfDayGreeting } from '../lib/utils.js';
import type { ActiveCitation } from './CitationDrawer.js';

interface BriefingViewProps {
  userName: string;
  onSelectCitation: (citation: ActiveCitation) => void;
  onOpenQuickDump: () => void;
}

const staggerContainer = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
    },
  },
};

const fadeUpCard = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: 'easeOut' } },
};

export function BriefingView({
  userName,
  onSelectCitation,
  onOpenQuickDump,
}: BriefingViewProps) {
  const queryClient = useQueryClient();
  const [copiedDispatch, setCopiedDispatch] = useState(false);
  const [selectedBriefingId, setSelectedBriefingId] = useState<string>('latest');

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['briefings', 'latest'],
    queryFn: api.getLatestBriefing,
  });

  const historicalQuery = useQuery({
    queryKey: ['briefings', 'detail', selectedBriefingId],
    queryFn: () => api.getBriefingById(selectedBriefingId),
    enabled: selectedBriefingId !== 'latest',
  });

  const handleCopyBriefing = async (b: ExecutiveBriefing) => {
    const markdown = [
      `# ${b.title}`,
      `**Executive Lead:** ${b.executiveSummary}`,
      '',
      '## Key Wins & Momentum',
      ...b.keyWins.map(
        (w) => `- **${w.title}** ${w.metricImpact ? `(${w.metricImpact})` : ''}: ${w.summary}`
      ),
      '',
      '## Watchlist & Bottlenecks',
      ...b.risksAndAnomalies.map(
        (r) => `- **[${r.severity}] ${r.title}**: ${r.summary}`
      ),
      '',
      '## Leadership Action Plan',
      ...b.actionItems.map(
        (a) => `- **[${a.priority}] ${a.task}** (Lead: ${a.ownerRole}) — ${a.rationale}`
      ),
    ].join('\n');

    await navigator.clipboard.writeText(markdown);
    setCopiedDispatch(true);
    setTimeout(() => setCopiedDispatch(false), 2200);
  };

  const generateMutation = useMutation({
    mutationFn: () => api.generateBriefing(true),
    onSuccess: () => {
      setSelectedBriefingId('latest');
      void queryClient.invalidateQueries({ queryKey: ['briefings', 'latest'] });
    },
  });

  const openCitation = (c: BriefingCitation, idx: number) => {
    onSelectCitation({
      id: `PROOF-${idx + 1}`,
      title: c.sourceTitle,
      sourceType: c.sourceType,
      snippet: c.snippet,
      capturedAt: c.capturedAt,
    });
  };

  const firstName = userName.split(' ')[0] || 'Founder';

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-44 bg-palette-cream/60 border border-palette-sage/30 rounded-3xl p-6" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="h-80 bg-white border border-palette-creamWarm rounded-3xl" />
          <div className="h-80 bg-white border border-palette-creamWarm rounded-3xl" />
          <div className="h-80 bg-white border border-palette-creamWarm rounded-3xl" />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="bg-palette-coral/10 border-2 border-palette-coral/30 rounded-3xl p-6 text-sm text-palette-navy">
        Could not load your morning dispatch:{' '}
        {error instanceof Error ? error.message : 'Unknown error'}
      </div>
    );
  }

  const briefing =
    selectedBriefingId === 'latest'
      ? data?.briefing
      : (historicalQuery.data?.briefing ?? data?.briefing);
  const historyList = data?.history ?? [];
  const timeGreeting = getTimeOfDayGreeting();

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="show"
      className="space-y-7"
    >
      {/* Bespoke Editorial Masthead Banner (#244855 Petrol Navy + Custom Sunburst SVG Graphic) */}
      <motion.div
        variants={fadeUpCard}
        className="relative overflow-hidden bg-palette-navy text-palette-cream rounded-3xl p-7 sm:p-9 shadow-editorial border border-palette-navyLight"
      >
        {/* Custom Editorial Decorative Graphic */}
        <svg
          className="absolute right-0 bottom-0 w-96 h-96 opacity-20 pointer-events-none"
          viewBox="0 0 400 400"
          fill="none"
        >
          <circle cx="320" cy="320" r="190" stroke="#FBE9D0" strokeWidth="1.5" />
          <circle
            cx="320"
            cy="320"
            r="140"
            stroke="#90AEAD"
            strokeWidth="2"
            strokeDasharray="8 8"
          />
          <circle cx="320" cy="320" r="90" fill="#E64833" fillOpacity="0.45" />
          <path
            d="M40 360 Q 190 200 350 250"
            stroke="#90AEAD"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-palette-umber/50 border border-palette-cream/20 text-palette-cream text-xs font-medium">
              <SunHorizon weight="duotone" className="w-4 h-4 text-palette-coral" />
              <span className="tracking-wide uppercase text-[11px] font-semibold">
                Morning Executive Dispatch
              </span>
              {briefing && (
                <>
                  <span className="opacity-50">•</span>
                  <span className="inline-flex items-center gap-1 text-palette-cream">
                    <CalendarBlank weight="duotone" className="w-3.5 h-3.5" />
                    {formatIsoDate(briefing.createdAt)}
                  </span>
                </>
              )}
            </div>

            <h1 className="font-serif text-2xl sm:text-4xl font-semibold tracking-tight text-palette-cream leading-tight">
              {timeGreeting}, {firstName}. Here is the state of your business.
            </h1>

            <p className="text-sm text-palette-sageLight/90 leading-relaxed max-w-xl">
              Distilled from your recent team notes, uploaded reports, and live
              spreadsheet figures—with every insight linked directly to its original
              proof.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {historyList.length > 1 && (
              <div className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-palette-navyDark/70 border border-palette-cream/20 rounded-2xl text-xs text-palette-cream">
                <ClockCounterClockwise
                  weight="duotone"
                  className="w-4 h-4 text-palette-sage shrink-0"
                />
                <select
                  aria-label="Select Past Dispatch Edition"
                  value={selectedBriefingId}
                  onChange={(e) => setSelectedBriefingId(e.target.value)}
                  className="bg-transparent text-palette-cream text-xs font-semibold focus:outline-none cursor-pointer"
                >
                  <option value="latest" className="bg-palette-navy text-palette-cream">
                    Latest Edition ({formatIsoDate(historyList[0]!.createdAt)})
                  </option>
                  {historyList.slice(1).map((item, idx) => (
                    <option
                      key={item.id}
                      value={item.id}
                      className="bg-palette-navy text-palette-cream"
                    >
                      Past Issue #{historyList.length - 1 - idx} —{' '}
                      {formatIsoDate(item.createdAt)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <motion.button
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={onOpenQuickDump}
              className="inline-flex items-center gap-2 px-4 py-3 bg-palette-cream/10 hover:bg-palette-cream/20 text-palette-cream border border-palette-cream/25 text-xs font-semibold rounded-2xl backdrop-blur-xs transition-all cursor-pointer"
            >
              <NotePencil weight="duotone" className="w-4 h-4 text-palette-coral" />
              <span>Jot Quick Note</span>
              <kbd className="ml-1 px-1.5 py-0.5 bg-palette-navyDark rounded text-[10px] font-mono text-palette-cream">
                ⌘K
              </kbd>
            </motion.button>

            <motion.button
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              disabled={generateMutation.isPending}
              onClick={() => generateMutation.mutate()}
              className="inline-flex items-center gap-2 px-5 py-3 bg-palette-coral hover:bg-palette-coralHover text-white text-xs font-semibold rounded-2xl shadow-lg disabled:opacity-50 transition-all cursor-pointer"
            >
              {generateMutation.isPending ? (
                <>
                  <SpinnerGap weight="bold" className="w-4 h-4 animate-spin" />
                  Composing Dispatch...
                </>
              ) : (
                <>
                  <Newspaper weight="duotone" className="w-4 h-4" />
                  Publish Fresh Dispatch
                </>
              )}
            </motion.button>
          </div>
        </div>
      </motion.div>

      {!briefing ? (
        /* Warm Illustrated Empty State */
        <motion.div
          variants={fadeUpCard}
          className="bg-white border-2 border-palette-creamWarm rounded-3xl p-12 text-center max-w-xl mx-auto shadow-editorial"
        >
          <div className="w-16 h-16 rounded-2xl bg-palette-cream text-palette-coral flex items-center justify-center mx-auto mb-4 border border-palette-umber/15">
            <Compass weight="duotone" className="w-9 h-9" />
          </div>
          <h3 className="font-serif text-2xl font-semibold text-palette-navy mb-2">
            Your First Morning Dispatch Awaits
          </h3>
          <p className="text-sm text-palette-umber leading-relaxed mb-6">
            Click below and Vespera will read your latest notes and spreadsheets to
            prepare an editorial summary of your wins, watchlist items, and team
            priorities.
          </p>
          <button
            type="button"
            disabled={generateMutation.isPending}
            onClick={() => generateMutation.mutate()}
            className="inline-flex items-center gap-2 px-6 py-3 bg-palette-coral hover:bg-palette-coralHover text-white text-sm font-semibold rounded-2xl shadow-md transition-all cursor-pointer"
          >
            <Newspaper weight="duotone" className="w-4 h-4" />
            Compose First Morning Dispatch
          </button>
        </motion.div>
      ) : (
        <>
          {/* Editorial Lead Summary Card (#FBE9D0 Warm Cream Accent) */}
          <motion.div
            variants={fadeUpCard}
            className="bg-gradient-to-br from-palette-cream via-palette-creamSoft to-white border-2 border-palette-creamWarm rounded-3xl p-7 shadow-editorial relative overflow-hidden"
          >
            <Quotes
              weight="duotone"
              className="absolute right-6 top-4 w-20 h-20 text-palette-umber/10 pointer-events-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-palette-umber bg-white/80 px-3.5 py-1 rounded-full border border-palette-umber/20">
                <SealCheck weight="duotone" className="w-4 h-4 text-palette-coral" />
                Chief of Staff Editorial Lead
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs text-palette-umber font-medium hidden sm:inline">
                  Select any footnote below to inspect the original document
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyBriefing(briefing)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold bg-white hover:bg-palette-navy hover:text-palette-cream text-palette-navy border border-palette-umber/25 rounded-full transition-colors cursor-pointer"
                  title="Copy full Morning Dispatch to share in Slack, WhatsApp, or Email"
                >
                  {copiedDispatch ? (
                    <>
                      <Check weight="bold" className="w-3.5 h-3.5 text-palette-coral" />
                      <span>Copied to Clipboard!</span>
                    </>
                  ) : (
                    <>
                      <Copy weight="duotone" className="w-3.5 h-3.5 text-palette-coral" />
                      <span>Share / Copy Dispatch</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <p className="font-serif text-lg sm:text-xl text-palette-navy leading-relaxed">
              {briefing.executiveSummary}
            </p>

            {briefing.citations.length > 0 && (
              <div className="mt-5 pt-4 border-t border-palette-umber/15 flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-palette-umber mr-1">
                  Footnotes & Proof:
                </span>
                {briefing.citations.map((cit, i) => (
                  <motion.button
                    whileHover={{ y: -1 }}
                    key={`${cit.sourceId}-${i}`}
                    type="button"
                    onClick={() => openCitation(cit, i)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold bg-white hover:bg-palette-navy hover:text-palette-cream text-palette-navy border border-palette-umber/25 rounded-xl transition-all shadow-2xs cursor-pointer"
                  >
                    <span>{cit.sourceTitle}</span>
                    <ArrowUpRight weight="bold" className="w-3 h-3 text-palette-coral" />
                  </motion.button>
                ))}
              </div>
            )}
          </motion.div>

          {/* 3-Column Bespoke Editorial Layout:
              1. Wins & Momentum (#90AEAD Sage & #244855 Navy)
              2. Watchlist & Bottlenecks (#E64833 Terracotta Coral)
              3. Next Steps & Priorities (#874F41 Warm Umber) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Column 1: Wins & Momentum */}
            <motion.div
              variants={fadeUpCard}
              whileHover={{ y: -3 }}
              className="bg-white border-2 border-palette-sage/40 rounded-3xl shadow-editorial flex flex-col overflow-hidden transition-shadow"
            >
              <div className="px-6 py-5 bg-palette-sage/20 border-b border-palette-sage/30 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-palette-navy text-palette-cream flex items-center justify-center shadow-sm">
                    <TrendUp weight="duotone" className="w-5 h-5 text-palette-sage" />
                  </div>
                  <div>
                    <h3 className="font-serif text-base font-semibold text-palette-navy">
                      Wins & Momentum
                    </h3>
                    <p className="text-xs text-palette-umber">
                      Verified growth & milestones
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-palette-navy text-palette-cream">
                  {briefing.keyWins.length}
                </span>
              </div>

              <div className="p-6 space-y-5 flex-1">
                {briefing.keyWins.map((win, idx) => (
                  <div
                    key={idx}
                    className="pb-5 last:pb-0 border-b last:border-b-0 border-palette-cream"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-serif text-base font-semibold text-palette-navy leading-snug">
                        {win.title}
                      </h4>
                      {win.metricImpact && (
                        <span className="shrink-0 text-xs font-mono font-bold px-2.5 py-0.5 bg-palette-sage/25 text-palette-navy border border-palette-sage rounded-full">
                          {win.metricImpact}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-palette-umber mt-2 leading-relaxed">
                      {win.summary}
                    </p>
                    {win.citations && win.citations.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {win.citations.map((c, cIdx) => (
                          <button
                            key={cIdx}
                            type="button"
                            onClick={() => openCitation(c, cIdx)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-palette-navy bg-palette-cream/70 hover:bg-palette-navy hover:text-palette-cream px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                          >
                            <span>Proof: {c.sourceTitle}</span>
                            <ArrowUpRight weight="bold" className="w-3 h-3" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </motion.div>

            {/* Column 2: Watchlist & Bottlenecks (#E64833 Terracotta Coral) */}
            <motion.div
              variants={fadeUpCard}
              whileHover={{ y: -3 }}
              className="bg-white border-2 border-palette-coral/35 rounded-3xl shadow-editorial flex flex-col overflow-hidden transition-shadow"
            >
              <div className="px-6 py-5 bg-palette-coral/10 border-b border-palette-coral/25 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-palette-coral text-white flex items-center justify-center shadow-sm">
                    <WarningDiamond weight="duotone" className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-serif text-base font-semibold text-palette-navy">
                      Watchlist & Bottlenecks
                    </h3>
                    <p className="text-xs text-palette-umber">
                      Early warnings needing care
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-palette-coral text-white">
                  {briefing.risksAndAnomalies.length}
                </span>
              </div>

              <div className="p-6 space-y-5 flex-1">
                {briefing.risksAndAnomalies.map((risk, idx) => {
                  const sevBadge: Record<string, { label: string; style: string }> = {
                    CRITICAL: {
                      label: 'Immediate Action',
                      style: 'bg-palette-coral text-white border-palette-coral',
                    },
                    HIGH: {
                      label: 'High Attention',
                      style:
                        'bg-palette-coral/15 text-palette-coral border-palette-coral/40',
                    },
                    MEDIUM: {
                      label: 'Watch Closely',
                      style:
                        'bg-palette-umber/15 text-palette-umber border-palette-umber/30',
                    },
                    LOW: {
                      label: 'Calm',
                      style: 'bg-palette-sage/25 text-palette-navy border-palette-sage',
                    },
                  };
                  const badge = sevBadge[risk.severity] ?? sevBadge.MEDIUM!;

                  return (
                    <div
                      key={idx}
                      className="pb-5 last:pb-0 border-b last:border-b-0 border-palette-cream"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-serif text-base font-semibold text-palette-navy leading-snug">
                          {risk.title}
                        </h4>
                        <span
                          className={`shrink-0 text-[11px] font-bold px-2.5 py-0.5 border rounded-full ${badge.style}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="text-xs text-palette-umber mt-2 leading-relaxed">
                        {risk.summary}
                      </p>
                      {risk.citations && risk.citations.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {risk.citations.map((c, cIdx) => (
                            <button
                              key={cIdx}
                              type="button"
                              onClick={() => openCitation(c, cIdx)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-palette-coral bg-palette-coral/10 hover:bg-palette-coral hover:text-white px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                            >
                              <span>Proof: {c.sourceTitle}</span>
                              <ArrowUpRight weight="bold" className="w-3 h-3" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </motion.div>

            {/* Column 3: Recommended Next Steps (#874F41 Warm Umber) */}
            <motion.div
              variants={fadeUpCard}
              whileHover={{ y: -3 }}
              className="bg-white border-2 border-palette-umber/35 rounded-3xl shadow-editorial flex flex-col overflow-hidden transition-shadow"
            >
              <div className="px-6 py-5 bg-palette-umber/12 border-b border-palette-umber/25 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-palette-umber text-palette-cream flex items-center justify-center shadow-sm">
                    <LightbulbFilament weight="duotone" className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-serif text-base font-semibold text-palette-navy">
                      Leadership Action Plan
                    </h3>
                    <p className="text-xs text-palette-umber">
                      Recommended next moves
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-palette-umber text-palette-cream">
                  {briefing.actionItems.length}
                </span>
              </div>

              <div className="p-6 space-y-5 flex-1">
                {briefing.actionItems.map((item, idx) => {
                  const priorityLabels: Record<string, { text: string; cls: string }> = {
                    P1: {
                      text: 'First Priority',
                      cls: 'bg-palette-coral text-white',
                    },
                    P2: {
                      text: 'Next Up',
                      cls: 'bg-palette-umber text-palette-cream',
                    },
                    P3: {
                      text: 'On Radar',
                      cls: 'bg-palette-cream text-palette-umber',
                    },
                  };
                  const pBadge = priorityLabels[item.priority] ?? priorityLabels.P2!;

                  return (
                    <div
                      key={idx}
                      className="pb-5 last:pb-0 border-b last:border-b-0 border-palette-cream"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full ${pBadge.cls}`}
                        >
                          {item.priority === 'P1' && (
                            <Fire weight="fill" className="w-3 h-3" />
                          )}
                          {pBadge.text}
                        </span>
                        <span className="text-xs font-medium text-palette-umber">
                          Lead: <strong className="text-palette-navy">{item.ownerRole}</strong>
                        </span>
                      </div>
                      <h4 className="font-serif text-base font-semibold text-palette-navy mt-1.5 leading-snug">
                        {item.task}
                      </h4>
                      <p className="text-xs text-palette-umber mt-1.5 leading-relaxed">
                        {item.rationale}
                      </p>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </div>
        </>
      )}
    </motion.div>
  );
}
