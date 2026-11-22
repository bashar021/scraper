import React, { useEffect, useState } from "react";
import {
  Database,
  Plus,
  Trash2,
  Key,
  ShieldCheck,
  Eye,
  Loader2,
  X,
  FileCheck2,
  HardDriveDownload,
} from "lucide-react";
import type { Dataset, DatasetMapKey } from "@/types/scraper";
import { createDataset, deleteDataset, getDatasetMapKeys } from "@/api/scraperApi";
import { onUrlStateChange, parseUrlState, setUrlState } from "@/utils/urlState";

interface DatasetsPageProps {
  categories: Dataset[];
  onRefresh: () => void;
}

export const DatasetsPage: React.FC<DatasetsPageProps> = ({
  categories: datasets,
  onRefresh,
}) => {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [ocrType, setOcrType] = useState("general");
  const [loading, setLoading] = useState(false);

  // Create dataset modal state
  const [createModalOpen, setCreateModalOpen] = useState(
    parseUrlState().modal === "dataset"
  );

  // Map inspection modal
  const [activeDatasetMap, setActiveDatasetMap] = useState<Dataset | null>(null);
  const [mapKeys, setMapKeys] = useState<DatasetMapKey[]>([]);
  const [totalMapKeys, setTotalMapKeys] = useState(0);
  const [loadingMap, setLoadingMap] = useState(false);
  const [deletingDatasetId, setDeletingDatasetId] = useState<string | null>(null);

  // Sync state on popstate / back button
  useEffect(() => {
    return onUrlStateChange((state) => {
      setCreateModalOpen(state.modal === "dataset");
      if (!state.inspect_map) {
        setActiveDatasetMap(null);
      }
    });
  }, []);

  const handleOpenCreateModal = () => {
    setCreateModalOpen(true);
    setUrlState({ modal: "dataset" }, "push");
  };

  const handleCloseCreateModal = () => {
    setCreateModalOpen(false);
    setUrlState({ modal: null }, "push");
  };

  // Inspect map modal helper
  const handleInspectMap = async (dataset: Dataset, pushHistory = true) => {
    setActiveDatasetMap(dataset);
    if (pushHistory) {
      setUrlState({ inspect_map: dataset.id }, "push");
    }
    setLoadingMap(true);
    try {
      const res = await getDatasetMapKeys(dataset.id, 200);
      setMapKeys(res.keys || []);
      setTotalMapKeys(res.total_keys || 0);
    } catch (e: any) {
      alert(`Failed to load deduplication map: ${e.message}`);
    } finally {
      setLoadingMap(false);
    }
  };

  const handleCloseInspectMap = () => {
    setActiveDatasetMap(null);
    setUrlState({ inspect_map: null }, "push");
  };

  // Auto-open map inspection if inspect_map query param is present on mount/reload
  useEffect(() => {
    const urlState = parseUrlState();
    if (urlState.inspect_map && !activeDatasetMap && datasets.length > 0) {
      const target = datasets.find((d) => d.id === urlState.inspect_map);
      if (target) {
        handleInspectMap(target, false);
      }
    }
  }, [datasets]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    try {
      await createDataset(name.trim(), description.trim() || undefined, ocrType);
      setName("");
      setDescription("");
      handleCloseCreateModal();
      onRefresh();
    } catch (e: any) {
      alert(`Create error: ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string, datasetName: string) => {
    if (
      confirm(
        `Delete dataset "${datasetName}"? Active media links will be uncategorized, but their memory map entries are preserved.`
      )
    ) {
      setDeletingDatasetId(id);
      try {
        await deleteDataset(id);
        onRefresh();
      } catch (e: any) {
        alert(e.message);
      } finally {
        setDeletingDatasetId(null);
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Database className="w-5 h-5 text-cyan-600" />
            Datasets & Permanent Deduplication Maps
          </h2>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            Each dataset maintains a dedicated cryptographic hash & perceptual dHash map.
            Even if an image is deleted from storage, its hash key is{" "}
            <span className="text-cyan-700 font-semibold">permanently retained</span> so it will
            never be re-downloaded from the web again.
          </p>
        </div>

        <button
          onClick={handleOpenCreateModal}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-sky-600 hover:from-cyan-500 hover:to-sky-500 text-white font-bold text-xs shadow-md shadow-cyan-600/20 flex items-center gap-2 self-start sm:self-auto transition-all"
        >
          <Plus className="w-4 h-4" />
          Create Dataset
        </button>
      </div>

      {/* Datasets List */}
      {datasets.length === 0 ? (
        <div className="p-16 text-center border border-dashed border-slate-200 rounded-2xl bg-white shadow-xs">
          <Database className="w-10 h-10 text-slate-400 mx-auto mb-2" />
          <p className="text-sm text-slate-500 mb-3">No datasets created yet.</p>
          <button
            onClick={handleOpenCreateModal}
            className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs inline-flex items-center gap-2 shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            Create Your First Dataset
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {datasets.map((d) => {
            const mapKeysCount = (d as any).map_keys_count ?? (d as any).image_count ?? 0;
            const activeImgs = (d as any).active_images_count ?? (d as any).image_count ?? 0;
            const prevented = Math.max(0, mapKeysCount - activeImgs);

            return (
              <div
                key={d.id}
                className="p-5 rounded-2xl bg-white border border-slate-200 hover:border-slate-300 hover:shadow-md transition-all space-y-4 flex flex-col justify-between shadow-xs"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-9 h-9 rounded-xl bg-cyan-50 border border-cyan-200 text-cyan-600 flex items-center justify-center shrink-0">
                      <Database className="w-4 h-4" />
                    </div>
                    <button
                      onClick={() => handleDelete(d.id, d.name)}
                      disabled={deletingDatasetId === d.id}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-50"
                      title="Delete Dataset"
                    >
                      {deletingDatasetId === d.id ? (
                        <Loader2 className="w-4 h-4 animate-spin text-rose-600" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  <div>
                    <h4 className="text-sm font-bold text-slate-900 tracking-tight">{d.name}</h4>
                    <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">
                      {d.description || "No description provided."}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-100 text-slate-700 border border-slate-200 uppercase font-medium">
                      {(d as any).ocr_type || "general"}
                    </span>
                  </div>
                </div>

                {/* Memory Map & Deduplication Statistics */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <HardDriveDownload className="w-3.5 h-3.5 text-sky-600" /> Active Images:
                    </span>
                    <span className="text-slate-900 font-bold">{activeImgs}</span>
                  </div>

                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <Key className="w-3.5 h-3.5 text-cyan-600" /> Memorized Map Keys:
                    </span>
                    <span className="text-cyan-700 font-bold">{mapKeysCount}</span>
                  </div>

                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Prevented Re-downloads:
                    </span>
                    <span className="text-emerald-700 font-semibold">+{prevented}</span>
                  </div>
                </div>

                {/* Action */}
                <button
                  onClick={() => handleInspectMap(d)}
                  className="w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 border border-slate-200 flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Eye className="w-3.5 h-3.5 text-cyan-600" />
                  Inspect Deduplication Map
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Dataset Modal Dialog */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/60">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-cyan-50 text-cyan-600 border border-cyan-200 flex items-center justify-center">
                  <Database className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Create New Dataset</h3>
                  <p className="text-[11px] text-slate-500 font-sans">
                    Initializes a dedicated deduplication map
                  </p>
                </div>
              </div>
              <button
                onClick={handleCloseCreateModal}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Dataset Name <span className="text-cyan-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Car Dashboards / Invoices"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-cyan-600 focus:ring-1 focus:ring-cyan-600 transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Description (Optional)
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Clean mileage meter displays"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-cyan-600 focus:ring-1 focus:ring-cyan-600 resize-none transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Target OCR Domain
                </label>
                <select
                  value={ocrType}
                  onChange={(e) => setOcrType(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-cyan-600"
                >
                  <option value="general">General Media / Text</option>
                  <option value="odometer">Odometer / Mileage Digits</option>
                  <option value="license_plate">License Plates</option>
                  <option value="invoice">Bills & Invoices</option>
                </select>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={handleCloseCreateModal}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs text-slate-700 font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs flex items-center gap-2 shadow-sm disabled:opacity-50 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  {loading ? "Creating..." : "Create Dataset"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inspect Map Modal */}
      {activeDatasetMap && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh] sm:max-h-[85vh]">
            <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/60">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-cyan-50 text-cyan-600 border border-cyan-200 flex items-center justify-center shrink-0">
                  <Key className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 truncate">
                    Memory Map: {activeDatasetMap.name}
                  </h3>
                  <p className="text-[11px] text-slate-500 font-mono">
                    {totalMapKeys} keys retained forever
                  </p>
                </div>
              </div>
              <button
                onClick={handleCloseInspectMap}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto space-y-3">
              <div className="p-3 rounded-xl bg-cyan-50 border border-cyan-200 text-xs text-cyan-900">
                🔒 <strong>Permanent Deduplication Guarantee:</strong> Every key in this table is
                cryptographically preserved. Even if an image was deleted to save disk space, its
                key is never removed, guaranteeing the crawler will ignore it if encountered again
                on the internet.
              </div>

              {loadingMap ? (
                <div className="text-center py-8 text-xs text-slate-500 font-mono">
                  Loading deduplication map keys...
                </div>
              ) : mapKeys.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-400">
                  No images have been downloaded into this dataset yet.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-x-auto -mx-1 sm:mx-0">
                  <table className="w-full text-left text-xs font-mono min-w-[500px]">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="p-2.5">Content Hash (SHA-256)</th>
                        <th className="p-2.5">pHash</th>
                        <th className="p-2.5">Status</th>
                        <th className="p-2.5">First Seen</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {mapKeys.map((k) => (
                        <tr key={k.id} className="hover:bg-slate-50 text-slate-700">
                          <td className="p-2.5 text-slate-900 font-semibold">
                            {k.content_hash.slice(0, 16)}...
                          </td>
                          <td className="p-2.5 text-slate-500">{k.phash || "—"}</td>
                          <td className="p-2.5">
                            {k.is_currently_stored ? (
                              <span className="px-2 py-0.5 rounded text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 font-sans font-medium">
                                Stored on Disk
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10px] bg-amber-50 text-amber-700 border border-amber-200 font-sans font-medium">
                                Deleted / Memorized
                              </span>
                            )}
                          </td>
                          <td className="p-2.5 text-slate-500 text-[11px] font-sans">
                            {k.first_seen_at ? new Date(k.first_seen_at).toLocaleDateString() : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Backwards compatibility alias
export const CategoriesPage = DatasetsPage;
