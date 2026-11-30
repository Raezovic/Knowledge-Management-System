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
import { formatBytes, formatIsoDate } from '../lib/utils.js';
import type { ActiveCitation } from './CitationDrawer.js';

interface VaultViewProps {
  onSelectCitation?: (citation: ActiveCitation) => void;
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
            {/* Palette-Themed KPI Cards (#244855, #E64833, #874F41) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {metrics.map((m, idx) => {
                const topBorderColors = [
                  'bg-palette-navy',
                  'bg-palette-coral',
                  'bg-palette-umber',
                ];
                const barColor = topBorderColors[idx % topBorderColors.length];

                return (
                  <motion.div
                    whileHover={{ y: -3 }}
                    key={m.metricKey}
                    className="relative overflow-hidden bg-palette-creamSoft/80 border border-palette-creamWarm rounded-2xl p-5 shadow-2xs"
                  >
                    <div className={`absolute top-0 left-0 right-0 h-2 ${barColor}`} />
                    <div className="flex items-center justify-between text-xs font-semibold text-palette-umber uppercase tracking-wider mt-1">
                      <span>{m.category}</span>
                      <span className="px-2.5 py-0.5 bg-white border border-palette-creamWarm rounded-full text-[11px] text-palette-navy">
                        {m.unit}
                      </span>
                    </div>

                    <div className="font-serif text-lg font-semibold text-palette-navy mt-1.5 capitalize">
                      {m.metricLabel.replace(/_/g, ' ')}
                    </div>

                    <div className="mt-4 pt-3.5 border-t border-palette-creamWarm grid grid-cols-2 gap-3">
                      <div>
                        <span className="text-[11px] text-palette-umber block">
                          Period Average
                        </span>
                        <span className="font-serif text-lg font-semibold text-palette-navy">
                          {m.unit === 'USD' ? `$${m.averageValue}` : m.averageValue}
                          {m.unit === 'PERCENT' ? '%' : ''}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-palette-umber block">
                          Cumulative Sum
                        </span>
                        <span className="font-serif text-lg font-semibold text-palette-coral">
                          {m.unit === 'USD' ? `$${m.totalSum}` : m.totalSum}
                          {m.unit === 'PERCENT' ? '%' : ''}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-palette-umber block">
                          Range (Low – Peak)
                        </span>
                        <span className="text-xs font-mono font-semibold text-palette-navy">
                          {m.minValue} – {m.maxValue}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-palette-umber block">
                          Periods Logged
                        </span>
                        <span className="text-xs font-mono font-semibold text-palette-navy">
                          {m.dataPoints} entries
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
