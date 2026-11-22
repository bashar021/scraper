import React, { useEffect, useState } from "react";
import {
  CheckSquare,
  Download,
  Filter,
  FolderInput,
  Image as ImageIcon,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  Square,
  Trash2,
  X,
} from "lucide-react";
import type { ScraperCategory, ScraperImage } from "@/types/scraper";
import {
  batchDeleteImages,
  batchUpdateCategory,
  deleteImage,
  downloadImagesZip,
  getImages,
  getImageUrl,
} from "@/api/scraperApi";
import { ImageDetailModal } from "@/components/ImageDetailModal";
import { onUrlStateChange, parseUrlState, setUrlState } from "@/utils/urlState";

interface MediaExplorerPageProps {
  categories: ScraperCategory[];
  initialSessionId?: string | null;
  onClearSessionId?: () => void;
}

export const MediaExplorerPage: React.FC<MediaExplorerPageProps> = ({
  categories,
  initialSessionId,
  onClearSessionId,
}) => {
  const urlInit = parseUrlState();
  const [images, setImages] = useState<ScraperImage[]>([]);
  const [total, setTotal] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>(urlInit.dataset_id || "");
  const [sessionFilter, setSessionFilter] = useState<string>(
    urlInit.session_id || initialSessionId || ""
  );
  const [gtFilter, setGtFilter] = useState<string>(urlInit.gt || "all");
  const [providerFilter, setProviderFilter] = useState<string>(urlInit.provider || "");
  const [search, setSearch] = useState<string>(urlInit.search || "");
  const [activeImage, setActiveImage] = useState<ScraperImage | null>(null);
  const [loading, setLoading] = useState(false);
  const [batchCategoryModal, setBatchCategoryModal] = useState(false);
  const [targetCatId, setTargetCatId] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isBatchDeleting, setIsBatchDeleting] = useState(false);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [isUpdatingCategory, setIsUpdatingCategory] = useState(false);

  // Sync state on popstate (browser back/forward)
  useEffect(() => {
    return onUrlStateChange((state) => {
      setCategoryFilter(state.dataset_id || "");
      setSessionFilter(state.session_id || "");
      setGtFilter(state.gt || "all");
      setProviderFilter(state.provider || "");
      setSearch(state.search || "");
      if (!state.image_id) {
        setActiveImage(null);
      }
    });
  }, []);

  useEffect(() => {
    if (initialSessionId !== undefined) {
      setSessionFilter(initialSessionId || "");
    }
  }, [initialSessionId]);

  // Sync filters to URL query params on change
  useEffect(() => {
    setUrlState(
      {
        dataset_id: categoryFilter || null,
        session_id: sessionFilter || null,
        gt: gtFilter !== "all" ? gtFilter : null,
        provider: providerFilter || null,
        search: search.trim() || null,
      },
      "replace"
    );
  }, [categoryFilter, sessionFilter, gtFilter, providerFilter, search]);

  const fetchImages = async () => {
    setLoading(true);
    try {
      const res = await getImages({
        category_id: categoryFilter || undefined,
        dataset_id: categoryFilter || undefined,
        session_id: sessionFilter || undefined,
        has_ground_truth:
          gtFilter === "labeled" ? true : gtFilter === "unlabeled" ? false : undefined,
        provider: providerFilter || undefined,
        search: search.trim() || undefined,
        limit: 100,
      });
      setImages(res.images);
      setTotal(res.total);

      // If URL has an image_id and no active image is open, auto-open it
      const currentUrl = parseUrlState();
      if (currentUrl.image_id && !activeImage) {
        const matching = res.images.find((img) => img.id === currentUrl.image_id);
        if (matching) {
          setActiveImage(matching);
        }
      }
    } catch (e: any) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchImages();
  }, [categoryFilter, gtFilter, providerFilter, sessionFilter]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const selectAll = () => {
    if (selectedIds.length === images.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(images.map((img) => img.id));
    }
  };

  const handleOpenImage = (img: ScraperImage) => {
    setActiveImage(img);
    setUrlState({ image_id: img.id }, "push");
  };

  const handleCloseImage = () => {
    setActiveImage(null);
    setUrlState({ image_id: null }, "push");
  };

  const handleSingleDelete = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (
      confirm(
        "Delete this image? Its deduplication hash key will be permanently kept in memory so it is never re-downloaded from the internet."
      )
    ) {
      setDeletingId(id);
      try {
        await deleteImage(id);
        fetchImages();
      } catch (err: any) {
        alert(`Delete error: ${err.message}`);
      } finally {
        setDeletingId(null);
      }
    }
  };

  const handleBatchDelete = async () => {
    if (!selectedIds.length) return;
    if (
      confirm(
        `Delete ${selectedIds.length} selected images? Their deduplication keys will be permanently kept in memory so they are never downloaded again.`
      )
    ) {
      setIsBatchDeleting(true);
      try {
        await batchDeleteImages(selectedIds);
        setSelectedIds([]);
        fetchImages();
      } catch (e: any) {
        alert(e.message);
      } finally {
        setIsBatchDeleting(false);
      }
    }
  };

  const handleDownloadZip = async () => {
    if (!selectedIds.length) return;
    setIsExportingZip(true);
    try {
      const blob = await downloadImagesZip(selectedIds);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `dataset_export_${selectedIds.length}_images.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (e: any) {
      alert(`Download error: ${e.message}`);
    } finally {
      setIsExportingZip(false);
    }
  };

  const handleBatchCategory = async () => {
    if (!selectedIds.length) return;
    setIsUpdatingCategory(true);
    try {
      await batchUpdateCategory(selectedIds, targetCatId || null);
      setBatchCategoryModal(false);
      setSelectedIds([]);
      fetchImages();
    } catch (e: any) {
      alert(e.message);
    } finally {
      setIsUpdatingCategory(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Layers className="w-5 h-5 text-cyan-600" />
            Media & Dataset Asset Explorer
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Browse, inspect, filter, and curate standardized WebP image datasets.
          </p>
        </div>

        <button
          onClick={fetchImages}
          className="p-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-slate-900 hover:bg-slate-50 shadow-sm flex items-center gap-1.5 text-xs font-semibold self-start sm:self-auto transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Execution Filter Banner if redirected from Execution History */}
      {sessionFilter && (
        <div className="p-3 px-4 rounded-xl bg-cyan-50 border border-cyan-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs animate-in fade-in">
          <div className="flex items-center gap-2.5 text-cyan-900 min-w-0">
            <Filter className="w-4 h-4 text-cyan-600 shrink-0" />
            <span className="truncate">
              Filtered by Session:{" "}
              <strong className="font-mono text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200 shadow-2xs">
                {sessionFilter.slice(0, 16)}...
              </strong>
            </span>
          </div>
          <button
            onClick={() => {
              setSessionFilter("");
              setUrlState({ session_id: null }, "replace");
              if (onClearSessionId) onClearSessionId();
            }}
            className="self-start sm:self-auto px-2.5 py-1 rounded-lg bg-cyan-100 hover:bg-cyan-200 text-cyan-800 border border-cyan-200 text-[11px] font-medium transition-colors flex items-center gap-1"
          >
            <X className="w-3 h-3" />
            Show All Media
          </button>
        </div>
      )}

      {/* Search and Filter Controls */}
      <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row items-center gap-3">
          {/* Keyword Search */}
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && fetchImages()}
              placeholder="Search alt text, URL, or ground truth labels..."
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-cyan-600 focus:ring-1 focus:ring-cyan-600 transition-all"
            />
          </div>

          {/* Filter Dropdowns */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="flex-1 sm:flex-initial px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 focus:bg-white focus:outline-none focus:border-cyan-600"
            >
              <option value="">All Datasets</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={gtFilter}
              onChange={(e) => setGtFilter(e.target.value)}
              className="flex-1 sm:flex-initial px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 focus:bg-white focus:outline-none focus:border-cyan-600"
            >
              <option value="all">All Labels</option>
              <option value="labeled">Labeled (AI/Verified)</option>
              <option value="unlabeled">Unlabeled</option>
            </select>

            <select
              value={providerFilter}
              onChange={(e) => setProviderFilter(e.target.value)}
              className="flex-1 sm:flex-initial px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 focus:bg-white focus:outline-none focus:border-cyan-600"
            >
              <option value="">All Providers</option>
              <option value="bing">Bing</option>
              <option value="wikimedia">Wikimedia</option>
              <option value="openverse">Openverse</option>
              <option value="duckduckgo">DuckDuckGo</option>
              <option value="flickr">Flickr</option>
              <option value="google">Google</option>
              <option value="crawl">Direct Crawl</option>
            </select>
          </div>
        </div>

        {/* Selection Bar */}
        {selectedIds.length > 0 && (
          <div className="p-2.5 rounded-xl bg-cyan-50 border border-cyan-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs animate-in fade-in">
            <span className="font-mono text-cyan-900 font-semibold">
              {selectedIds.length} of {images.length} items selected
            </span>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleDownloadZip}
                disabled={isExportingZip}
                className="px-3 py-1.5 rounded-lg bg-cyan-600 text-white hover:bg-cyan-500 font-semibold flex items-center gap-1.5 shadow-sm transition-colors disabled:opacity-50"
              >
                {isExportingZip ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                {isExportingZip ? "Exporting..." : "Export ZIP"}
              </button>
              <button
                onClick={() => setBatchCategoryModal(true)}
                className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200 font-semibold flex items-center gap-1.5 transition-colors"
              >
                <FolderInput className="w-3.5 h-3.5" />
                Move Dataset
              </button>
              <button
                onClick={handleBatchDelete}
                disabled={isBatchDeleting}
                className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                {isBatchDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                {isBatchDeleting ? "Deleting..." : "Delete Selected"}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Select All Bar */}
      <div className="flex items-center justify-between px-2 text-xs text-slate-500">
        <button
          onClick={selectAll}
          className="flex items-center gap-2 hover:text-slate-900 transition-colors"
        >
          {selectedIds.length === images.length && images.length > 0 ? (
            <CheckSquare className="w-4 h-4 text-cyan-600" />
          ) : (
            <Square className="w-4 h-4 text-slate-400" />
          )}
          <span className="font-medium">Select All</span>
        </button>
        <span className="font-mono">{total} total items</span>
      </div>

      {/* Media Grid */}
      {loading && images.length === 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="aspect-square rounded-xl bg-slate-200/60 animate-pulse border border-slate-200 flex items-center justify-center">
              <ImageIcon className="w-6 h-6 text-slate-300 animate-pulse" />
            </div>
          ))}
        </div>
      ) : images.length === 0 ? (
        <div className="p-16 text-center border border-dashed border-slate-200 rounded-2xl bg-white shadow-xs">
          <ImageIcon className="w-10 h-10 text-slate-400 mx-auto mb-2" />
          <p className="text-sm text-slate-500">No media items found matching current filters.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5">
          {images.map((img) => {
            const isSelected = selectedIds.includes(img.id);
            return (
              <div
                key={img.id}
                className={`group relative rounded-xl border overflow-hidden bg-white transition-all flex flex-col justify-between ${
                  isSelected
                    ? "border-cyan-500 ring-2 ring-cyan-500/20 shadow-md"
                    : "border-slate-200 hover:border-slate-300 hover:shadow-md"
                }`}
              >
                {/* Image Canvas Container */}
                <div
                  onClick={() => handleOpenImage(img)}
                  className="relative aspect-square bg-slate-100 cursor-pointer overflow-hidden flex items-center justify-center"
                >
                  <img
                    src={getImageUrl(img.id)}
                    alt={img.alt_text || "Scraped Media"}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />

                  {/* Provider Pill */}
                  {img.provider && (
                    <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded text-[9px] font-mono bg-white/90 text-slate-800 border border-slate-200 shadow-xs uppercase font-medium">
                      {img.provider}
                    </span>
                  )}

                  {/* Top-Right Individual Delete Button */}
                  <button
                    type="button"
                    onClick={(e) => handleSingleDelete(img.id, e)}
                    disabled={deletingId === img.id}
                    className="absolute top-2 right-2 p-1.5 rounded-lg bg-white/90 hover:bg-rose-600 text-slate-600 hover:text-white transition-all border border-slate-200 opacity-80 group-hover:opacity-100 z-10 shadow-xs disabled:opacity-50"
                    title="Delete Image (keeps deduplication hash forever)"
                  >
                    {deletingId === img.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-600" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {/* Footer Meta & Actions */}
                <div className="p-2.5 flex items-center justify-between text-[11px] bg-slate-50 border-t border-slate-100">
                  <span className="text-slate-500 font-mono text-[10px]">
                    {img.width ? `${img.width}×${img.height}` : "webp"}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => handleSingleDelete(img.id, e)}
                      disabled={deletingId === img.id}
                      className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-50"
                      title="Delete Image"
                    >
                      {deletingId === img.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-600" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(img.id)}
                      className="rounded border-slate-300 bg-white text-cyan-600 cursor-pointer focus:ring-cyan-500"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Lightbox / Detail Modal */}
      {activeImage && (
        <ImageDetailModal
          image={activeImage}
          categories={categories}
          onClose={handleCloseImage}
          onDelete={(id) => {
            deleteImage(id);
            handleCloseImage();
            fetchImages();
          }}
          onUpdate={(up) => {
            setActiveImage(up);
            fetchImages();
          }}
        />
      )}

      {/* Move Dataset Modal */}
      {batchCategoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 w-full max-w-sm space-y-4 shadow-2xl">
            <h3 className="text-sm font-bold text-slate-900">Move {selectedIds.length} items to dataset:</h3>
            <select
              value={targetCatId}
              onChange={(e) => setTargetCatId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-cyan-600"
            >
              <option value="">Uncategorized</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setBatchCategoryModal(false)}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs text-slate-700 font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleBatchCategory}
                className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-xs text-white font-semibold shadow-sm transition-colors"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
