export interface AppUrlState {
  tab: string;
  session_id?: string | null;
  dataset_id?: string | null;
  modal?: "launch" | "schedule" | "dataset" | null;
  image_id?: string | null;
  gt?: string | null;
  provider?: string | null;
  search?: string | null;
  inspect_map?: string | null;
}

export const VALID_TABS = [
  "dashboard",
  "media",
  "datasets",
  "schedules",
  "structured",
  "ai",
  "settings",
] as const;

export type ValidTab = typeof VALID_TABS[number];

export function parseUrlState(): AppUrlState {
  const params = new URLSearchParams(window.location.search);
  const rawTab = params.get("tab") || "dashboard";
  const tab = VALID_TABS.includes(rawTab as ValidTab) ? rawTab : "dashboard";

  return {
    tab,
    session_id: params.get("session_id") || null,
    dataset_id: params.get("dataset_id") || null,
    modal: (params.get("modal") as any) || null,
    image_id: params.get("image_id") || null,
    gt: params.get("gt") || null,
    provider: params.get("provider") || null,
    search: params.get("search") || null,
    inspect_map: params.get("inspect_map") || null,
  };
}

export function setUrlState(
  updates: Partial<AppUrlState>,
  action: "push" | "replace" = "push"
): void {
  const current = parseUrlState();
  const merged: AppUrlState = { ...current, ...updates };

  // If navigating across different tabs, cleanly reset transient page-specific modals/filters
  if (updates.tab && updates.tab !== current.tab) {
    if (updates.modal === undefined) merged.modal = null;
    if (updates.image_id === undefined) merged.image_id = null;
    if (updates.inspect_map === undefined) merged.inspect_map = null;
    if (updates.tab !== "media" && updates.session_id === undefined) {
      merged.session_id = null;
    }
  }

  const params = new URLSearchParams();

  // Tab (explicitly maintained so reload / bookmark stays on this tab)
  if (merged.tab) {
    params.set("tab", merged.tab);
  }

  // Session ID filter
  if (merged.session_id) {
    params.set("session_id", merged.session_id);
  }

  // Dataset ID filter
  if (merged.dataset_id) {
    params.set("dataset_id", merged.dataset_id);
  }

  // Modals
  if (merged.modal) {
    params.set("modal", merged.modal);
  }

  // Image detail lightbox
  if (merged.image_id) {
    params.set("image_id", merged.image_id);
  }

  // Media filters
  if (merged.gt && merged.gt !== "all") {
    params.set("gt", merged.gt);
  }
  if (merged.provider) {
    params.set("provider", merged.provider);
  }
  if (merged.search) {
    params.set("search", merged.search);
  }

  // Datasets map inspection modal
  if (merged.inspect_map) {
    params.set("inspect_map", merged.inspect_map);
  }

  const queryString = params.toString();
  const newRelativePath = queryString
    ? `${window.location.pathname}?${queryString}`
    : window.location.pathname;

  const currentSearch = window.location.search ? window.location.search.slice(1) : "";
  if (currentSearch !== queryString) {
    if (action === "push") {
      window.history.pushState(null, "", newRelativePath);
    } else {
      window.history.replaceState(null, "", newRelativePath);
    }
    window.dispatchEvent(new Event("app-url-change"));
  }
}

export function onUrlStateChange(callback: (state: AppUrlState) => void): () => void {
  const handler = () => callback(parseUrlState());
  window.addEventListener("popstate", handler);
  window.addEventListener("app-url-change", handler);
  return () => {
    window.removeEventListener("popstate", handler);
    window.removeEventListener("app-url-change", handler);
  };
}
