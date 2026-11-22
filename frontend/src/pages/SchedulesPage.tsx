import React, { useEffect, useState } from "react";
import {
  Calendar,
  CheckCircle,
  Clock,
  Loader2,
  Play,
  Plus,
  RotateCw,
  Trash2,
  XCircle,
} from "lucide-react";
import type { ScraperCategory, ScraperSchedule } from "@/types/scraper";
import { deleteSchedule, triggerScheduleNow, updateSchedule } from "@/api/scraperApi";
import { ScheduleModal } from "@/components/ScheduleModal";
import { onUrlStateChange, parseUrlState, setUrlState } from "@/utils/urlState";

interface SchedulesPageProps {
  schedules: ScraperSchedule[];
  categories: ScraperCategory[];
  onRefresh: () => void;
}

const formatInterval = (seconds?: number | null) => {
  if (!seconds) return "Every 1 hour";
  if (seconds < 3600 || seconds % 3600 !== 0) {
    const mins = Math.round(seconds / 60);
    return mins === 1 ? "Every 1 minute" : `Every ${mins} minutes`;
  }
  const hours = Math.round(seconds / 3600);
  return hours === 1 ? "Every 1 hour" : `Every ${hours} hours`;
};

export const SchedulesPage: React.FC<SchedulesPageProps> = ({
  schedules,
  categories,
  onRefresh,
}) => {
  const [modalOpen, setModalOpen] = useState(parseUrlState().modal === "schedule");
  const [editingSchedule, setEditingSchedule] = useState<ScraperSchedule | null>(null);
  const [triggeringScheduleId, setTriggeringScheduleId] = useState<string | null>(null);
  const [togglingScheduleId, setTogglingScheduleId] = useState<string | null>(null);
  const [deletingScheduleId, setDeletingScheduleId] = useState<string | null>(null);

  useEffect(() => {
    return onUrlStateChange((state) => {
      setModalOpen(state.modal === "schedule");
    });
  }, []);

  const handleToggle = async (schedule: ScraperSchedule) => {
    setTogglingScheduleId(schedule.id);
    try {
      await updateSchedule(schedule.id, { is_enabled: !schedule.is_enabled });
      onRefresh();
    } catch (e: any) {
      alert(`Toggle failed: ${e.message}`);
    } finally {
      setTogglingScheduleId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm("Delete this recurring schedule permanently?")) {
      setDeletingScheduleId(id);
      try {
        await deleteSchedule(id);
        onRefresh();
      } catch (e: any) {
        alert(`Delete failed: ${e.message}`);
      } finally {
        setDeletingScheduleId(null);
      }
    }
  };

  const handleTrigger = async (id: string) => {
    setTriggeringScheduleId(id);
    try {
      await triggerScheduleNow(id);
      alert("Job triggered successfully! It is now running in the background.");
      onRefresh();
    } catch (e: any) {
      alert(`Trigger failed: ${e.message}`);
    } finally {
      setTriggeringScheduleId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Calendar className="w-5 h-5 text-emerald-600" />
            Automated Scraping Schedules (Cron)
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Configure autonomous scraping jobs that keep running on your server on a recurring cadence.
          </p>
        </div>

        <button
          onClick={() => {
            setEditingSchedule(null);
            setModalOpen(true);
            setUrlState({ modal: "schedule" }, "push");
          }}
          className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-2 shadow-md shadow-emerald-600/20 transition-all"
        >
          <Plus className="w-4 h-4" />
          Add Recurring Schedule
        </button>
      </div>

      {/* Schedules List */}
      {schedules.length === 0 ? (
        <div className="p-12 text-center border border-dashed border-slate-200 rounded-2xl bg-white space-y-3 shadow-xs">
          <Clock className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="text-sm font-semibold text-slate-800">No Automated Schedules Configured</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Create recurring intervals (e.g. every 6 hours) or cron schedules so the server automatically scrapes data from the internet.
          </p>
          <button
            onClick={() => {
              setEditingSchedule(null);
              setModalOpen(true);
            }}
            className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition-colors"
          >
            Create First Schedule
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {schedules.map((sched) => {
            const cat = categories.find((c) => c.id === sched.category_id);
            return (
              <div
                key={sched.id}
                className="p-5 rounded-2xl bg-white border border-slate-200 hover:border-slate-300 hover:shadow-md transition-all flex flex-col justify-between space-y-4 shadow-xs"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                        sched.is_enabled
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {sched.is_enabled ? "Active" : "Paused"}
                    </span>

                    <button
                      onClick={() => handleToggle(sched)}
                      disabled={togglingScheduleId === sched.id}
                      className="text-xs text-slate-500 hover:text-slate-900 underline font-medium disabled:opacity-50 inline-flex items-center gap-1"
                    >
                      {togglingScheduleId === sched.id && <Loader2 className="w-3 h-3 animate-spin text-slate-500" />}
                      {sched.is_enabled ? "Pause" : "Resume"}
                    </button>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 mt-2">{sched.name}</h3>
                  {sched.description && (
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">{sched.description}</p>
                  )}

                  <div className="mt-4 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs font-mono">
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Cadence:</span>
                      <span className="text-cyan-700 font-semibold">
                        {sched.trigger_type === "interval"
                          ? formatInterval(sched.interval_seconds)
                          : sched.cron_expression}
                      </span>
                    </div>
                    {sched.config?.keywords && (
                      <div className="flex items-center justify-between text-slate-600 truncate">
                        <span>Keywords:</span>
                        <span className="text-slate-900 truncate max-w-[150px] font-medium">
                          {sched.config.keywords}
                        </span>
                      </div>
                    )}
                    {cat && (
                      <div className="flex items-center justify-between text-slate-600">
                        <span>Collection:</span>
                        <span className="text-indigo-700 font-sans font-medium">{cat.name}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between text-slate-500 text-[11px] pt-1 border-t border-slate-200">
                      <span>Runs triggered:</span>
                      <span className="font-semibold">{sched.total_runs}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    onClick={() => handleTrigger(sched.id)}
                    disabled={triggeringScheduleId === sched.id}
                    className="px-3 py-1.5 rounded-lg bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    {triggeringScheduleId === sched.id ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-800" />
                        Starting...
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-cyan-800" />
                        Run Now
                      </>
                    )}
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        setEditingSchedule(sched);
                        setModalOpen(true);
                        setUrlState({ modal: "schedule" }, "push");
                      }}
                      className="text-xs px-2.5 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 font-medium transition-colors"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDelete(sched.id)}
                      disabled={deletingScheduleId === sched.id}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-50"
                    >
                      {deletingScheduleId === sched.id ? (
                        <Loader2 className="w-4 h-4 animate-spin text-rose-600" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal */}
      <ScheduleModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setUrlState({ modal: null }, "push");
        }}
        categories={categories}
        existingSchedule={editingSchedule}
        onSaved={() => onRefresh()}
      />
    </div>
  );
};
