import React, { useState } from "react";
import {
  Calendar,
  Clock,
  Layers,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import type { ScraperCategory, ScraperSchedule } from "@/types/scraper";
import { createSchedule, updateSchedule } from "@/api/scraperApi";

interface ScheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories: ScraperCategory[];
  existingSchedule?: ScraperSchedule | null;
  onSaved: (schedule: ScraperSchedule) => void;
  prefilledConfig?: any;
}

export const ScheduleModal: React.FC<ScheduleModalProps> = ({
  isOpen,
  onClose,
  categories,
  existingSchedule,
  onSaved,
  prefilledConfig,
}) => {
  if (!isOpen) return null;

  const [name, setName] = useState(existingSchedule?.name || "Automated Scraper Job");
  const [description, setDescription] = useState(existingSchedule?.description || "");
  const [categoryId, setCategoryId] = useState(existingSchedule?.category_id || categories[0]?.id || "");
  const [triggerType, setTriggerType] = useState<"interval" | "cron">(
    existingSchedule?.trigger_type || "interval"
  );
  
  const initialSeconds = existingSchedule?.interval_seconds ?? 3600;
  const isHoursMultiple = initialSeconds % 3600 === 0 && initialSeconds >= 3600;
  const [intervalUnit, setIntervalUnit] = useState<"minutes" | "hours">(
    isHoursMultiple ? "hours" : "minutes"
  );
  const [intervalValue, setIntervalValue] = useState<number>(
    isHoursMultiple ? Math.round(initialSeconds / 3600) : Math.max(1, Math.round(initialSeconds / 60))
  );

  const [cronExpr, setCronExpr] = useState(existingSchedule?.cron_expression || "0 */6 * * *");
  const [keywords, setKeywords] = useState(
    existingSchedule?.config?.keywords || prefilledConfig?.keywords || ""
  );
  const [seedUrl, setSeedUrl] = useState(
    existingSchedule?.config?.seed_url || prefilledConfig?.seed_url || ""
  );
  const [maxImages, setMaxImages] = useState(
    existingSchedule?.config?.max_images || prefilledConfig?.max_images || 100
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const config = {
      keywords: keywords.trim(),
      seed_url: seedUrl.trim() || undefined,
      max_images: maxImages,
    };

    const calculatedIntervalSeconds =
      triggerType === "interval"
        ? (intervalUnit === "minutes" ? Math.max(1, intervalValue) * 60 : Math.max(1, intervalValue) * 3600)
        : undefined;

    try {
      if (existingSchedule) {
        const res = await updateSchedule(existingSchedule.id, {
          name: name.trim(),
          description: description.trim() || null,
          category_id: categoryId || null,
          trigger_type: triggerType,
          interval_seconds: calculatedIntervalSeconds,
          cron_expression: triggerType === "cron" ? cronExpr.trim() : undefined,
          config,
        });
        onSaved(res);
      } else {
        const res = await createSchedule({
          name: name.trim(),
          description: description.trim() || undefined,
          category_id: categoryId || undefined,
          trigger_type: triggerType,
          interval_seconds: calculatedIntervalSeconds,
          cron_expression: triggerType === "cron" ? cronExpr.trim() : undefined,
          is_enabled: true,
          config,
        });
        onSaved(res);
      }
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to save schedule.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl overflow-hidden shadow-2xl flex flex-col max-h-[94vh] sm:max-h-[90vh]">
        {/* Header */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight truncate">
                {existingSchedule ? "Edit Scheduled Job" : "Create Automated Recurring Job"}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                Runs automatically in the background on your server
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 overflow-y-auto">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Job Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Scrape Vintage Cars Every 6 Hours"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-cyan-600 focus:ring-1 focus:ring-cyan-600 transition-all"
            />
          </div>

          {/* Trigger Cadence */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Recurrence Trigger
            </label>
            <div className="grid grid-cols-2 gap-2 mb-3">
              <button
                type="button"
                onClick={() => setTriggerType("interval")}
                className={`py-2 px-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-2 transition-all ${
                  triggerType === "interval"
                    ? "bg-cyan-50 text-cyan-900 border-cyan-300 shadow-2xs"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <Clock className="w-3.5 h-3.5 text-cyan-600" />
                Interval Cadence
              </button>
              <button
                type="button"
                onClick={() => setTriggerType("cron")}
                className={`py-2 px-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-2 transition-all ${
                  triggerType === "cron"
                    ? "bg-cyan-50 text-cyan-900 border-cyan-300 shadow-2xs"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <Calendar className="w-3.5 h-3.5 text-cyan-600" />
                Cron Expression
              </button>
            </div>

            {triggerType === "interval" ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs text-slate-600 font-medium">Run automatically every</span>
                  <input
                    type="number"
                    min="1"
                    max={intervalUnit === "minutes" ? 10080 : 720}
                    value={intervalValue}
                    onChange={(e) => setIntervalValue(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-20 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-sm font-mono text-center text-slate-900 focus:outline-none focus:border-cyan-600 focus:ring-1 focus:ring-cyan-600 transition-all shadow-2xs"
                  />
                  <select
                    value={intervalUnit}
                    onChange={(e) => {
                      const newUnit = e.target.value as "minutes" | "hours";
                      if (newUnit === "minutes" && intervalUnit === "hours") {
                        setIntervalValue((prev) => prev * 60);
                      } else if (newUnit === "hours" && intervalUnit === "minutes") {
                        setIntervalValue((prev) => Math.max(1, Math.round(prev / 60)));
                      }
                      setIntervalUnit(newUnit);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 focus:outline-none focus:border-cyan-600 focus:ring-1 focus:ring-cyan-600 transition-all cursor-pointer shadow-2xs"
                  >
                    <option value="minutes">Minute(s)</option>
                    <option value="hours">Hour(s)</option>
                  </select>
                </div>

                {/* Quick interval presets */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] text-slate-400 font-medium mr-0.5">Presets:</span>
                  {[
                    { label: "15 min", val: 15, unit: "minutes" as const },
                    { label: "30 min", val: 30, unit: "minutes" as const },
                    { label: "1 hour", val: 1, unit: "hours" as const },
                    { label: "6 hours", val: 6, unit: "hours" as const },
                    { label: "12 hours", val: 12, unit: "hours" as const },
                    { label: "24 hours", val: 24, unit: "hours" as const },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setIntervalUnit(preset.unit);
                        setIntervalValue(preset.val);
                      }}
                      className={`px-2 py-0.5 rounded text-[11px] font-medium border transition-colors ${
                        intervalUnit === preset.unit && intervalValue === preset.val
                          ? "bg-cyan-50 border-cyan-300 text-cyan-800 font-semibold"
                          : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <input
                  type="text"
                  value={cronExpr}
                  onChange={(e) => setCronExpr(e.target.value)}
                  placeholder="0 */6 * * * (Standard 5-field cron)"
                  className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-mono text-cyan-700 focus:border-cyan-600"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Example: `0 3 * * *` (daily at 3:00 AM UTC), `0 */4 * * *` (every 4 hours)
                </p>
              </div>
            )}
          </div>

          {/* Search Keywords */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Search Keywords
            </label>
            <input
              type="text"
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder="e.g. vintage sports car dashboard"
              className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-cyan-600"
            />
          </div>

          {/* Target Collection */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Save To Collection
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-cyan-600"
            >
              <option value="">Uncategorized</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Footer */}
          <div className="pt-4 border-t border-slate-200 flex flex-col-reverse sm:flex-row justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2 rounded-xl text-xs text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors text-center"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs disabled:opacity-50 shadow-sm transition-colors text-center inline-flex items-center justify-center gap-1.5"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {loading ? "Saving..." : existingSchedule ? "Update Schedule" : "Create Schedule"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
