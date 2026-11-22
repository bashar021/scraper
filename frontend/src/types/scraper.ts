export interface Dataset {
  id: string;
  name: string;
  description?: string | null;
  ocr_type: string;
  created_at: string;
  image_count: number;
  memorized_map_keys?: number;
  prevented_redownloads?: number;
}

export type ScraperCategory = Dataset;

export interface DatasetMapKey {
  id: string;
  content_hash: string;
  phash: string | null;
  source_url: string;
  is_currently_stored: boolean;
  first_seen_at: string | null;
}

export type ScraperSessionStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "stopped";

export interface ScraperSession {
  id: string;
  seed_url: string;
  status: ScraperSessionStatus;
  scrape_type: "media" | "structured";
  config: {
    keywords?: string;
    max_images?: number;
    max_pages?: number;
    depth?: number;
    sources?: string[];
    max_per_source?: number;
    custom_selectors?: Record<string, string>;
  };
  dataset_id?: string | null;
  category_id: string | null;
  category_name: string | null;
  image_count: number;
  items_count: number;
  pages_visited: number;
  error: string | null;
  stop_requested: boolean;
  created_at: string;
  completed_at: string | null;
}

export interface ScraperBBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  confidence?: number;
  label?: string;
}

export interface ScraperImage {
  id: string;
  session_id: string;
  dataset_id?: string | null;
  category_id: string | null;
  category_name: string | null;
  source_url: string;
  file_path: string;
  content_hash: string;
  phash: string | null;
  alt_text: string | null;
  context: {
    figcaption?: string;
    heading?: string;
  } | null;
  file_size_bytes: number;
  width: number | null;
  height: number | null;
  page_url: string | null;
  ground_truth: string | null;
  gt_bbox: ScraperBBox | null;
  provider: string | null;
  license: string | null;
  license_url: string | null;
  created_at: string;
}

export interface ScraperSchedule {
  id: string;
  name: string;
  description: string | null;
  dataset_id?: string | null;
  category_id: string | null;
  trigger_type: "interval" | "cron";
  interval_seconds: number | null;
  cron_expression: string | null;
  is_enabled: boolean;
  config: {
    keywords?: string;
    seed_url?: string;
    scrape_type?: "media" | "structured";
    max_images?: number;
    max_pages?: number;
    depth?: number;
    sources?: string[];
  };
  total_runs: number;
  last_run_at: string | null;
  next_run_at: string | null;
  last_status: string | null;
  created_at: string;
}

export interface StructuredItem {
  id: string;
  session_id: string;
  url: string;
  title: string | null;
  markdown: string | null;
  clean_text: string | null;
  metadata: {
    description?: string;
    canonical?: string;
    opengraph?: Record<string, string>;
    json_ld?: any[];
  } | null;
  fields: Record<string, any> | null;
  created_at: string;
}

export interface ScraperLabelJob {
  id: string;
  dataset_id?: string | null;
  category_id: string | null;
  session_id: string | null;
  status: "pending" | "running" | "completed" | "failed" | "stopped";
  total: number;
  processed: number;
  saved: number;
  failed: number;
  error: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface ScraperStats {
  total_images: number;
  total_structured_data: number;
  total_sessions: number;
  active_sessions: number;
  images_with_gt: number;
  images_without_gt: number;
  total_size_bytes: number;
  active_schedules: number;
  scheduler_running: boolean;
  disk: {
    total_bytes: number;
    used_bytes: number;
    free_bytes: number;
  };
  categories: {
    id: string;
    name: string;
    image_count: number;
  }[];
}

export interface AiPrompt {
  id: string;
  name: string;
  prompt: string;
}

export interface AiModelOption {
  id: string;
  name: string;
}

export interface AiConfig {
  has_api_key: boolean;
  default_model: string;
  available_models: AiModelOption[];
  prompts: AiPrompt[];
}
