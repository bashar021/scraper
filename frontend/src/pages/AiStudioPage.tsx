import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Play,
  RotateCw,
  Sparkles,
  StopCircle,
} from "lucide-react";
import type { AiConfig, ScraperCategory, ScraperLabelJob } from "@/types/scraper";
import { getAiConfig, getLabelJobs, startLabelJob, stopLabelJob } from "@/api/scraperApi";

interface AiStudioPageProps {
  categories: ScraperCategory[];
}

export const AiStudioPage: React.FC<AiStudioPageProps> = ({ categories }) => {
  const [config, setConfig] = useState<AiConfig | null>(null);
  const [jobs, setJobs] = useState<ScraperLabelJob[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>(categories[0]?.id || "");
  const [selectedPromptId, setSelectedPromptId] = useState<string>("odometer_reading");
  const [customPrompt, setCustomPrompt] = useState<string>("");
  const [selectedModel, setSelectedModel] = useState<string>("gemini-3.5-flash-lite");
  const [limit, setLimit] = useState<number>(50);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stoppingJobId, setStoppingJobId] = useState<string | null>(null);

  const fetchState = async () => {
    try {
      const [cfg, jList] = await Promise.all([getAiConfig(), getLabelJobs()]);
      setConfig(cfg);
      setJobs(jList);
      if (cfg.prompts.length > 0 && !selectedPromptId) {
        setSelectedPromptId(cfg.prompts[0].id);
      }
    } catch (e: any) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchState();
    const interval = setInterval(fetchState, 4000);
    return () => clearInterval(interval);
  }, []);

  const handleStartBatchJob = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const activePrompt =
      selectedPromptId === "custom"
        ? customPrompt
        : config?.prompts.find((p) => p.id === selectedPromptId)?.prompt;

    try {
      await startLabelJob({
        category_id: selectedCategory || undefined,
        prompt: activePrompt,
        model: selectedModel,
        limit,
      });
      fetchState();
    } catch (err: any) {
      setError(err.message || "Failed to start batch labeling job.");
    } finally {
      setLoading(false);
    }
  };

  const handleStop = async (id: string) => {
    setStoppingJobId(id);
    try {
      await stopLabelJob(id);
      fetchState();
    } catch (e: any) {
      alert(`Stop error: ${e.message}`);
    } finally {
      setStoppingJobId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-cyan-600" />
          AI Vision & Auto-Label Studio (Gemini)
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Automatically run multimodal Gemini Vision models over scraped dataset images to extract OCR text and 2D bounding boxes.
        </p>
      </div>

      {!config?.has_api_key && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
          <div>
            <p className="font-semibold">Gemini API Key Missing</p>
            <p className="text-amber-700 mt-0.5">
              Set GEMINI_API_KEY in backend/.env or your system environment variables to enable AI labeling.
            </p>
          </div>
        </div>
      )}

      {/* Batch Runner Form */}
      <form onSubmit={handleStartBatchJob} className="p-6 rounded-2xl bg-white border border-slate-200 space-y-4 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900">Start Batch Auto-Labeling</h3>

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
              Target Collection
            </label>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-cyan-600"
            >
              <option value="">All Collections</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
              Gemini Vision Model
            </label>
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-cyan-600"
            >
              {config?.available_models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
              Batch Limit (Images)
            </label>
            <input
              type="number"
              min="1"
              max="5000"
              value={limit}
              onChange={(e) => setLimit(parseInt(e.target.value) || 50)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-slate-900 focus:bg-white focus:outline-none focus:border-cyan-600"
            />
          </div>
        </div>

        {/* Prompt Selector */}
        <div>
          <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">
            Extraction Prompt Template
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {config?.prompts.map((p) => (
              <div
                key={p.id}
                onClick={() => setSelectedPromptId(p.id)}
                className={`p-3 rounded-xl border text-xs cursor-pointer transition-all ${
                  selectedPromptId === p.id
                    ? "bg-cyan-50 border-cyan-300 text-cyan-900 font-semibold shadow-2xs"
                    : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                {p.name}
              </div>
            ))}
          </div>
        </div>

        {selectedPromptId === "custom" && (
          <div>
            <textarea
              rows={3}
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="Enter custom Gemini instructions..."
              className="w-full p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 font-mono focus:bg-white focus:outline-none focus:border-cyan-600"
            />
          </div>
        )}

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 text-white font-bold text-xs flex items-center gap-2 shadow-sm hover:from-cyan-500 hover:to-indigo-500 disabled:opacity-50 transition-all"
          >
            <Play className="w-3.5 h-3.5 fill-white" />
            {loading ? "Launching Job..." : "Start AI Auto-Label Batch"}
          </button>
        </div>
      </form>

      {/* Label Jobs History */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-slate-900">Batch Labeling Queue & History</h3>
        {jobs.length === 0 ? (
          <p className="text-xs text-slate-500 p-6 text-center border border-dashed border-slate-200 rounded-xl bg-white shadow-xs">
            No labeling jobs run yet.
          </p>
        ) : (
          <div className="space-y-2">
            {jobs.map((job) => (
              <div
                key={job.id}
                className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-slate-800 font-semibold">
                      Job #{job.id.slice(0, 8)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold ${
                        job.status === "completed"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : job.status === "running"
                          ? "bg-cyan-50 text-cyan-700 border border-cyan-200 animate-pulse"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {job.status}
                    </span>
                  </div>
                  <div className="text-slate-500 mt-1 flex items-center gap-4 text-[11px] font-mono">
                    <span>
                      Processed: {job.processed} / {job.total}
                    </span>
                    <span className="text-emerald-700 font-semibold">Saved: {job.saved}</span>
                    <span className="text-rose-600">Failed: {job.failed}</span>
                  </div>
                </div>

                {job.status === "running" && (
                  <button
                    onClick={() => handleStop(job.id)}
                    disabled={stoppingJobId === job.id}
                    className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold hover:bg-rose-100 transition-colors disabled:opacity-50 inline-flex items-center gap-1.5"
                  >
                    {stoppingJobId === job.id ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Stopping...
                      </>
                    ) : (
                      "Stop Job"
                    )}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
