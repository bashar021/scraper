import { API_BASE_URL, apiClient } from "./client";
import type {
  AiConfig,
  Dataset,
  DatasetMapKey,
  ScraperCategory,
  ScraperImage,
  ScraperLabelJob,
  ScraperSchedule,
  ScraperSession,
  ScraperStats,
  StructuredItem,
} from "@/types/scraper";

// --- Stats ---
export async function getStats(): Promise<ScraperStats> {
  const { data } = await apiClient.get<ScraperStats>("/v1/stats");
  return data;
}

// --- Datasets & Categories ---
export async function getDatasets(): Promise<Dataset[]> {
  const { data } = await apiClient.get<{ datasets: Dataset[]; categories: Dataset[] }>("/v1/datasets");
  return data.datasets || data.categories || [];
}

export async function createDataset(
  name: string,
  description?: string,
  ocr_type: string = "general"
): Promise<Dataset> {
  const { data } = await apiClient.post<Dataset>("/v1/datasets", { name, description, ocr_type });
  return data;
}

export async function updateDataset(
  id: string,
  updates: { name?: string; description?: string; ocr_type?: string }
): Promise<Dataset> {
  const { data } = await apiClient.put<Dataset>(`/v1/datasets/${id}`, updates);
  return data;
}

export async function deleteDataset(id: string): Promise<void> {
  await apiClient.delete(`/v1/datasets/${id}`);
}

export async function getDatasetMapKeys(
  id: string,
  limit: number = 100
): Promise<{ total_keys: number; keys: DatasetMapKey[] }> {
  const { data } = await apiClient.get<{ total_keys: number; keys: DatasetMapKey[] }>(
    `/v1/datasets/${id}/map`,
    { params: { limit } }
  );
  return data;
}

// Aliases for backward compatibility
export const getCategories = getDatasets;
export const createCategory = createDataset;
export const updateCategory = updateDataset;
export const deleteCategory = deleteDataset;

// --- Sessions ---
export async function startScrape(config: {
  seed_url?: string;
  keywords?: string;
  scrape_type?: "media" | "structured";
  dataset_id?: string;
  category_id?: string;
  max_images?: number;
  max_pages?: number;
  depth?: number;
  sources?: string[];
  max_per_source?: number;
  custom_selectors?: Record<string, string>;
}): Promise<ScraperSession> {
  const payload = {
    ...config,
    dataset_id: config.dataset_id || config.category_id,
    category_id: config.dataset_id || config.category_id,
  };
  const { data } = await apiClient.post<ScraperSession>("/v1/sessions", payload);
  return data;
}

export async function getSessions(params?: {
  dataset_id?: string;
  category_id?: string;
  status?: string;
  limit?: number;
  offset?: number;
}): Promise<{ sessions: ScraperSession[]; total: number }> {
  const queryParams = {
    ...params,
    dataset_id: params?.dataset_id || params?.category_id,
    category_id: params?.dataset_id || params?.category_id,
  };
  const { data } = await apiClient.get<{ sessions: ScraperSession[]; total: number }>("/v1/sessions", {
    params: queryParams,
  });
  return data;
}

export async function getSession(id: string): Promise<{ session: ScraperSession }> {
  const { data } = await apiClient.get<{ session: ScraperSession }>(`/v1/sessions/${id}`);
  return data;
}

export async function stopSession(id: string): Promise<void> {
  await apiClient.post(`/v1/sessions/${id}/stop`);
}

export async function rerunSession(id: string): Promise<ScraperSession> {
  const { data } = await apiClient.post<ScraperSession>(`/v1/sessions/${id}/rerun`);
  return data;
}

// --- Media Items ---
export async function getImages(params?: {
  dataset_id?: string;
  category_id?: string;
  session_id?: string;
  search?: string;
  has_ground_truth?: boolean;
  provider?: string;
  has_license?: boolean;
  min_width?: number;
  sort_by?: string;
  limit?: number;
  offset?: number;
}): Promise<{ images: ScraperImage[]; total: number }> {
  const queryParams = {
    ...params,
    dataset_id: params?.dataset_id || params?.category_id,
    category_id: params?.dataset_id || params?.category_id,
  };
  const { data } = await apiClient.get<{ images: ScraperImage[]; total: number }>("/v1/items/images", {
    params: queryParams,
  });
  return data;
}

export function getImageUrl(imageId: string): string {
  const base = API_BASE_URL || "/api";
  return `${base}/v1/items/images/${imageId}/file`;
}

export function getThumbnailUrl(imageId: string): string {
  const base = API_BASE_URL || "/api";
  return `${base}/v1/items/images/${imageId}/thumb`;
}

export async function updateImageGroundTruth(
  id: string,
  ground_truth: string | null,
  gt_bbox?: any
): Promise<ScraperImage> {
  const { data } = await apiClient.put<ScraperImage>(`/v1/items/images/${id}`, {
    ground_truth,
    gt_bbox,
  });
  return data;
}

export async function deleteImage(id: string): Promise<void> {
  await apiClient.delete(`/v1/items/images/${id}`);
}

export async function batchDeleteImages(image_ids: string[]): Promise<{ deleted: number }> {
  const { data } = await apiClient.post<{ deleted: number }>("/v1/items/images/batch-delete", {
    item_ids: image_ids,
  });
  return data;
}

export async function batchUpdateCategory(
  item_ids: string[],
  category_id: string | null
): Promise<{ updated_count: number }> {
  const { data } = await apiClient.post<{ updated_count: number }>("/v1/items/images/batch-category", {
    item_ids,
    category_id,
  });
  return data;
}

