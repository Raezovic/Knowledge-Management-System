import {
  Books,
  ChartBar,
  CheckCircle,
  CloudArrowUp,
  Eye,
  FileCsv,
  FileText,
  SealWarning,
  SpinnerGap,
  Trash,
  TrendUp,
} from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../lib/api.js';
import {
  formatBytes,
  formatDynamicMetricValue,
  formatIsoDate,
} from '../lib/utils.js';
import type { ActiveCitation } from './CitationDrawer.js';

interface VaultViewProps {
  onSelectCitation?: (citation: ActiveCitation) => void;
}

function formatLedgerFigure(rawVal: string, unit: string): string {
  return formatDynamicMetricValue(rawVal, unit);
}

function formatMetricDisplayName(rawLabel: string): string {
  const clean = rawLabel.replace(/_/g, ' ').trim();
  if (clean.toLowerCase() === 'mrr') return 'Monthly Recurring Revenue (MRR)';
  if (clean.toLowerCase() === 'arr') return 'Annual Recurring Revenue (ARR)';
  if (clean.toLowerCase() === 'cac') return 'Customer Acquisition Cost (CAC)';
  return clean.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function VaultView({ onSelectCitation }: VaultViewProps) {
  const queryClient = useQueryClient();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [customTitle, setCustomTitle] = useState('');
  const [tags, setTags] = useState('');
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  const docsQuery = useQuery({
    queryKey: ['documents'],
    queryFn: api.getDocuments,
  });

  const metricsQuery = useQuery({
    queryKey: ['metricsSummary'],
    queryFn: api.getMetricsSummary,
  });

  const uploadMutation = useMutation({
    mutationFn: () => {
      if (!selectedFile) throw new Error('Select a file first');
      return api.uploadFile(selectedFile, customTitle, tags);
    },
    onSuccess: (res) => {
      const kpiText =
        res.document.metricsInsertedCount && res.document.metricsInsertedCount > 0
          ? ` and extracted ${res.document.metricsInsertedCount} financial data points`
          : '';
      setUploadSuccess(
        `Added "${res.document.title}" to your company archive${kpiText}!`
      );
      setSelectedFile(null);
      setCustomTitle('');
      setTags('');
      void queryClient.invalidateQueries({ queryKey: ['documents'] });
      void queryClient.invalidateQueries({ queryKey: ['metricsSummary'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (docId: string) => api.deleteDocument(docId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['documents'] });
      void queryClient.invalidateQueries({ queryKey: ['metricsSummary'] });
    },
  });

  const metrics = metricsQuery.data?.metricsSummary ?? [];
  const documents = docsQuery.data?.documents ?? [];

  const chartData = metrics.map((m) => ({
    name: m.metricLabel.replace(/_/g, ' '),
    Average: Number(m.averageValue),
    Peak: Number(m.maxValue),
    unit: m.unit,
  }));

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="space-y-7"
    >
      {/* Top Upload Card */}
      <div className="bg-white border-2 border-palette-creamWarm rounded-3xl p-7 shadow-editorial relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-5 border-b border-palette-cream">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-palette-coral/15 text-palette-coral flex items-center justify-center border border-palette-coral/25">
              <CloudArrowUp weight="duotone" className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-serif text-xl font-semibold text-palette-navy">
                Add Reports, Notes & Spreadsheets
              </h2>
              <p className="text-xs text-palette-umber">
                Drop in PDFs, Word docs, or notes for your morning briefing—or upload
                CSV/Excel sheets to chart your business numbers automatically.
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-palette-navy bg-palette-cream px-3.5 py-1.5 rounded-full border border-palette-umber/20 shrink-0">
            PDF • Word • Excel • CSV • Notes (Up to 10MB)
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setUploadSuccess(null);
            uploadMutation.mutate();
          }}
          className="mt-5 space-y-4"
        >
          {uploadSuccess && (
            <div className="p-4 bg-palette-sage/20 border border-palette-sage rounded-2xl flex items-center gap-2.5 text-xs font-semibold text-palette-navy">
              <CheckCircle weight="duotone" className="w-5 h-5 text-palette-navy shrink-0" />
              {uploadSuccess}
            </div>
          )}

          {uploadMutation.isError && (
            <div className="p-4 bg-palette-coral/10 border border-palette-coral/35 rounded-2xl flex items-center gap-2.5 text-xs font-semibold text-palette-coral">
              <SealWarning weight="duotone" className="w-5 h-5 shrink-0" />
              {uploadMutation.error instanceof Error
                ? uploadMutation.error.message
                : 'File upload could not be processed'}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-palette-navy mb-1.5">
                1. Choose Document or Sheet
              </label>
              <input
                type="file"
                accept=".pdf,.docx,.txt,.md,.csv,.xlsx"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="w-full text-xs text-palette-navy file:mr-3 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-palette-cream file:text-palette-navy hover:file:bg-palette-creamWarm cursor-pointer"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-palette-navy mb-1.5">
                2. Custom Display Title (Optional)
              </label>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="e.g., Q4 Revenue & Customer Growth"
                className="w-full px-4 py-2 text-sm bg-palette-creamSoft border border-palette-sage/50 rounded-xl focus:outline-none focus:border-palette-navy focus:bg-white"
              />
            </div>

            <div className="flex items-end">
              <motion.button
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                type="submit"
                disabled={!selectedFile || uploadMutation.isPending}
                className="w-full py-2.5 px-5 bg-palette-coral hover:bg-palette-coralHover text-white text-xs font-semibold rounded-xl shadow-md disabled:opacity-50 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {uploadMutation.isPending ? (
                  <>
                    <SpinnerGap weight="bold" className="w-4 h-4 animate-spin" />
                    Inspecting & Archiving...
                  </>
                ) : (
                  <>
                    <CloudArrowUp weight="duotone" className="w-4 h-4" />
                    Place in Company Archive
                  </>
                )}
              </motion.button>
            </div>
          </div>
        </form>
      </div>

      {/* Section 2: Key Business Ledger & Visual Performance Chart */}
      <div className="bg-white border-2 border-palette-creamWarm rounded-3xl p-7 shadow-editorial">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-6">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-palette-navy text-palette-cream flex items-center justify-center">
              <TrendUp weight="duotone" className="w-6 h-6 text-palette-coral" />
            </div>
            <div>
              <h3 className="font-serif text-xl font-semibold text-palette-navy">
                Executive Figures & Financial Ledger
              </h3>
              <p className="text-xs text-palette-umber">
                Exact figures calculated directly from your uploaded spreadsheets
              </p>
            </div>
          </div>
          <span className="text-xs font-bold text-palette-navy bg-palette-sage/30 border border-palette-sage px-3.5 py-1.5 rounded-full self-start sm:self-auto">
            {metrics.length} Active Figures Tracked
          </span>
        </div>

        {metrics.length === 0 ? (
          <div className="p-10 bg-palette-creamSoft border-2 border-dashed border-palette-sage/50 rounded-2xl text-center text-sm text-palette-umber">
            No spreadsheets in your archive yet. Upload a CSV or Excel sheet above to see
            your revenue, customer totals, and visual comparisons here.
          </div>
        ) : (
          <div className="space-y-7">
            {/* Bespoke Editorial Ledger Folios (Full-Surface Palette Contrast + Inset Wells + Corner Emblem) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {metrics.map((m, idx) => {
                // 3 Distinct Full-Surface Editorial Themes from our 5-Color Palette (Zero generic top-border stripes)
                const cardThemes = [
                  {
                    wrapper:
                      'bg-palette-navy text-palette-cream border-palette-navyLight shadow-editorial',
                    subLabel: 'text-palette-sageLight',
                    pill: 'bg-palette-navyDark text-palette-cream border-palette-sage/30',
                    heroNum: 'text-palette-cream',
                    well: 'bg-palette-navyDark/75 border-palette-sage/20',
                    wellValue: 'text-palette-coral',
                    rangeBarBg: 'bg-palette-navyDark',
                    rangeBarFill: 'bg-palette-coral',
                    orbColor: '#90AEAD',
                  },
                  {
                    wrapper:
                      'bg-palette-cream/85 text-palette-navy border-palette-umber/25 shadow-editorial',
                    subLabel: 'text-palette-umber',
                    pill: 'bg-white/90 text-palette-umber border-palette-umber/20',
                    heroNum: 'text-palette-navy',
                    well: 'bg-white/85 border-palette-creamWarm',
                    wellValue: 'text-palette-coral',
                    rangeBarBg: 'bg-palette-creamWarm',
                    rangeBarFill: 'bg-palette-umber',
                    orbColor: '#874F41',
                  },
                  {
                    wrapper:
                      'bg-palette-sage/25 text-palette-navy border-palette-sage shadow-editorial',
                    subLabel: 'text-palette-umber',
                    pill: 'bg-white/90 text-palette-navy border-palette-sage',
                    heroNum: 'text-palette-navy',
                    well: 'bg-white/90 border-palette-sage/50',
                    wellValue: 'text-palette-umber',
                    rangeBarBg: 'bg-white/70',
                    rangeBarFill: 'bg-palette-navy',
                    orbColor: '#244855',
                  },
                ];

                const theme = cardThemes[idx % cardThemes.length]!;
                const avgNum = Number(m.averageValue);
                const maxNum = Number(m.maxValue);
                const fillRatio =
                  maxNum > 0
                    ? Math.min(100, Math.max(18, Math.round((avgNum / maxNum) * 100)))
                    : 65;

                return (
                  <motion.div
                    whileHover={{ y: -4 }}
                    key={m.metricKey}
                    className={`relative overflow-hidden border-2 rounded-3xl p-6 flex flex-col justify-between transition-all ${theme.wrapper}`}
                  >
                    {/* Subtle Architectural Corner SVG Watermark */}
                    <svg
                      className="absolute -right-8 -top-8 w-36 h-36 opacity-15 pointer-events-none"
                      viewBox="0 0 160 160"
                      fill="none"
                    >
                      <circle
                        cx="110"
                        cy="50"
                        r="60"
                        stroke={theme.orbColor}
                        strokeWidth="1.5"
                        strokeDasharray="4 4"
                      />
                      <circle
                        cx="110"
                        cy="50"
                        r="36"
                        stroke={theme.orbColor}
                        strokeWidth="1.5"
                      />
                    </svg>

                    {/* Top Folio Header */}
                    <div className="relative z-10">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[11px] font-bold uppercase tracking-widest ${theme.subLabel}`}
                        >
                          Folio 0{idx + 1} // {m.category}
                        </span>
                        <span
                          className={`px-3 py-0.5 border rounded-full text-[11px] font-semibold ${theme.pill}`}
                        >
                          {m.dataPoints} {m.dataPoints === 1 ? 'Period' : 'Periods'}
                        </span>
                      </div>

                      <h4 className="font-serif text-lg font-semibold mt-2 leading-snug">
                        {formatMetricDisplayName(m.metricLabel)}
                      </h4>

                      {/* Primary Hero Figure (Period Average) */}
                      <div className="mt-4">
                        <span
                          className={`text-[11px] font-medium block ${theme.subLabel}`}
                        >
                          Period Average
                        </span>
                        <div
                          className={`font-serif text-3xl sm:text-4xl font-semibold tracking-tight mt-0.5 ${theme.heroNum}`}
                        >
                          {formatLedgerFigure(m.averageValue, m.unit)}
                        </div>
                      </div>
                    </div>

                    {/* Visual Min -> Average -> Peak Horizon Gauge + Inset Cumulative Well */}
                    <div className="relative z-10 mt-6 space-y-4">
                      <div>
                        <div
                          className={`flex items-center justify-between text-[11px] font-medium mb-1.5 ${theme.subLabel}`}
                        >
                          <span>Low: {formatLedgerFigure(m.minValue, m.unit)}</span>
                          <span>Peak: {formatLedgerFigure(m.maxValue, m.unit)}</span>
                        </div>
                        <div
                          className={`w-full h-2 rounded-full overflow-hidden ${theme.rangeBarBg}`}
                        >
                          <div
                            className={`h-full rounded-full ${theme.rangeBarFill}`}
                            style={{ width: `${fillRatio}%` }}
                          />
                        </div>
                      </div>

                      {/* Inset Sub-Card Well */}
                      <div
                        className={`p-3.5 rounded-2xl border flex items-center justify-between ${theme.well}`}
                      >
                        <div>
                          <span
                            className={`text-[10px] font-bold uppercase tracking-wider block ${theme.subLabel}`}
                          >
                            {m.unit === 'PERCENT'
                              ? 'Latest Period Reading'
                              : 'Cumulative Ledger Total'}
                          </span>
                          <span
                            className={`font-serif text-base font-semibold ${theme.wellValue}`}
                          >
                            {m.unit === 'PERCENT'
                              ? formatLedgerFigure(
                                  m.latestValue ?? m.averageValue,
                                  m.unit
                                )
                              : formatLedgerFigure(m.totalSum, m.unit)}
                          </span>
                        </div>
                        <span
                          className={`text-[11px] font-mono font-semibold px-2.5 py-1 rounded-lg border ${theme.pill}`}
                        >
                          {m.unit}
                        </span>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {/* Recharts Chart Styled with #244855 (Petrol Navy) & #E64833 (Terracotta Coral) */}
            <div className="h-72 pt-6 border-t border-palette-cream">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-palette-navy">
                  <ChartBar weight="duotone" className="w-4 h-4 text-palette-coral" />
                  <span>Visual Ledger Comparison (Period Average vs. Peak Period)</span>
                </div>
                <div className="flex items-center gap-5 text-xs font-medium">
                  <span className="inline-flex items-center gap-1.5 text-palette-navy">
                    <span className="w-3 h-3 rounded-xs bg-[#244855] inline-block" />
                    Period Average
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-palette-navy">
                    <span className="w-3 h-3 rounded-xs bg-[#E64833] inline-block" />
                    Peak Period
                  </span>
                </div>
              </div>
              <ResponsiveContainer width="100%" height="85%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F5DEC0" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 12, fill: '#244855' }}
                  />
                  <YAxis tick={{ fontSize: 12, fill: '#244855' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FDF6EC',
                      borderColor: '#874F41',
                      borderRadius: '14px',
                      fontSize: '12px',
                      color: '#244855',
                    }}
                  />
                  <Bar dataKey="Average" fill="#244855" radius={[8, 8, 0, 0]} />
                  <Bar dataKey="Peak" fill="#E64833" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      {/* Section 3: Company Knowledge Archive Table */}
      <div className="bg-white border-2 border-palette-creamWarm rounded-3xl shadow-editorial overflow-hidden">
        <div className="px-7 py-5 bg-palette-cream/60 border-b border-palette-creamWarm flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Books weight="duotone" className="w-5 h-5 text-palette-coral" />
            <h3 className="font-serif text-lg font-semibold text-palette-navy">
              Company Knowledge Archive ({documents.length} items)
            </h3>
          </div>
          <span className="text-xs text-palette-umber font-medium">
            Indexed for morning briefings & instant advisor Q&A
          </span>
        </div>

        {documents.length === 0 ? (
          <div className="p-10 text-center text-sm text-palette-umber">
            Your archive is empty. Press <strong>⌘K</strong> to jot a note or upload a
            file above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-palette-creamWarm text-xs font-semibold text-palette-umber bg-palette-creamSoft">
                  <th className="py-3.5 px-6">Title</th>
                  <th className="py-3.5 px-4">Kind</th>
                  <th className="py-3.5 px-4">Reading Segments</th>
                  <th className="py-3.5 px-4">Size</th>
                  <th className="py-3.5 px-4">State</th>
                  <th className="py-3.5 px-4">Archived On</th>
                  <th className="py-3.5 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-palette-cream text-xs">
                {documents.map((doc) => {
                  const isSheet =
                    doc.sourceType === 'CSV' || doc.sourceType === 'XLSX';
                  const typeLabelMap: Record<string, string> = {
                    INFO_DUMP: 'Executive Note',
                    CSV: 'Financial Sheet (CSV)',
                    XLSX: 'Excel Workbook',
                    PDF: 'PDF Report',
                    DOCX: 'Word Document',
                    TXT: 'Text Memo',
                    MD: 'Briefing Memo',
                  };

                  return (
                    <tr
                      key={doc.id}
                      className="hover:bg-palette-creamSoft/90 transition-colors"
                    >
                      <td className="py-4 px-6 font-semibold text-palette-navy flex items-center gap-3">
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                            isSheet
                              ? 'bg-palette-sage/30 text-palette-navy'
                              : 'bg-palette-coral/15 text-palette-coral'
                          }`}
                        >
                          {isSheet ? (
                            <FileCsv weight="duotone" className="w-4 h-4" />
                          ) : (
                            <FileText weight="duotone" className="w-4 h-4" />
                          )}
                        </div>
                        <span>{doc.title}</span>
                      </td>
                      <td className="py-4 px-4">
                        <span
                          className={`px-3 py-1 rounded-full text-[11px] font-semibold ${
                            isSheet
                              ? 'bg-palette-sage/25 text-palette-navy border border-palette-sage'
                              : 'bg-palette-cream text-palette-umber border border-palette-umber/20'
                          }`}
                        >
                          {typeLabelMap[doc.sourceType] ?? doc.sourceType}
                        </span>
                      </td>
                      <td className="py-4 px-4 text-palette-umber font-medium">
                        {doc.chunkCount} {doc.chunkCount === 1 ? 'passage' : 'passages'}
                      </td>
                      <td className="py-4 px-4 font-mono text-palette-umber">
                        {formatBytes(doc.fileSizeBytes)}
                      </td>
                      <td className="py-4 px-4">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-palette-sage/25 text-palette-navy border border-palette-sage rounded-full text-[11px] font-semibold">
                          <CheckCircle weight="fill" className="w-3 h-3 text-palette-navy" />
                          Ready
                        </span>
                      </td>
                      <td className="py-4 px-4 text-palette-umber">
                        {formatIsoDate(doc.createdAt)}
                      </td>
                      <td className="py-4 px-6 text-right">
                        <div className="inline-flex items-center gap-2">
                          {onSelectCitation && doc.rawText && (
                            <button
                              type="button"
                              onClick={() =>
                                onSelectCitation({
                                  id: 'ARCHIVE',
                                  title: doc.title,
                                  sourceType: doc.sourceType,
                                  snippet: doc.rawText ?? '',
                                  capturedAt: doc.createdAt,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-palette-cream hover:bg-palette-navy hover:text-palette-cream text-palette-navy rounded-lg font-semibold transition-colors cursor-pointer"
                              title="Read Document Content"
                            >
                              <Eye weight="duotone" className="w-3.5 h-3.5" />
                              <span>Read</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={deleteMutation.isPending}
                            onClick={() => deleteMutation.mutate(doc.id)}
                            className="p-1.5 text-palette-umber hover:text-white hover:bg-palette-coral rounded-lg transition-colors cursor-pointer"
                            title="Remove from Archive"
                          >
                            <Trash weight="duotone" className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </motion.div>
  );
}
