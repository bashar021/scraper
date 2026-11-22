import React, { useEffect, useState } from "react";
import { Loader2, Menu } from "lucide-react";
import { Sidebar, NavTab } from "./components/Sidebar";
import { DashboardPage } from "./pages/DashboardPage";
import { SchedulesPage } from "./pages/SchedulesPage";
import { MediaExplorerPage } from "./pages/MediaExplorerPage";
import { StructuredDataPage } from "./pages/StructuredDataPage";
import { AiStudioPage } from "./pages/AiStudioPage";
import { DatasetsPage } from "./pages/DatasetsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { ScraperLaunchModal } from "./components/ScraperLaunchModal";
import { ScheduleModal } from "./components/ScheduleModal";
import { getDatasets, getSchedules, getSessions, getStats } from "./api/scraperApi";
import type { Dataset, ScraperSchedule, ScraperSession, ScraperStats } from "./types/scraper";
import { parseUrlState, setUrlState, onUrlStateChange } from "./utils/urlState";

export const App: React.FC = () => {
  const initialUrlState = parseUrlState();
  const [currentTab, setCurrentTab] = useState<NavTab>(initialUrlState.tab as NavTab);
  const [stats, setStats] = useState<ScraperStats | null>(null);
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [sessions, setSessions] = useState<ScraperSession[]>([]);
  const [schedules, setSchedules] = useState<ScraperSchedule[]>([]);

  const [launchModalOpen, setLaunchModalOpen] = useState(initialUrlState.modal === "launch");
  const [scheduleModalOpen, setScheduleModalOpen] = useState(initialUrlState.modal === "schedule");
  const [schedulePrefill, setSchedulePrefill] = useState<any>(null);
  const [mediaSessionFilter, setMediaSessionFilter] = useState<string | null>(initialUrlState.session_id || null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);

  // Sync state on browser back/forward or programmatic URL changes
  useEffect(() => {
    return onUrlStateChange((state) => {
      setCurrentTab(state.tab as NavTab);
      setLaunchModalOpen(state.modal === "launch");
      setScheduleModalOpen(state.modal === "schedule");
      setMediaSessionFilter(state.session_id || null);
    });
  }, []);

  const loadData = async (silent = false) => {
    if (!silent) setIsSyncing(true);
    try {
      const [sRes, dRes, sessRes, schedRes] = await Promise.all([
        getStats().catch(() => null),
        getDatasets().catch(() => []),
        getSessions({ limit: 30 }).catch(() => ({ sessions: [], total: 0 })),
        getSchedules().catch(() => []),
      ]);
      if (sRes) setStats(sRes);
      setDatasets(dRes);
      setSessions(sessRes.sessions);
      setSchedules(schedRes);
    } catch (e) {
      console.error(e);
    } finally {
      setIsSyncing(false);
      setIsInitialLoading(false);
    }
  };

  useEffect(() => {
    loadData(false);
    const interval = setInterval(() => loadData(true), 4000);
    return () => clearInterval(interval);
  }, []);

  const handleSelectTab = (tab: NavTab) => {
    setCurrentTab(tab);
    setUrlState({ tab, modal: null }, "push");
  };

  const handleOpenLaunchModal = () => {
    setLaunchModalOpen(true);
    setUrlState({ modal: "launch" }, "push");
  };

  const handleCloseLaunchModal = () => {
    setLaunchModalOpen(false);
    setUrlState({ modal: null }, "push");
  };

  const handleOpenScheduleModal = (config?: any) => {
    setSchedulePrefill(config);
    setScheduleModalOpen(true);
    setUrlState({ modal: "schedule" }, "push");
  };

  const handleCloseScheduleModal = () => {
    setScheduleModalOpen(false);
    setUrlState({ modal: null }, "push");
  };

  const handleViewSessionMedia = (sessionId: string) => {
    setMediaSessionFilter(sessionId);
    setCurrentTab("media");
    setUrlState({ tab: "media", session_id: sessionId, modal: null }, "push");
  };

  const activeSessionsCount = sessions.filter(
    (s) => s.status === "running" || s.status === "pending"
  ).length;
  const activeSchedulesCount = schedules.filter((s) => s.is_enabled).length;

  return (
    <div className="flex h-screen bg-slate-100 text-slate-800 overflow-hidden font-sans">
      {/* Sidebar Navigation */}
      <Sidebar
        currentTab={currentTab}
        onSelectTab={handleSelectTab}
        activeSessionsCount={activeSessionsCount}
        activeSchedulesCount={activeSchedulesCount}
        isOpenMobile={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Navbar */}
        <header className="h-14 sm:h-16 border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between shrink-0 bg-white/80 backdrop-blur-md">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="p-1.5 -ml-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 md:hidden transition-colors shrink-0"
              aria-label="Open Navigation Menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-600 truncate">
              {currentTab === "dashboard" ? "Overview" : currentTab}
            </h2>
            {isSyncing && (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-50 border border-cyan-200 text-[10px] font-mono text-cyan-800 animate-in fade-in">
                <Loader2 className="w-3 h-3 animate-spin text-cyan-600" />
                Live Sync
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              onClick={handleOpenLaunchModal}
              className="px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-sky-600 hover:from-cyan-500 hover:to-sky-500 text-white font-bold text-xs shadow-md shadow-cyan-600/20 flex items-center gap-1.5 sm:gap-2 transition-all"
            >
              <span className="hidden xs:inline">+ Launch Scraper</span>
              <span className="xs:hidden">+ Launch</span>
            </button>
          </div>
        </header>

        {/* Tab Views */}
        <main className="flex-1 overflow-y-auto p-3.5 sm:p-6 lg:p-8">
          {currentTab === "dashboard" && (
            <DashboardPage
              stats={stats}
              sessions={sessions}
              schedules={schedules}
              onOpenLaunchModal={handleOpenLaunchModal}
              onOpenScheduleModal={handleOpenScheduleModal}
              onSelectTab={handleSelectTab}
              onViewSessionMedia={handleViewSessionMedia}
              onRefresh={loadData}
            />
          )}

          {currentTab === "media" && (
            <MediaExplorerPage
              categories={datasets}
              initialSessionId={mediaSessionFilter}
              onClearSessionId={() => {
                setMediaSessionFilter(null);
                setUrlState({ session_id: null }, "replace");
              }}
            />
          )}

          {currentTab === "datasets" && (
            <DatasetsPage categories={datasets} onRefresh={loadData} />
          )}

          {currentTab === "schedules" && (
            <SchedulesPage
              schedules={schedules}
              categories={datasets}
              onRefresh={loadData}
            />
          )}

          {currentTab === "structured" && <StructuredDataPage />}

          {currentTab === "ai" && <AiStudioPage categories={datasets} />}

          {currentTab === "settings" && <SettingsPage />}
        </main>
      </div>

      {/* Scraper Launch Modal */}
      <ScraperLaunchModal
        categories={datasets}
        isOpen={launchModalOpen}
        onClose={handleCloseLaunchModal}
        onLaunched={() => {
          loadData();
          handleSelectTab("dashboard");
        }}
        onOpenScheduleModal={(prefill) => {
          handleOpenScheduleModal(prefill);
        }}
      />

      {/* Schedule Automation Modal */}
      <ScheduleModal
        categories={datasets}
        isOpen={scheduleModalOpen}
        onClose={handleCloseScheduleModal}
        prefilledConfig={schedulePrefill}
        onSaved={() => {
          loadData();
          handleSelectTab("schedules");
        }}
      />
    </div>
  );
};
