import { useToast } from "@/context/Toast.context";
import type { Response } from "@/response/ApiResponse";
import { useState } from "react";

type ApiFailure = Response<unknown> & { failed: true };
export type ApiCallResult<T> = Response<T> | ApiFailure | undefined;

function toApiFailure(error: unknown): ApiFailure {
  if (
    typeof error === "object" &&
    error !== null &&
    "status_code" in error &&
    typeof error.status_code === "number"
  ) {
    return {
      failed: true,
      status_code: error.status_code,
      message:
        "message" in error && typeof error.message === "string"
          ? error.message
          : null,
      result: "result" in error ? (error.result ?? null) : null,
    };
  }

  return {
    failed: true,
    status_code: 0,
    message: error instanceof Error ? error.message : "API request failed",
    result: null,
  };
}

function extractFailureDetail(failure: ApiFailure): string {
  if (Array.isArray(failure.result)) {
    const messages = failure.result
      .map((item) =>
        typeof item === "object" &&
        item !== null &&
        "message" in item &&
        typeof item.message === "string"
          ? item.message.trim()
          : "",
      )
      .filter(Boolean);
    if (messages.length > 0) return messages.join(" • ");
  }

  if (failure.message && failure.message.trim() !== "") {
    return failure.message;
  }

  return "Máy chủ không phản hồi";
}

function notifyFailure(
  failure: ApiFailure,
  showToast: (
    title: string,
    detail: string,
    type: "success" | "warning" | "error" | "info",
  ) => void,
) {
  if (failure.status_code === 1005) {
    showToast(
      "Cảnh báo",
      "Phiên đăng nhập không hợp lệ hoặc đã hết hạn",
      "warning",
    );
    return;
  }
  if (failure.status_code === 1006) {
    showToast(
      "Cảnh báo",
      "Không đủ quyền truy cập vào tài nguyên này",
      "warning",
    );
    return;
  }
  if (failure.status_code === 0) {
    showToast("Lỗi", "Không thể kết nối đến máy chủ", "error");
    return;
  }

  showToast("Lỗi", extractFailureDetail(failure), "error");
}

const useCallApi = ({
  showErrorToast = true,
}: { showErrorToast?: boolean } = {}) => {
  const [pendingCount, setPendingCount] = useState(0);
  const { showToast } = useToast();
  const execute = async <T>(
    apiCall: () => Promise<Response<T>>,
    signal?: AbortSignal,
  ): Promise<ApiCallResult<T>> => {
    if (signal?.aborted) return;
    setPendingCount((count) => count + 1);

    try {
      const response = await apiCall();
      if (signal?.aborted) return;
      return response;
    } catch (error) {
      if (signal?.aborted) return;
      const failure = toApiFailure(error);
      if (showErrorToast) {
        console.error("API error:", error);
        notifyFailure(failure, showToast);
      }
      return failure;
    } finally {
      setPendingCount((count) => count - 1);
    }
  };

  return { execute, loading: pendingCount > 0 };
};

export default useCallApi;
