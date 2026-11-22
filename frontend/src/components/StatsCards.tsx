import React from "react";
import {
  Calendar,
  Database,
  HardDrive,
  Layers,
  Sparkles,
  Zap,
} from "lucide-react";
import type { ScraperStats } from "@/types/scraper";

interface StatsCardsProps {
  stats: ScraperStats | null;
  onOpenStudio: () => void;
  onOpenSchedules: () => void;
}

export const StatsCards: React.FC<StatsCardsProps> = ({
  stats,
  onOpenStudio,
  onOpenSchedules,
}) => {
  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 MB";
    const mb = bytes / (1024 * 1024);
    if (mb >= 1024) {
      return `${(mb / 1024).toFixed(2)} GB`;
    }
    return `${mb.toFixed(1)} MB`;
  };

  const cards = [
    {
      title: "Scraped Media",
      value: (stats?.total_images || 0).toLocaleString(),
      sub: `${(stats?.images_with_gt || 0).toLocaleString()} AI labeled`,
      icon: Layers,
      color: "from-blue-50 to-cyan-50 text-cyan-700 border-cyan-200",
    },
    {
      title: "Web Articles & Data",
      value: (stats?.total_structured_data || 0).toLocaleString(),
      sub: "Markdown & structured",
      icon: Database,
      color: "from-indigo-50 to-purple-50 text-indigo-700 border-indigo-200",
    },
    {
      title: "Scheduled Jobs",
      value: (stats?.active_schedules || 0).toLocaleString(),
      sub: stats?.scheduler_running ? "Engine active 24/7" : "Scheduler paused",
      icon: Calendar,
      color: "from-emerald-50 to-teal-50 text-emerald-700 border-emerald-200",
      action: onOpenSchedules,
    },
    {
      title: "Storage Consumed",
      value: formatBytes(stats?.total_size_bytes || 0),
      sub: `Disk: ${((stats?.disk?.free_bytes || 0) / 1024 / 1024 / 1024).toFixed(0)} GB free`,
      icon: HardDrive,
      color: "from-amber-50 to-orange-50 text-amber-700 border-amber-200",
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((c, i) => {
        const Icon = c.icon;
        return (
          <div
            key={i}
            onClick={c.action}
            className={`p-5 rounded-2xl bg-white border border-slate-200 shadow-sm transition-all ${
              c.action ? "cursor-pointer hover:border-slate-300 hover:shadow-md" : ""
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                {c.title}
              </span>
              <div className={`w-8 h-8 rounded-lg bg-gradient-to-tr ${c.color} flex items-center justify-center border shadow-xs`}>
                <Icon className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <span className="text-2xl font-bold font-mono tracking-tight text-slate-900">
                {c.value}
              </span>
              <p className="text-xs text-slate-500 mt-1">{c.sub}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
};
