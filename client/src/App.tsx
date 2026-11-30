import {
  Books,
  ChatsCircle,
  Compass,
  Newspaper,
  NotePencil,
  SignOut,
} from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import React, { useState } from 'react';
import { AuthScreen } from './components/AuthScreen.js';
import { BriefingView } from './components/BriefingView.js';
import { CitationDrawer, type ActiveCitation } from './components/CitationDrawer.js';
import { ChatView } from './components/ChatView.js';
import { QuickDumpModal } from './components/QuickDumpModal.js';
import { VaultView } from './components/VaultView.js';
import { api } from './lib/api.js';

export function App() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'briefing' | 'vault' | 'chat'>('briefing');
  const [quickDumpOpen, setQuickDumpOpen] = useState(false);
  const [activeCitation, setActiveCitation] = useState<ActiveCitation | null>(null);

  const authQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: api.getMe,
    retry: false,
  });

  if (authQuery.isLoading) {
    return (
      <div className="min-h-screen bg-palette-creamSoft flex items-center justify-center">
        <div className="font-serif text-base text-palette-navy">
          Opening your executive briefing studio...
        </div>
      </div>
    );
  }

  if (authQuery.isError || !authQuery.data?.user) {
    return (
      <AuthScreen
        onSuccess={() => {
          void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
        }}
      />
    );
  }

  const { user, organization } = authQuery.data;

  const handleLogout = async () => {
    await api.logout();
    queryClient.clear();
    void authQuery.refetch();
  };

  return (
    <div className="min-h-screen text-palette-navy flex flex-col">
      {/* Top Bespoke Editorial Header */}
      <header className="bg-palette-creamSoft/90 backdrop-blur-md border-b border-palette-creamWarm sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Left Emblem & Company Masthead */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-palette-navy text-palette-cream flex items-center justify-center shadow-sm">
              <Compass weight="duotone" className="w-5 h-5 text-palette-coral" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <span className="font-serif text-lg font-semibold tracking-tight text-palette-navy">
                  {organization?.name ?? 'Vespera Dispatch'}
                </span>
                <span className="text-[11px] font-semibold px-2.5 py-0.5 bg-palette-cream text-palette-umber border border-palette-umber/20 rounded-full">
                  Executive Edition
                </span>
              </div>
            </div>
          </div>

          {/* Center Animated Navigation Tabs */}
          <nav className="flex items-center gap-1 bg-palette-cream p-1 rounded-2xl border border-palette-creamWarm">
            {[
              {
                id: 'briefing' as const,
                label: 'Morning Dispatch',
                icon: Newspaper,
              },
              {
                id: 'vault' as const,
                label: 'Archive & Ledger',
                icon: Books,
              },
              {
                id: 'chat' as const,
                label: 'Consult Advisor',
                icon: ChatsCircle,
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl transition-colors cursor-pointer ${
                    isActive
                      ? 'text-palette-cream'
                      : 'text-palette-umber hover:text-palette-navy'
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="activeNavPill"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                      className="absolute inset-0 bg-palette-navy rounded-xl shadow-xs"
                    />
                  )}
                  <Icon
                    weight="duotone"
                    className={`w-4 h-4 relative z-10 ${
                      isActive ? 'text-palette-coral' : 'text-palette-umber'
                    }`}
                  />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Quick-Memo Button & User Badge */}
          <div className="flex items-center gap-3">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={() => setQuickDumpOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-palette-coral text-white rounded-xl shadow-xs hover:bg-palette-coralHover transition-colors cursor-pointer"
              title="Jot an Executive Memo (Ctrl+K or Cmd+K)"
            >
              <NotePencil weight="duotone" className="w-4 h-4" />
              <span>Jot Memo</span>
              <kbd className="ml-1 px-1.5 py-0.5 bg-palette-navyDark/40 rounded text-[10px] font-mono text-palette-cream">
                ⌘K
              </kbd>
            </motion.button>

            <div className="hidden md:flex items-center gap-2 text-xs pl-2 border-l border-palette-creamWarm">
              <div className="w-8 h-8 rounded-full bg-palette-umber text-palette-cream font-serif font-semibold flex items-center justify-center text-xs">
                {user.fullName.charAt(0).toUpperCase()}
              </div>
              <span className="font-semibold text-palette-navy">{user.fullName}</span>
            </div>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="w-9 h-9 inline-flex items-center justify-center bg-palette-cream border border-palette-creamWarm text-palette-umber hover:bg-palette-coral hover:border-palette-coral hover:text-white rounded-xl transition-all cursor-pointer shrink-0"
              title="Sign Out"
            >
              <SignOut weight="bold" className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container with Smooth Tab Transitions */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        <AnimatePresence mode="wait">
          {activeTab === 'briefing' && (
            <motion.div
              key="briefing"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
            >
              <BriefingView
                userName={user.fullName}
                onSelectCitation={setActiveCitation}
                onOpenQuickDump={() => setQuickDumpOpen(true)}
              />
            </motion.div>
          )}
          {activeTab === 'vault' && (
            <motion.div
              key="vault"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
            >
              <VaultView onSelectCitation={setActiveCitation} />
            </motion.div>
          )}
          {activeTab === 'chat' && (
            <motion.div
              key="chat"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
            >
              <ChatView onSelectCitation={setActiveCitation} />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Global Modals & Drawers */}
      <QuickDumpModal
        open={quickDumpOpen}
        onOpenChange={setQuickDumpOpen}
        onNavigateTab={setActiveTab}
      />

      <CitationDrawer
        citation={activeCitation}
        onClose={() => setActiveCitation(null)}
      />
    </div>
  );
}
