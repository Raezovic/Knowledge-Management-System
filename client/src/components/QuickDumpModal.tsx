import {
  Books,
  ChatsCircle,
  CheckCircle,
  Lightning,
  Newspaper,
  NotePencil,
  SpinnerGap,
  X,
} from '@phosphor-icons/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Command } from 'cmdk';
import { AnimatePresence, motion } from 'framer-motion';
import React, { useEffect, useState } from 'react';
import { api } from '../lib/api.js';

interface QuickDumpModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigateTab: (tab: 'briefing' | 'vault' | 'chat') => void;
}

export function QuickDumpModal({
  open,
  onOpenChange,
  onNavigateTab,
}: QuickDumpModalProps) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'palette' | 'dump'>('dump');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tagsInput, setTagsInput] = useState('leadership, memo');
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === 'Escape' && open) {
        onOpenChange(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  const dumpMutation = useMutation({
    mutationFn: () =>
      api.createInfoDump({
        title: title.trim() || undefined,
        content: content.trim(),
        tags: tagsInput
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      }),
    onSuccess: (data) => {
      setSuccessMsg(`Archived "${data.document.title}" into your company journal!`);
      setTitle('');
      setContent('');
      void queryClient.invalidateQueries({ queryKey: ['documents'] });
      setTimeout(() => {
        setSuccessMsg(null);
        onOpenChange(false);
      }, 1100);
    },
  });

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-palette-navyDark/60 backdrop-blur-xs flex items-start justify-center pt-20 p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -12 }}
            transition={{ duration: 0.22 }}
            className="w-full max-w-2xl bg-white border-2 border-palette-creamWarm rounded-3xl shadow-2xl overflow-hidden"
          >
            {/* Top Modal Header */}
            <div className="px-6 py-4 bg-palette-cream border-b border-palette-creamWarm flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-2xl bg-palette-coral text-white flex items-center justify-center shadow-xs">
                  <Lightning weight="duotone" className="w-5 h-5" />
                </div>
                <div>
                  <span className="font-serif text-base font-semibold text-palette-navy block">
                    Jot an Executive Memo
                  </span>
                  <span className="text-[11px] text-palette-umber">
                    Shortcut: Press Ctrl+K (or ⌘K) anywhere
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-xl border border-palette-umber/20 bg-palette-creamSoft p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setMode('dump')}
                    className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                      mode === 'dump'
                        ? 'bg-palette-navy text-palette-cream shadow-2xs'
                        : 'text-palette-umber hover:text-palette-navy'
                    }`}
                  >
                    New Memo
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('palette')}
                    className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                      mode === 'palette'
                        ? 'bg-palette-navy text-palette-cream shadow-2xs'
                        : 'text-palette-umber hover:text-palette-navy'
                    }`}
                  >
                    Quick Jump
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  className="p-1.5 text-palette-umber hover:text-palette-navy rounded-lg hover:bg-palette-creamWarm/50 cursor-pointer"
                >
                  <X weight="bold" className="w-4 h-4" />
                </button>
              </div>
            </div>

            {mode === 'dump' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (content.trim().length >= 10) {
                    dumpMutation.mutate();
                  }
                }}
                className="p-6 space-y-4"
              >
                {successMsg && (
                  <div className="p-3.5 bg-palette-sage/25 border border-palette-sage rounded-2xl flex items-center gap-2 text-xs font-semibold text-palette-navy">
                    <CheckCircle weight="duotone" className="w-4 h-4 text-palette-navy shrink-0" />
                    {successMsg}
                  </div>
                )}

                {dumpMutation.isError && (
                  <div className="p-3.5 bg-palette-coral/10 border border-palette-coral/30 rounded-2xl text-xs font-semibold text-palette-coral">
                    {dumpMutation.error instanceof Error
                      ? dumpMutation.error.message
                      : 'Could not save memo'}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-palette-navy mb-1.5">
                      Memo Title (Optional — Auto-named if blank)
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g., Board Call Takeaways — Q4 Pricing"
                      className="w-full px-3.5 py-2 text-sm bg-palette-creamSoft border border-palette-sage/50 rounded-xl focus:outline-none focus:border-palette-navy focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-palette-navy mb-1.5">
                      Tags (Comma-separated)
                    </label>
                    <input
                      type="text"
                      value={tagsInput}
                      onChange={(e) => setTagsInput(e.target.value)}
                      placeholder="sales, customers, operations"
                      className="w-full px-3.5 py-2 text-sm bg-palette-creamSoft border border-palette-sage/50 rounded-xl focus:outline-none focus:border-palette-navy focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-palette-navy mb-1.5">
                    Meeting Notes, Voice Transcript, or Observation
                  </label>
                  <textarea
                    rows={5}
                    required
                    minLength={10}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Paste raw thoughts, client call notes, or team updates here. Vespera will remember and weave them into your next Morning Dispatch..."
                    className="w-full p-3.5 text-sm bg-palette-creamSoft border border-palette-sage/50 rounded-xl focus:outline-none focus:border-palette-navy focus:bg-white leading-relaxed"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-palette-cream">
                  <button
                    type="button"
                    onClick={() => onOpenChange(false)}
                    className="px-4 py-2 text-xs font-semibold text-palette-umber hover:text-palette-navy cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={dumpMutation.isPending || content.trim().length < 10}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-palette-coral hover:bg-palette-coralHover text-white text-xs font-semibold rounded-xl shadow-md disabled:opacity-50 transition-all cursor-pointer"
                  >
                    {dumpMutation.isPending ? (
                      <>
                        <SpinnerGap weight="bold" className="w-4 h-4 animate-spin" />
                        Archiving Memo...
                      </>
                    ) : (
                      <>
                        <NotePencil weight="duotone" className="w-4 h-4" />
                        Save to Company Archive
                      </>
                    )}
                  </button>
                </div>
              </form>
            ) : (
              <Command className="p-4">
                <Command.Input
                  placeholder="Jump to a room in your studio..."
                  className="w-full px-3.5 py-2.5 text-sm bg-palette-creamSoft border border-palette-sage/50 rounded-xl mb-3 focus:outline-none focus:border-palette-navy"
                />
                <Command.List className="max-h-64 overflow-y-auto space-y-1 text-xs">
                  <Command.Empty className="py-6 text-center text-palette-umber">
                    No matching views found.
                  </Command.Empty>
                  <Command.Group
                    heading="Switch Studio View"
                    className="text-[11px] font-semibold uppercase text-palette-umber px-2 py-1"
                  >
                    <Command.Item
                      onSelect={() => {
                        onNavigateTab('briefing');
                        onOpenChange(false);
                      }}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl cursor-pointer text-palette-navy hover:bg-palette-cream font-semibold"
                    >
                      <Newspaper weight="duotone" className="w-4 h-4 text-palette-coral" />
                      Morning Executive Dispatch
                    </Command.Item>
                    <Command.Item
                      onSelect={() => {
                        onNavigateTab('vault');
                        onOpenChange(false);
                      }}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl cursor-pointer text-palette-navy hover:bg-palette-cream font-semibold"
                    >
                      <Books weight="duotone" className="w-4 h-4 text-palette-umber" />
                      Company Archive & Financial Ledger
                    </Command.Item>
                    <Command.Item
                      onSelect={() => {
                        onNavigateTab('chat');
                        onOpenChange(false);
                      }}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl cursor-pointer text-palette-navy hover:bg-palette-cream font-semibold"
                    >
                      <ChatsCircle weight="duotone" className="w-4 h-4 text-palette-navy" />
                      Consult Chief of Staff
                    </Command.Item>
                  </Command.Group>
                </Command.List>
              </Command>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
