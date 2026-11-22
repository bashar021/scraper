import React, { useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  HardDrive,
  Hash,
  Image as ImageIcon,
  Info,
  Key,
  Layers,
  Loader2,
  ShieldCheck,
  Trash2,
  X,
  Calendar,
} from "lucide-react";
import type { ScraperCategory, ScraperImage } from "@/types/scraper";
import { getImageUrl } from "@/api/scraperApi";

interface ImageDetailModalProps {
  image: ScraperImage | null;
  categories: ScraperCategory[];
  onClose: () => void;
  onDelete: (id: string) => void;
  onUpdate?: (updated: ScraperImage) => void;
}

export const ImageDetailModal: React.FC<ImageDetailModalProps> = ({
  image,
  categories,
  onClose,
  onDelete,
}) => {
  if (!image) return null;

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const copyToClipboard = (text: string, keyName: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(keyName);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const datasetName =
    image.category_name ||
    categories.find((c) => c.id === image.dataset_id || c.id === image.category_id)?.name ||
    "Unassigned";

  const fileSizeKb = (image.file_size_bytes / 1024).toFixed(1);
  const imageUrl = getImageUrl(image.id);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-5xl max-h-[94vh] sm:max-h-[92vh] overflow-hidden flex flex-col shadow-2xl">
        {/* Header Bar */}
        <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-200 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 shrink-0 bg-slate-50/80">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-cyan-50 border border-cyan-200 text-cyan-600 flex items-center justify-center shrink-0">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h3 className="text-sm font-bold text-slate-900 tracking-tight">
                  Image Inspector
                </h3>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold border border-slate-200">
                  ID: {image.id.slice(0, 8)}
                </span>
                {image.provider && (
                  <span className="text-[10px] px-2 py-0.5 rounded bg-cyan-50 text-cyan-800 border border-cyan-200 uppercase font-mono font-medium">
                    {image.provider}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 ml-auto sm:ml-0 shrink-0">
            <a
              href={imageUrl}
              download={`image_${image.id.slice(0, 8)}.webp`}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs"
              title="Download image file"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Download</span> WebP
            </a>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Content: Split View */}
        <div className="grid grid-cols-1 md:grid-cols-12 flex-1 overflow-y-auto">
          {/* Left Side: High-Resolution Visual Preview */}
          <div className="md:col-span-7 bg-slate-100/70 p-4 sm:p-6 flex flex-col items-center justify-center relative min-h-[240px] sm:min-h-[360px] border-b md:border-b-0 md:border-r border-slate-200">
            <div className="relative max-w-full max-h-[340px] sm:max-h-[500px] rounded-xl overflow-hidden shadow-sm border border-slate-200 bg-white flex items-center justify-center">
              <img
                src={imageUrl}
                alt={image.alt_text || "Scraped asset preview"}
                className="max-h-[320px] sm:max-h-[480px] w-auto max-w-full object-contain select-none"
              />
            </div>

            {/* Quick Dimensions & Format Pill */}
            <div className="mt-3 sm:mt-4 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-mono text-[11px] sm:text-xs shadow-2xs">
                {image.width && image.height ? `${image.width} × ${image.height} px` : "WebP Image"}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-cyan-700 font-mono text-[11px] sm:text-xs shadow-2xs">
                {fileSizeKb} KB
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-emerald-700 font-mono text-[11px] sm:text-xs uppercase shadow-2xs font-semibold">
                WEBP (Lossless)
              </span>
            </div>
          </div>

          {/* Right Side: Comprehensive Metadata Inspector */}
          <div className="md:col-span-5 p-4 sm:p-6 space-y-4 sm:space-y-5 overflow-y-auto bg-white">
            {/* Core File Specs */}
            <div className="space-y-2.5">
              <h4 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-cyan-600" />
                Technical Specifications
              </h4>

              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block text-[10px] font-sans">Resolution</span>
                  <span className="text-slate-900 font-semibold">
                    {image.width && image.height ? `${image.width} × ${image.height} px` : "Dynamic"}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block text-[10px] font-sans">File Size</span>
                  <span className="text-slate-900 font-semibold">{fileSizeKb} KB</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block text-[10px] font-sans">MIME / Encoding</span>
                  <span className="text-cyan-700 font-semibold">image/webp</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block text-[10px] font-sans">Source Provider</span>
                  <span className="text-slate-900 font-semibold uppercase">{image.provider || "Direct"}</span>
                </div>
              </div>
            </div>

            {/* Dataset & Session Attribution */}
            <div className="space-y-2.5">
              <h4 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-sky-600" />
                Dataset & Session Attribution
              </h4>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Assigned Dataset:</span>
                  <span className="font-semibold text-slate-900 px-2 py-0.5 rounded bg-white border border-slate-200 shadow-2xs">
                    {datasetName}
                  </span>
                </div>

                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="text-slate-500 font-sans text-xs">Session ID:</span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-700">{image.session_id.slice(0, 16)}...</span>
                    <button
                      onClick={() => copyToClipboard(image.session_id, "session")}
                      className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors"
                      title="Copy full session ID"
                    >
                      {copiedKey === "session" ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                </div>

                {image.created_at && (
                  <div className="flex items-center justify-between text-slate-500 text-[11px]">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-slate-400" /> Collected At:
                    </span>
                    <span className="font-mono text-slate-700">
                      {new Date(image.created_at).toLocaleString()}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Deduplication & Cryptographic Map Keys */}
            <div className="space-y-2.5">
              <h4 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <Key className="w-3.5 h-3.5 text-cyan-600" />
                Deduplication Cryptographic Hashes
              </h4>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs font-mono">
                <div>
                  <div className="flex items-center justify-between text-slate-500 text-[10px] font-sans mb-0.5">
                    <span>SHA-256 Content Hash</span>
                    <button
                      onClick={() => copyToClipboard(image.content_hash, "sha256")}
                      className="flex items-center gap-1 text-cyan-700 hover:text-cyan-800 font-medium"
                    >
                      {copiedKey === "sha256" ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-slate-200 text-slate-800 text-[10px] break-all shadow-2xs">
                    {image.content_hash}
                  </div>
                </div>

                {image.phash && (
                  <div>
                    <div className="flex items-center justify-between text-slate-500 text-[10px] font-sans mb-0.5">
                      <span>Perceptual Hash (dHash)</span>
                      <button
                        onClick={() => copyToClipboard(image.phash!, "phash")}
                        className="flex items-center gap-1 text-cyan-700 hover:text-cyan-800 font-medium"
                      >
                        {copiedKey === "phash" ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" /> Copy
                          </>
                        )}
                      </button>
                    </div>
                    <div className="p-2 rounded-lg bg-white border border-slate-200 text-slate-800 text-[10px] break-all shadow-2xs">
                      {image.phash}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Provenance & Web Context */}
            <div className="space-y-2.5">
              <h4 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-indigo-600" />
                Provenance & Origin Links
              </h4>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <div>
                  <span className="text-slate-500 text-[10px] block">Source Image URL</span>
                  <a
                    href={image.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-cyan-700 hover:underline break-all flex items-center gap-1 font-mono text-[11px] mt-0.5"
                  >
                    <span className="truncate max-w-[280px]">{image.source_url}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                </div>

                {image.page_url && (
                  <div>
                    <span className="text-slate-500 text-[10px] block">Host Webpage</span>
                    <a
                      href={image.page_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-slate-700 hover:underline break-all flex items-center gap-1 font-mono text-[11px] mt-0.5"
                    >
                      <span className="truncate max-w-[280px]">{image.page_url}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  </div>
                )}

                {image.alt_text && (
                  <div>
                    <span className="text-slate-500 text-[10px] block">Extracted Title / Alt Text</span>
                    <p className="text-slate-700 italic text-[11px] mt-0.5 bg-white p-2 rounded-lg border border-slate-200 shadow-2xs">
                      "{image.alt_text}"
                    </p>
                  </div>
                )}

                {image.license && (
                  <div>
                    <span className="text-slate-500 text-[10px] block">Copyright / License</span>
                    <span className="inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {image.license}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Permanent Retention Delete Action */}
            <div className="pt-2 border-t border-slate-200 flex justify-between items-center">
              <span className="text-[11px] text-slate-500">
                Permanent deduplication key retained upon deletion
              </span>
              <button
                type="button"
                disabled={isDeleting}
                onClick={async () => {
                  if (
                    confirm(
                      "Delete this image? Its deduplication hash key will be permanently kept in memory so it is never re-downloaded from the internet."
                    )
                  ) {
                    setIsDeleting(true);
                    try {
                      await onDelete(image.id);
                      onClose();
                    } finally {
                      setIsDeleting(false);
                    }
                  }
                }}
                className="text-xs px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 flex items-center gap-1.5 font-medium transition-colors disabled:opacity-50"
              >
                {isDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                {isDeleting ? "Deleting..." : "Delete Image"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
