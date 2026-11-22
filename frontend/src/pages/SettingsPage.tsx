import React from "react";
import { Check, Shield, Sliders } from "lucide-react";

export const SettingsPage: React.FC = () => {
  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <Sliders className="w-5 h-5 text-cyan-600" />
          System & Engine Configuration
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Review environment settings, proxy rotation, and Playwright Chromium headless configurations.
        </p>
      </div>

      <div className="p-6 rounded-2xl bg-white border border-slate-200 space-y-4 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Shield className="w-4 h-4 text-emerald-600" />
          Security & Anti-Bot Protection
        </h3>
        <ul className="text-xs text-slate-600 space-y-2 list-disc pl-5 leading-relaxed">
          <li><strong>SSRF Shield:</strong> Automatically blocks private network probes (127.0.0.1, 192.168.x.x, 10.x.x.x, and reserved IPv6 ranges).</li>
          <li><strong>Robots.txt Engine:</strong> Optional RFC-compliant robots.txt parser with per-host caching.</li>
          <li><strong>Perceptual Deduplication:</strong> Computes 64-bit dHash per image to eliminate near-duplicates within collections.</li>
          <li><strong>Proxy Rotation:</strong> Round-robin rotation across specified HTTP/HTTPS/SOCKS proxies.</li>
        </ul>
      </div>

      <div className="p-6 rounded-2xl bg-white border border-slate-200 space-y-3 font-mono text-xs shadow-xs">
        <h3 className="text-sm font-bold font-sans text-slate-900">Environment Variables (.env)</h3>
        <p className="font-sans text-slate-500 text-xs">
          Configure these variables in <code className="text-cyan-700 bg-cyan-50 px-1 py-0.5 rounded border border-cyan-200">backend/.env</code>:
        </p>
        <pre className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 overflow-x-auto text-[11px] leading-relaxed shadow-inner">
{`# Gemini API Key for Vision & OCR Bounding Boxes
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.5-flash-lite

# Concurrency & Delays
SCRAPER_MAX_CONCURRENT_SESSIONS=4
SCRAPER_REQUEST_DELAY_MS=200

# Optional Proxy Pool (comma separated)
SCRAPER_PROXIES=http://user:pass@proxy1:8080,http://proxy2:8080

# Optional Flickr API Key
FLICKR_API_KEY=your_flickr_key_here

# Scheduler
SCHEDULER_ENABLED=true
SCHEDULER_TIMEZONE=UTC`}
        </pre>
      </div>
    </div>
  );
};
