import React from "react";
import {
  Activity,
  Calendar,
  Database,
  FileCode,
  Home,
  Layers,
  Settings,
  Sparkles,
  X,
} from "lucide-react";

export type NavTab =
  | "dashboard"
  | "media"
  | "datasets"
  | "schedules"
  | "structured"
  | "ai"
  | "settings";

interface SidebarProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  activeSessionsCount: number;
  activeSchedulesCount: number;
  isOpenMobile?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  activeSessionsCount,
  activeSchedulesCount,
  isOpenMobile = false,
  onCloseMobile,
}) => {
  const navItems = [
    { id: "dashboard" as NavTab, label: "Overview", icon: Home },
    { id: "media" as NavTab, label: "Media Explorer", icon: Layers },
    { id: "datasets" as NavTab, label: "Datasets & Maps", icon: Database },
    {
      id: "schedules" as NavTab,
      label: "Automation & Cron",
      icon: Calendar,
      badge: activeSchedulesCount > 0 ? `${activeSchedulesCount}` : undefined,
      badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200",
    },
    { id: "structured" as NavTab, label: "Web Intelligence", icon: FileCode },
    { id: "ai" as NavTab, label: "AI Label Studio", icon: Sparkles },
    { id: "settings" as NavTab, label: "System Config", icon: Settings },
  ];

  const handleTabClick = (tab: NavTab) => {
    onSelectTab(tab);
    if (onCloseMobile) {
      onCloseMobile();
    }
  };

  const sidebarContent = (isMobileView = false) => (
    <div className="flex flex-col justify-between h-full select-none">
      <div>
        {/* Brand Header */}
        <div className="h-16 flex items-center justify-between px-6 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-cyan-600 via-sky-500 to-indigo-500 flex items-center justify-center shadow-md shadow-cyan-500/20">
              <Activity className="w-5 h-5 text-white animate-pulse" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 tracking-tight">
                OmniScrape
              </h1>
              <p className="text-[10px] font-mono tracking-wider uppercase text-cyan-600 font-semibold">
                Enterprise Suite
              </p>
            </div>
          </div>
          {isMobileView && onCloseMobile && (
            <button
              onClick={onCloseMobile}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              aria-label="Close menu"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Live Active Scrapes Banner */}
        {activeSessionsCount > 0 && (
          <div className="mx-4 mt-4 p-2.5 rounded-lg bg-cyan-50 border border-cyan-200 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-cyan-800">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-500 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-600"></span>
              </span>
              <span className="font-semibold font-mono">
                {activeSessionsCount} active job{activeSessionsCount > 1 ? "s" : ""}
              </span>
            </div>
            <button
              onClick={() => handleTabClick("dashboard")}
              className="text-[11px] underline font-medium text-cyan-700 hover:text-cyan-900"
            >
              Monitor
            </button>
          </div>
        )}

        {/* Navigation Links */}
        <nav className="p-3 space-y-1 mt-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleTabClick(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  isActive
                    ? "bg-cyan-50 text-cyan-900 border border-cyan-200 shadow-sm"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon
                    className={`w-4 h-4 ${
                      isActive ? "text-cyan-600" : "text-slate-400 group-hover:text-slate-600"
                    }`}
                  />
                  <span>{item.label}</span>
                </div>
                {item.badge && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-md font-mono border ${
                      item.badgeColor || "bg-cyan-100 text-cyan-800 border-cyan-200"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Footer Info */}
      <div className="p-4 border-t border-slate-200 bg-slate-50/50">
        <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-[11px] text-slate-600">
            <span className="font-medium">Deduplication Map</span>
            <span className="text-emerald-600 font-mono font-bold">Active 100%</span>
          </div>
          <p className="text-[10px] text-slate-400 mt-1">
            Permanent cryptographic content & perceptual dHash retention.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar (hidden on mobile, visible on md+) */}
      <aside className="hidden md:flex w-64 bg-white border-r border-slate-200 flex-col justify-between shrink-0 select-none">
        {sidebarContent(false)}
      </aside>

      {/* Mobile Drawer (visible only on mobile when opened) */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity animate-in fade-in"
            onClick={onCloseMobile}
          />
          {/* Drawer Panel */}
          <div className="relative w-72 max-w-[85vw] bg-white h-full z-10 shadow-2xl animate-in slide-in-from-left duration-200 flex flex-col">
            {sidebarContent(true)}
          </div>
        </div>
      )}
    </>
  );
};