export async function downloadImagesZip(item_ids: string[]): Promise<Blob> {
  const response = await apiClient.post("/v1/items/images/export-zip", { item_ids }, {
    responseType: "blob",
  });
  return response.data;
}

// --- Structured Items ---
export async function getStructuredData(params?: {
  session_id?: string;
  search?: string;
  limit?: number;
  offset?: number;
}): Promise<{ items: StructuredItem[]; total: number }> {
  const { data } = await apiClient.get<{ items: StructuredItem[]; total: number }>(
    "/v1/items/structured",
    { params }
  );
  return data;
}

export async function deleteStructuredItem(id: string): Promise<void> {
  await apiClient.delete(`/v1/items/structured/${id}`);
}

export async function previewStructuredScrape(
  url: string,
  custom_selectors?: Record<string, string>
): Promise<any> {
  const { data } = await apiClient.post("/v1/structured/preview", {
    url,
    custom_selectors,
  });
  return data;
}

// --- Schedules / Automation ---
export async function getSchedules(): Promise<ScraperSchedule[]> {
  const { data } = await apiClient.get<{ schedules: ScraperSchedule[] }>("/v1/schedules");
  return data.schedules;
}

export async function createSchedule(body: {
  name: string;
  description?: string;
  dataset_id?: string;
  category_id?: string;
  trigger_type: "interval" | "cron";
  interval_seconds?: number;
  cron_expression?: string;
  is_enabled?: boolean;
  config: any;
}): Promise<ScraperSchedule> {
  const payload = {
    ...body,
    dataset_id: body.dataset_id || body.category_id,
    category_id: body.dataset_id || body.category_id,
  };
  const { data } = await apiClient.post<ScraperSchedule>("/v1/schedules", payload);
  return data;
}

export async function updateSchedule(
  id: string,
  body: Partial<{
    name: string;
    description: string;
    is_enabled: boolean;
    interval_seconds: number;
    cron_expression: string;
    config: any;
  }>
): Promise<ScraperSchedule> {
  const { data } = await apiClient.put<ScraperSchedule>(`/v1/schedules/${id}`, body);
  return data;
}

export async function deleteSchedule(id: string): Promise<void> {
  await apiClient.delete(`/v1/schedules/${id}`);
}

export async function triggerScheduleNow(id: string): Promise<{ session_id: string }> {
  const { data } = await apiClient.post<{ session_id: string }>(`/v1/schedules/${id}/run-now`);
  return data;
}

// --- AI Auto-Label Studio ---
export async function getAiConfig(): Promise<AiConfig> {
  const { data } = await apiClient.get<AiConfig>("/v1/ai/config");
  return data;
}

export async function setAiApiKey(apiKey: string): Promise<void> {
  await apiClient.post("/v1/ai/key", { api_key: apiKey });
}

export async function extractWithGemini(params: {
  image_id: string;
  prompt: string;
  model?: string;
  api_key?: string;
}): Promise<{
  extracted_value?: string;
  bbox?: any;
  confidence?: number;
  raw_response?: any;
}> {
  const { data } = await apiClient.post("/v1/ai/extract", params);
  return data;
}

export async function startAiLabelJob(params: {
  dataset_id?: string;
  category_id?: string;
  session_id?: string;
  model?: string;
  prompt_id?: string;
  custom_prompt?: string;
  limit?: number;
  extract_bbox?: boolean;
}): Promise<{ job_id: string }> {
  const payload = {
    ...params,
    dataset_id: params.dataset_id || params.category_id,
    category_id: params.dataset_id || params.category_id,
  };
  const { data } = await apiClient.post<{ job_id: string }>("/v1/ai/label", payload);
  return data;
}

export async function getLabelJobs(): Promise<ScraperLabelJob[]> {
  const { data } = await apiClient.get<{ jobs: ScraperLabelJob[] }>("/v1/ai/label-jobs");
  return data.jobs;
}

export async function startLabelJob(params: {
  category_id?: string;
  session_id?: string;
  prompt?: string;
  model?: string;
  api_key?: string;
  limit?: number;
}): Promise<{ job: ScraperLabelJob }> {
  const { data } = await apiClient.post<{ job: ScraperLabelJob }>("/v1/ai/label-jobs", params);
  return data;
}

export async function stopLabelJob(jobId: string): Promise<void> {
  await apiClient.post(`/v1/ai/label-jobs/${jobId}/stop`);
}

export async function getAiJobStatus(jobId: string): Promise<{ job: ScraperLabelJob }> {
  const { data } = await apiClient.get<{ job: ScraperLabelJob }>(`/v1/ai/jobs/${jobId}`);
  return data;
}

export async function stopAiJob(jobId: string): Promise<void> {
  await apiClient.post(`/v1/ai/jobs/${jobId}/stop`);
}

// --- Export & Download ---
export function getExportUrl(
  format: "zip" | "jsonl" | "csv" | "coco",
  params?: { dataset_id?: string; category_id?: string; session_id?: string; include_gt_only?: boolean }
): string {
  const base = API_BASE_URL || "/api";
  const searchParams = new URLSearchParams();
  if (params?.dataset_id || params?.category_id) {
    searchParams.set("dataset_id", (params.dataset_id || params.category_id)!);
    searchParams.set("category_id", (params.dataset_id || params.category_id)!);
  }
  if (params?.session_id) searchParams.set("session_id", params.session_id);
  if (params?.include_gt_only) searchParams.set("include_gt_only", "true");
  return `${base}/v1/export/${format}?${searchParams.toString()}`;
}
