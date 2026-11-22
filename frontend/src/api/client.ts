import axios from "axios";

// When deployed on a separate server, VITE_API_URL points to the backend (e.g. https://api.myserver.com)
// In local development, falls back to "/api" which is proxied by Vite to localhost:8000
const rawUrl = (import.meta.env.VITE_API_URL as string | undefined) || "";
export const API_BASE_URL = rawUrl.replace(/\/+$/, "");

export const apiClient = axios.create({
  baseURL: API_BASE_URL || "/api",
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const message =
      error.response?.data?.detail ||
      error.response?.data?.message ||
      error.message ||
      "An unexpected server error occurred";
    return Promise.reject(new Error(message));
  }
);

