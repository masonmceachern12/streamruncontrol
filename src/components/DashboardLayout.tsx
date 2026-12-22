import { type ReactNode, useState } from 'react';
import {
  Cloud,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Moon,
  Radio,
  RefreshCw,
  Send,
  Sun,
  X,
} from 'lucide-react';
import type { NavPage } from '../../shared/types';
import { BrandMark } from './BrandMark';

interface DashboardLayoutProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  userEmail: string;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  onLogout: () => void;
  streamrunConfigured: boolean;
  children: ReactNode;
}

const NAV_ITEMS: { id: NavPage; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'control', label: 'Live Control', icon: Radio },
  { id: 'configurations', label: 'Configurations', icon: Layers },
  { id: 'destinations', label: 'Destinations', icon: Send },
  { id: 'deployment', label: 'Cloudflare & Settings', icon: Cloud },
];

const PAGE_LABELS: Record<NavPage, string> = {
  overview: 'Overview',
  control: 'Live Control',
  configurations: 'Configurations',
  destinations: 'Destinations',
  deployment: 'Cloudflare & Settings',
};

export function DashboardLayout({
  activePage,
  onNavigate,
  userEmail,
  darkMode,
  onToggleDarkMode,
  onRefresh,
  refreshing,
  onLogout,
  streamrunConfigured,
  children,
}: DashboardLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSelectPage = (page: NavPage) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F6F8F7] dark:bg-[#0B0F0D] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white dark:bg-[#0F1512] border-r border-neutral-200 dark:border-[#1E2924] z-30">
        <div className="h-16 px-5 flex items-center border-b border-neutral-200 dark:border-[#1E2924]">
          <BrandMark size="sm" subtitle="PWXGlobal" />
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectPage(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#EAF3ED] text-[#0F4C1B] dark:bg-[#16291D] dark:text-[#6EE79A]'
                    : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#17201C] hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-neutral-200 dark:border-[#1E2924] space-y-3">
          <div className="px-2">
            <div className="text-xs text-neutral-500 dark:text-neutral-400">Signed in as</div>
            <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100 truncate mt-0.5">
              {userEmail}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleDarkMode}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-[#18221D] hover:bg-neutral-200 dark:hover:bg-[#223029] rounded-lg transition-colors whitespace-nowrap"
            >
              {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{darkMode ? 'Light' : 'Dark'}</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-[#18221D] hover:bg-[#FEE2E2] hover:text-[#991B1B] dark:hover:bg-[#321818] dark:hover:text-[#FCA5A5] rounded-lg transition-colors whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-[#0F1512] border-r border-neutral-200 dark:border-[#1E2924] flex flex-col h-full">
            <div className="h-16 px-5 flex items-center justify-between border-b border-neutral-200 dark:border-[#1E2924]">
              <BrandMark size="sm" subtitle="PWXGlobal" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 text-neutral-600 dark:text-neutral-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectPage(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-3 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#EAF3ED] text-[#0F4C1B] dark:bg-[#16291D] dark:text-[#6EE79A]'
                        : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#17201C]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-neutral-200 dark:border-[#1E2924] space-y-3">
              <div className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                {userEmail}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleDarkMode}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-[#18221D] rounded-lg"
                >
                  {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                  <span>{darkMode ? 'Light' : 'Dark'}</span>
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-[#18221D] rounded-lg"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 lg:px-8 bg-white/95 dark:bg-[#0F1512]/95 backdrop-blur-sm border-b border-neutral-200 dark:border-[#1E2924] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#19231E] rounded-lg"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-neutral-500 dark:text-neutral-400 whitespace-nowrap shrink-0">
                Stream Run Controller
              </span>
              <span className="hidden sm:inline text-neutral-300 dark:text-neutral-600" aria-hidden="true">
                /
              </span>
              <h1 className="font-display font-semibold text-neutral-950 dark:text-white truncate">
                {PAGE_LABELS[activePage]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-neutral-800 dark:text-neutral-100 bg-white dark:bg-[#151D19] border border-neutral-200 dark:border-[#26332C] hover:bg-neutral-50 dark:hover:bg-[#1B2620] rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            {!streamrunConfigured && (
              <button
                type="button"
                onClick={() => onNavigate('deployment')}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#115216] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Connect API Key
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
