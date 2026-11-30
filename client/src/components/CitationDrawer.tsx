import {
  CalendarBlank,
  FileText,
  Quotes,
  SealCheck,
  TrendUp,
  X,
} from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'framer-motion';
import React from 'react';
import { formatIsoDate } from '../lib/utils.js';

export interface ActiveCitation {
  id: string;
  title: string;
  sourceType: string;
  snippet: string;
  capturedAt: string;
  similarityScore?: number;
}

interface CitationDrawerProps {
  citation: ActiveCitation | null;
  onClose: () => void;
}

export function CitationDrawer({ citation, onClose }: CitationDrawerProps) {
  return (
    <AnimatePresence>
      {citation && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex justify-end bg-palette-navyDark/55 backdrop-blur-xs"
        >
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
            className="w-full max-w-lg bg-palette-creamSoft h-full border-l-2 border-palette-creamWarm shadow-2xl flex flex-col justify-between"
          >
            <div>
              {/* Top Header */}
              <div className="px-6 py-5 bg-palette-navy text-palette-cream border-b border-palette-navyLight flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-bold uppercase tracking-wider px-3 py-1 bg-palette-coral text-white rounded-full shadow-2xs">
                    Source Footnote
                  </span>
                  <span className="text-xs font-medium text-palette-sageLight">
                    Original Archive Record
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 text-palette-cream/70 hover:text-white rounded-lg hover:bg-palette-navyLight cursor-pointer"
                >
                  <X weight="bold" className="w-4 h-4" />
                </button>
              </div>

              {/* Provenance Metadata Grid */}
              <div className="p-6 space-y-5">
                <div>
                  <h3 className="font-serif text-xl font-semibold text-palette-navy leading-snug">
                    {citation.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-3 mt-3 text-xs text-palette-umber">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-palette-cream text-palette-navy border border-palette-umber/20 rounded-full font-semibold">
                      {citation.sourceType === 'METRIC' ? (
                        <TrendUp weight="duotone" className="w-4 h-4 text-palette-coral" />
                      ) : (
                        <FileText weight="duotone" className="w-4 h-4 text-palette-umber" />
                      )}
                      {citation.sourceType === 'INFO_DUMP'
                        ? 'Executive Memo'
                        : citation.sourceType === 'METRIC'
                          ? 'Financial Ledger'
                          : citation.sourceType}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-palette-umber font-medium">
                      <CalendarBlank weight="duotone" className="w-4 h-4" />
                      Archived {formatIsoDate(citation.capturedAt)}
                    </span>
                    {citation.similarityScore !== undefined && (
                      <span className="px-3 py-1 bg-palette-sage/30 text-palette-navy border border-palette-sage rounded-full font-bold">
                        Match Confidence: {Math.round(citation.similarityScore * 100)}%
                      </span>
                    )}
                  </div>
                </div>

                {/* Raw Excerpt Box */}
                <div className="bg-white border-2 border-palette-creamWarm rounded-3xl p-6 shadow-editorial">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-palette-coral mb-3">
                    <Quotes weight="duotone" className="w-4 h-4" />
                    Verbatim Passage from Your Archive
                  </div>
                  <p className="text-sm text-palette-navy whitespace-pre-wrap leading-relaxed">
                    {citation.snippet}
                  </p>
                </div>
              </div>
            </div>

            {/* Bottom Footer */}
            <div className="px-6 py-4 bg-palette-cream border-t border-palette-creamWarm flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-palette-navy">
                <SealCheck weight="duotone" className="w-4 h-4 text-palette-coral" />
                Verified from your private company archive
              </span>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 bg-palette-navy text-palette-cream font-semibold rounded-xl hover:bg-palette-navyLight cursor-pointer"
              >
                Close Footnote
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
