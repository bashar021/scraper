import React, { useState } from "react";
import {
  Calendar,
  Database,
  Globe,
  Layers,
  Loader2,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import type { Dataset, ScraperCategory, ScraperSession } from "@/types/scraper";
import { createDataset, startScrape } from "@/api/scraperApi";

interface ScraperLaunchModalProps {
  categories: Dataset[];
  isOpen: boolean;
  onClose: () => void;
  onLaunched: (session: ScraperSession) => void;
  onOpenScheduleModal?: (prefilledConfig: any) => void;
}

export const ScraperLaunchModal: React.FC<ScraperLaunchModalProps> = ({
  categories: datasets,
  isOpen,
  onClose,
  onLaunched,
  onOpenScheduleModal,
}) => {
  if (!isOpen) return null;

  const [scrapeType, setScrapeType] = useState<"media" | "structured">("media");
  const [keywords, setKeywords] = useState("");
  const [seedUrl, setSeedUrl] = useState("");
  const [datasetId, setDatasetId] = useState<string>(datasets[0]?.id || "");
  const [maxImages, setMaxImages] = useState(100);
  const [maxPages, setMaxPages] = useState(25);
  const [depth, setDepth] = useState(1);
  const [sources, setSources] = useState<string[]>([
    "bing",
    "wikimedia",
    "openverse",
    "duckduckgo",
  ]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (!datasetId && datasets.length > 0) {
      setDatasetId(datasets[0].id);
    }
  }, [datasets, datasetId]);

  // Quick inline dataset creation
  const [showQuickCreate, setShowQuickCreate] = useState(false);
  const [quickDatasetName, setQuickDatasetName] = useState("");
  const [quickOcrType, setQuickOcrType] = useState("general");
  const [creatingDataset, setCreatingDataset] = useState(false);

  const availableSources = [
    { id: "bing", name: "Bing Images", desc: "High-res search results" },
    { id: "wikimedia", name: "Wikimedia Commons", desc: "Verified Creative Commons" },
    { id: "openverse", name: "Openverse CC", desc: "Free non-commercial/commercial CC" },
    { id: "duckduckgo", name: "DuckDuckGo", desc: "Zero-tracking image crawler" },
    { id: "flickr", name: "Flickr (API Key)", desc: "High-quality CC photographer albums" },
  ];

  const toggleSource = (sourceId: string) => {
    setSources((prev) =>
      prev.includes(sourceId)
        ? prev.filter((s) => s !== sourceId)
        : [...prev, sourceId]
    );
  };

  const handleQuickCreateDataset = async () => {
    if (!quickDatasetName.trim()) return;
    setCreatingDataset(true);
    try {
      const created = await createDataset(quickDatasetName.trim(), undefined, quickOcrType);
      datasets.push(created);
      setDatasetId(created.id);
      setQuickDatasetName("");
      setShowQuickCreate(false);
    } catch (e: any) {
      alert(`Could not create dataset: ${e.message}`);
    } finally {
      setCreatingDataset(false);
    }
  };

  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const kw = keywords.trim();
    const seed = seedUrl.trim();

    if (!kw && !seed) {
      setError("Please provide either search keywords or a target seed URL.");
      return;
    }

    setLoading(true);
    try {
      const session = await startScrape({
        keywords: kw || undefined,
        seed_url: seed || undefined,
        scrape_type: scrapeType,
        dataset_id: datasetId || undefined,
        category_id: datasetId || undefined,
        max_images: maxImages,
        max_pages: maxPages,
        depth: depth,
        sources: sources,
      });
      onLaunched(session);
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to start scraping job.");
    } finally {
      setLoading(false);
    }
  };

  const handleScheduleInstead = () => {
    if (onOpenScheduleModal) {
      onOpenScheduleModal({
        keywords,
        seed_url: seedUrl,
        scrape_type: scrapeType,
        dataset_id: datasetId,
        category_id: datasetId,
        max_images: maxImages,
        max_pages: maxPages,
        depth,
        sources,
      });
      onClose();
    }
  };

  const selectedDataset = datasets.find((d) => d.id === datasetId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[94vh] sm:max-h-[90vh]">
        {/* Header */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-cyan-50 text-cyan-600 border border-cyan-200 flex items-center justify-center shrink-0">
              <Play className="w-4 h-4 fill-cyan-600" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight truncate">
                Launch Scraping Job
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                Multi-source search or direct URL crawler
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleLaunch} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 sm:space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {error}
            </div>
          )}

          {/* Mode Selector */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setScrapeType("media")}
              className={`p-3.5 rounded-xl border flex items-center gap-3 text-left transition-all ${
                scrapeType === "media"
                  ? "bg-cyan-50 border-cyan-300 text-cyan-900 shadow-2xs"
                  : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Layers className="w-5 h-5 shrink-0 text-cyan-600" />
              <div>
                <span className="font-semibold text-xs text-slate-900 block">
                  Media & Images
                </span>
                <span className="text-[11px] text-slate-500">
                  Deduplicated photos & standardized WebP
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setScrapeType("structured")}
              className={`p-3.5 rounded-xl border flex items-center gap-3 text-left transition-all ${
                scrapeType === "structured"
                  ? "bg-indigo-50 border-indigo-300 text-indigo-900 shadow-2xs"
                  : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Globe className="w-5 h-5 shrink-0 text-indigo-600" />
              <div>
                <span className="font-semibold text-xs text-slate-900 block">
                  Web Intelligence
                </span>
                <span className="text-[11px] text-slate-500">
                  Markdown, meta tags & articles
                </span>
              </div>
            </button>
          </div>

          {/* Target Dataset Selection with Permanent Deduplication Map Info */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-cyan-600" />
                Target Dataset
              </label>
              <button
                type="button"
                onClick={() => setShowQuickCreate(!showQuickCreate)}
                className="text-[11px] text-cyan-700 hover:text-cyan-900 font-semibold flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                {showQuickCreate ? "Cancel" : "Create New Dataset"}
              </button>
            </div>

            {/* Quick Create Inline Drawer */}
            {showQuickCreate && (
              <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-2.5 shadow-2xs">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={quickDatasetName}
                    onChange={(e) => setQuickDatasetName(e.target.value)}
                    placeholder="New Dataset Name"
                    className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-cyan-600"
                  />
                  <select
                    value={quickOcrType}
                    onChange={(e) => setQuickOcrType(e.target.value)}
                    className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-800"
                  >
                    <option value="general">General Media</option>
                    <option value="odometer">Odometer Digits</option>
                    <option value="license_plate">License Plates</option>
                    <option value="invoice">Invoices / Receipts</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handleQuickCreateDataset}
                  disabled={creatingDataset || !quickDatasetName.trim()}
                  className="w-full py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs disabled:opacity-50 shadow-2xs"
                >
                  {creatingDataset ? "Saving..." : "Save & Select Dataset"}
                </button>
              </div>
            )}

            <select
              value={datasetId}
              onChange={(e) => setDatasetId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm focus:outline-none focus:border-cyan-600 text-slate-900"
            >
              <option value="">No Dataset (Default / Global Memory)</option>
              {datasets.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.ocr_type}) — {d.image_count} images ({d.memorized_map_keys || d.image_count} memorized keys)
                </option>
              ))}
            </select>

            {/* Deduplication Guarantee Note */}
            <div className="flex items-start gap-2 pt-1 text-[11px] text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                <strong>Permanent Hash Map Active:</strong> All images scraped into{" "}
                <span className="text-slate-800 font-semibold">{selectedDataset ? selectedDataset.name : "this dataset"}</span> are
                registered in a persistent deduplication map. If you delete an image later, its map key is{" "}
                <span className="text-cyan-700 font-bold">never deleted</span>, ensuring it will never be downloaded again from the web.
              </span>
            </div>
          </div>

          {/* Keywords / Search Query */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Target Keywords (Autonomous Search)
            </label>
            <input
              type="text"
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder="e.g. car odometer display, vintage watches, invoice receipts"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm focus:outline-none focus:border-cyan-600 text-slate-900 placeholder-slate-400"
            />
          </div>

          {/* Seed URL */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Seed URL (Optional Direct Crawl)
            </label>
            <input
              type="url"
              value={seedUrl}
              onChange={(e) => setSeedUrl(e.target.value)}
              placeholder="https://example.com/gallery or leave blank for autonomous search"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm focus:outline-none focus:border-cyan-600 text-slate-900 placeholder-slate-400"
            />
          </div>

          {/* Multi-Source Checkboxes (Media only) */}
          {scrapeType === "media" && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                Enabled Harvester Engines
              </label>
              <div className="grid grid-cols-2 gap-2">
                {availableSources.map((s) => {
                  const isChecked = sources.includes(s.id);
                  return (
                    <div
                      key={s.id}
                      onClick={() => toggleSource(s.id)}
                      className={`p-2.5 rounded-xl border text-xs cursor-pointer flex items-center justify-between transition-all ${
                        isChecked
                          ? "bg-cyan-50 border-cyan-300 text-slate-900 shadow-2xs"
                          : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
                      }`}
                    >
                      <div>
                        <span className="font-semibold block">{s.name}</span>
                        <span className="text-[10px] text-slate-500">{s.desc}</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {}}
                        className="rounded border-slate-300 text-cyan-600 cursor-pointer focus:ring-cyan-500"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Crawler Quotas */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">
                Max Images
              </label>
              <input
                type="number"
                min={1}
                max={5000}
                value={maxImages}
                onChange={(e) => setMaxImages(parseInt(e.target.value) || 50)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">
                Max Pages
              </label>
              <input
                type="number"
                min={1}
                max={200}
                value={maxPages}
                onChange={(e) => setMaxPages(parseInt(e.target.value) || 10)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">
                Crawl Depth
              </label>
              <input
                type="number"
                min={0}
                max={5}
                value={depth}
                onChange={(e) => setDepth(parseInt(e.target.value) || 1)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs text-slate-900"
              />
            </div>
          </div>

          {/* Submit & Schedule Buttons */}
          <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleScheduleInstead}
              className="text-xs text-indigo-700 hover:text-indigo-900 font-semibold flex items-center justify-center sm:justify-start gap-1.5"
            >
              <Calendar className="w-3.5 h-3.5" />
              Automate this on a Cron Schedule
            </button>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 sm:flex-initial px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 sm:flex-initial px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-sky-600 hover:from-cyan-500 hover:to-sky-500 text-white font-bold text-xs shadow-md shadow-cyan-600/20 flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
              >
                {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                {loading ? "Launching Job..." : "Start Scraping"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
