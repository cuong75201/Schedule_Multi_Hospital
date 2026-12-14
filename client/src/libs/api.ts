import type { Response } from "@/response/ApiResponse";
import axios, {
  AxiosError,
  type AxiosRequestConfig,
  type AxiosResponse,
} from "axios";

const VITE_BASE_URL = import.meta.env.VITE_BASE_URL || "/api";
const ACCESS_TOKEN_KEY = "accessToken";

export const tokenStorage = {
  get: () => localStorage.getItem(ACCESS_TOKEN_KEY),
  set: (token: string) => localStorage.setItem(ACCESS_TOKEN_KEY, token),
  remove: () => localStorage.removeItem(ACCESS_TOKEN_KEY),
};

const axiosInstance = axios.create({
  baseURL: VITE_BASE_URL,
  timeout: 15_000,
  headers: {
    "Content-Type": "application/json",
  },
});

axiosInstance.interceptors.request.use((config) => {
  const accessToken = tokenStorage.get();
  if (accessToken) {
    config.headers.set("Authorization", `Bearer ${accessToken}`);
  }
  return config;
});

axiosInstance.interceptors.response.use(
  (res) => res,
  (error: AxiosError<Response<null>>) => {
    const httpStatus = error.response?.status;
    const responseData = error.response?.data;
    if (!error.response) {
      throw new Error("Network Error");
    }
    if (httpStatus === 401) {
      tokenStorage.remove();
    }

    const apiError: Response<any> = responseData ?? {
      status_code: httpStatus ?? 0,
      message: error.message || "API request failed",
      result: {
        code: error.code ?? null,
      },
    };
    return Promise.reject(apiError);
  },
);

const extractResponse = <T>(response: AxiosResponse<Response<T>>) =>
  response.data;
export const api = {
  get: <T>(url: string, config?: AxiosRequestConfig) =>
    axiosInstance.get<Response<T>>(url, config).then(extractResponse),
  post: <T, D = unknown>(
    url: string,
    data?: D,
    config?: AxiosRequestConfig<D>,
  ) => axiosInstance.post<Response<T>>(url, data, config).then(extractResponse),
  put: <T, D = unknown>(
    url: string,
    data?: D,
    config?: AxiosRequestConfig<D>,
  ) => axiosInstance.put<Response<T>>(url, data, config).then(extractResponse),
  patch: <T, D = unknown>(
    url: string,
    data?: D,
    config?: AxiosRequestConfig<D>,
  ) =>
    axiosInstance.patch<Response<T>>(url, data, config).then(extractResponse),
  delete: <T>(url: string, config?: AxiosRequestConfig) =>
    axiosInstance.delete<Response<T>>(url, config).then(extractResponse),
};
