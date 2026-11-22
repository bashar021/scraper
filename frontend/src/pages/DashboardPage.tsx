import React, { useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Layers,
  Loader2,
  Pause,
  Play,
  RotateCw,
  StopCircle,
  Zap,
} from "lucide-react";
import type { ScraperSchedule, ScraperSession, ScraperStats } from "@/types/scraper";
import { rerunSession, stopSession, triggerScheduleNow } from "@/api/scraperApi";
import { StatsCards } from "@/components/StatsCards";

interface DashboardPageProps {
  stats: ScraperStats | null;
  sessions: ScraperSession[];
  schedules: ScraperSchedule[];
  onOpenLaunchModal: () => void;
  onOpenScheduleModal: (config?: any) => void;
  onSelectTab: (tab: any) => void;
  onViewSessionMedia?: (sessionId: string) => void;
  onRefresh: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  stats,
  sessions,
  schedules,
  onOpenLaunchModal,
  onOpenScheduleModal,
  onSelectTab,
  onViewSessionMedia,
  onRefresh,
}) => {
  const activeSessions = sessions.filter(
    (s) => s.status === "running" || s.status === "pending"
  );
  const recentSessions = sessions.slice(0, 10);
  const enabledSchedules = schedules.filter((s) => s.is_enabled);

  const [actionLoading, setActionLoading] = useState<Record<string, "stop" | "rerun">>({});
  const [triggeringScheduleId, setTriggeringScheduleId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setTimeout(() => setIsRefreshing(false), 400);
    }
  };

  const handleStopSession = async (id: string) => {
    setActionLoading((prev) => ({ ...prev, [id]: "stop" }));
    try {
      await stopSession(id);
      onRefresh();
    } catch (e: any) {
      alert(`Stop error: ${e.message}`);
    } finally {
      setActionLoading((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  };

  const handleRerunSession = async (id: string) => {
    setActionLoading((prev) => ({ ...prev, [id]: "rerun" }));
    try {
      await rerunSession(id);
      onRefresh();
    } catch (e: any) {
      alert(`Rerun error: ${e.message}`);
    } finally {
      setActionLoading((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  };

  const handleTriggerSchedule = async (id: string) => {
    setTriggeringScheduleId(id);
    try {
      await triggerScheduleNow(id);
      alert("Scheduled job triggered immediately!");
      onRefresh();
    } catch (e: any) {
      alert(`Trigger error: ${e.message}`);
    } finally {
      setTriggeringScheduleId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Metric Cards Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-slate-900 tracking-tight">System Performance & Storage</h3>
          <p className="text-xs text-slate-500">Live operational metrics and storage consumption</p>
        </div>
        <button
          onClick={handleManualRefresh}
          disabled={isRefreshing}
          className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 shadow-sm transition-colors disabled:opacity-50"
          title="Refresh metrics"
        >
          <RotateCw className={`w-4 h-4 ${isRefreshing ? "animate-spin text-cyan-600" : ""}`} />
        </button>
      </div>

      {/* Metric Cards */}
      <StatsCards
        stats={stats}
        onOpenStudio={onOpenLaunchModal}
        onOpenSchedules={() => onSelectTab("schedules")}
      />

      {/* Active Running Jobs Section */}
      {activeSessions.length > 0 && (
        <div className="p-5 rounded-2xl bg-cyan-50/70 border border-cyan-200 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-cyan-900 flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-600"></span>
              </span>
              Active Scraping Sessions ({activeSessions.length})
            </h3>
          </div>

          <div className="space-y-2">
            {activeSessions.map((s) => (
              <div
                key={s.id}
                className="p-3.5 rounded-xl bg-white border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-800 break-all sm:break-normal">
                      {s.seed_url.startsWith("auto:")
                        ? `Search: "${s.seed_url.replace("auto:", "")}"`
                        : s.seed_url}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-cyan-100 text-cyan-800 text-[10px] border border-cyan-200 uppercase font-sans font-medium shrink-0">
                      {s.scrape_type}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-4 gap-y-1 font-sans">
                    <span>
                      Items saved:{" "}
                      <strong className="text-cyan-700 font-mono">
                        {s.scrape_type === "media" ? s.image_count : s.items_count}
                      </strong>
                    </span>
                    <span>
                      Pages visited:{" "}
                      <strong className="text-slate-800 font-mono">{s.pages_visited}</strong>
                    </span>
                    <span>Started: {new Date(s.created_at).toLocaleTimeString()}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 shrink-0">
                  <button
                    onClick={() => onViewSessionMedia ? onViewSessionMedia(s.id) : onSelectTab("media")}
                    className="flex-1 sm:flex-initial px-3 py-1.5 rounded-lg bg-cyan-50 text-cyan-800 border border-cyan-200 hover:bg-cyan-100 flex items-center justify-center gap-1.5 font-sans font-semibold text-xs transition-colors"
                    title="View Media for this session"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    View Media
                  </button>
                  <button
                    onClick={() => handleStopSession(s.id)}
                    disabled={actionLoading[s.id] === "stop"}
                    className="flex-1 sm:flex-initial px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 flex items-center justify-center gap-1.5 font-sans font-semibold text-xs transition-colors disabled:opacity-50"
                  >
                    {actionLoading[s.id] === "stop" ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Stopping...
                      </>
                    ) : (
                      <>
                        <StopCircle className="w-3.5 h-3.5" />
                        Stop Run
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Grid: Active Schedules & Recent Runs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        {/* Scheduled Automation Highlights */}
        <div className="lg:col-span-5 p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-600" />
              Automated 24/7 Jobs ({enabledSchedules.length})
            </h3>
            <button
              onClick={() => onSelectTab("schedules")}
              className="text-xs text-cyan-700 hover:underline font-medium"
            >
              Manage all
            </button>
          </div>

          {enabledSchedules.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
              No active schedules configured yet. Use "+ Launch Scraper" or Automation to schedule jobs.
            </div>
          ) : (
            <div className="space-y-2.5">
              {enabledSchedules.slice(0, 4).map((sched) => (
                <div
                  key={sched.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between"
                >
                  <div>
                    <h4 className="font-semibold text-slate-800">{sched.name}</h4>
                    <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                      {sched.trigger_type === "interval"
                        ? (sched.interval_seconds && (sched.interval_seconds < 3600 || sched.interval_seconds % 3600 !== 0)
                            ? `Every ${Math.round(sched.interval_seconds / 60)}m`
                            : `Every ${Math.round((sched.interval_seconds || 3600) / 3600)}h`)
                        : `Cron: ${sched.cron_expression}`}
                    </p>
                  </div>
                  <button
                    onClick={() => handleTriggerSchedule(sched.id)}
                    disabled={triggeringScheduleId === sched.id}
                    className="p-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 shadow-xs disabled:opacity-50"
                    title="Run Now"
                  >
                    {triggeringScheduleId === sched.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-600" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-slate-700" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Scraping Sessions */}
        <div className="lg:col-span-7 p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Recent Execution History</h3>
            <button
              onClick={() => onSelectTab("media")}
              className="text-xs text-cyan-700 hover:underline font-medium"
            >
              View collected items
            </button>
          </div>

          <div className="overflow-x-auto -mx-1 sm:mx-0">
            <table className="w-full text-left text-xs min-w-[500px]">
              <thead>
                <tr className="text-slate-500 border-b border-slate-200 text-[11px] uppercase">
                  <th className="pb-2.5">Target / Seed</th>
                  <th className="pb-2.5">Status</th>
                  <th className="pb-2.5">Yield</th>
                  <th className="pb-2.5">Executed</th>
                  <th className="pb-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                {recentSessions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400 font-sans">
                      No scraping jobs executed yet. Launch a new scrape using the button above.
                    </td>
                  </tr>
                ) : (
                  recentSessions.map((sess) => (
                    <tr
                      key={sess.id}
                      onClick={() => onViewSessionMedia ? onViewSessionMedia(sess.id) : onSelectTab("media")}
                      className="hover:bg-slate-50 cursor-pointer transition-colors group"
                      title="Click to view media for this execution"
                    >
                      <td className="py-2.5 text-slate-800 max-w-[180px] truncate group-hover:text-cyan-700 transition-colors font-medium">
                        {sess.seed_url.replace("auto:", "")}
                      </td>
                      <td className="py-2.5 font-sans">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                            sess.status === "completed"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : sess.status === "running"
                              ? "bg-cyan-50 text-cyan-700 border border-cyan-200 animate-pulse"
                              : sess.status === "stopped"
                              ? "bg-amber-50 text-amber-700 border border-amber-200"
                              : "bg-rose-50 text-rose-700 border border-rose-200"
                          }`}
                        >
                          {sess.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-slate-700">
                        {sess.scrape_type === "media" ? sess.image_count : sess.items_count} items
                      </td>
                      <td className="py-2.5 text-slate-500 font-sans">
                        {new Date(sess.created_at).toLocaleDateString()}
                      </td>
                      <td className="py-2.5 text-right font-sans">
                        <div className="flex items-center justify-end gap-2.5" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => onViewSessionMedia ? onViewSessionMedia(sess.id) : onSelectTab("media")}
                            className="text-cyan-700 hover:text-cyan-900 text-xs font-semibold inline-flex items-center gap-1 hover:underline"
                            title="View Scraped Media"
                          >
                            <Layers className="w-3 h-3" />
                            View Media
                          </button>
                          <button
                            onClick={() => handleRerunSession(sess.id)}
                            disabled={actionLoading[sess.id] === "rerun"}
                            className="text-slate-500 hover:text-cyan-700 text-xs inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                            title="Rerun this scrape"
                          >
                            <RotateCw className={`w-3 h-3 ${actionLoading[sess.id] === "rerun" ? "animate-spin text-cyan-600" : ""}`} />
                            {actionLoading[sess.id] === "rerun" ? "Rerunning..." : "Rerun"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
