import React, { useState } from "react";
import {
  Code2,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Play,
  Search,
} from "lucide-react";
import { previewStructuredScrape } from "@/api/scraperApi";

export const StructuredDataPage: React.FC = () => {
  const [testUrl, setTestUrl] = useState("https://en.wikipedia.org/wiki/Web_scraping");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<"markdown" | "metadata" | "json">("markdown");

  const handleTestScrape = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testUrl.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const data = await previewStructuredScrape(testUrl.trim());
      setResult(data);
    } catch (err: any) {
      setError(err.message || "Failed to extract structured data.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <Globe className="w-5 h-5 text-indigo-600" />
          Web Intelligence & Markdown Extractor
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Extract article markdown, OpenGraph cards, JSON-LD schemas, and custom CSS elements cleanly.
        </p>
      </div>

      {/* URL Test Runner Box */}
      <form onSubmit={handleTestScrape} className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3 shadow-xs">
        <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider block">
          Target Webpage URL
        </label>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <input
            type="url"
            required
            value={testUrl}
            onChange={(e) => setTestUrl(e.target.value)}
            placeholder="https://example.com/blog/article"
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-slate-900 focus:bg-white focus:outline-none focus:border-indigo-600 placeholder-slate-400"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-white" />}
            {loading ? "Extracting..." : "Scrape Page"}
          </button>
        </div>
      </form>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
          {error}
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !result && (
        <div className="p-8 rounded-2xl bg-white border border-slate-200 text-center space-y-3 animate-in fade-in shadow-xs">
          <Loader2 className="w-8 h-8 text-indigo-600 animate-spin mx-auto" />
          <h4 className="text-sm font-semibold text-slate-800">Extracting Clean Markdown & Metadata...</h4>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Parsing DOM tree, stripping boilerplate/ads, and converting HTML semantic blocks into standardized markdown.
          </p>
        </div>
      )}

      {/* Extracted Intelligence Viewer */}
      {result && (
        <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-4 animate-in fade-in shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-200 gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">{result.title || "Untitled Page"}</h3>
              {result.description && (
                <p className="text-xs text-slate-500 mt-0.5">{result.description}</p>
              )}
            </div>

            {/* Sub-tabs */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
              <button
                onClick={() => setActiveSubTab("markdown")}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  activeSubTab === "markdown"
                    ? "bg-white text-indigo-700 shadow-2xs font-semibold"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Markdown Content
              </button>
              <button
                onClick={() => setActiveSubTab("metadata")}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  activeSubTab === "metadata"
                    ? "bg-white text-indigo-700 shadow-2xs font-semibold"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                OpenGraph / Meta
              </button>
              <button
                onClick={() => setActiveSubTab("json")}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  activeSubTab === "json"
                    ? "bg-white text-indigo-700 shadow-2xs font-semibold"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                JSON-LD
              </button>
            </div>
          </div>

          {activeSubTab === "markdown" && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 font-mono whitespace-pre-wrap max-h-[600px] overflow-y-auto leading-relaxed select-text">
              {result.markdown || "No markdown content extracted."}
            </div>
          )}

          {activeSubTab === "metadata" && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono space-y-2 max-h-[500px] overflow-y-auto">
              <pre className="text-slate-800">
                {JSON.stringify(result.opengraph, null, 2)}
              </pre>
            </div>
          )}

          {activeSubTab === "json" && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono max-h-[500px] overflow-y-auto">
              <pre className="text-slate-800">
                {JSON.stringify(result.json_ld, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
