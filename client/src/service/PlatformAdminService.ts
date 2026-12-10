import { api } from '@/libs/api';
import type {
  AdminAccount,
  FeeTier,
  HospitalSummary,
  Invoice,
  PageResult,
  PaymentRow,
  UserRow,
  WalletView,
  Withdrawal,
  HospitalWallet,
  PlatformStats,
  WalletTransaction,
} from '@/response/PlatformAdminResponse';

export const getPlatformStats = (signal?: AbortSignal) => api.get<PlatformStats>('/admin/stats', { signal });

export const getPlatformHospitals = (signal?: AbortSignal) =>
  api.get<HospitalSummary[]>('/admin/hospitals', { signal });

export const getPlatformWallets = (signal?: AbortSignal) => api.get<HospitalWallet[]>('/admin/wallets', { signal });

export const getWalletTransactions = (hospitalId: string, type?: string, signal?: AbortSignal) =>
  api.get<WalletTransaction[]>(`/admin/wallets/${encodeURIComponent(hospitalId)}/transactions`, {
    params: type ? { type } : undefined,
    signal,
  });

export const createHospital = (
  payload: { code: string; name: string; address?: string; phone?: string },
  signal?: AbortSignal,
) => api.post<HospitalSummary, typeof payload>('/hospitals', payload, { signal });

export const setHospitalStatus = (hospitalId: string, status: HospitalSummary['status'], signal?: AbortSignal) =>
  api.patch<unknown, { status: string }>(`/hospitals/${encodeURIComponent(hospitalId)}`, { status }, { signal });

export const getFeeTiers = (signal?: AbortSignal) => api.get<FeeTier[]>('/admin/fee-tiers', { signal });

export type FeeTierInput = { minRevenue: number; maxRevenue: number | null; feeRatePct: number };

export const replaceFeeTiers = (tiers: FeeTierInput[], signal?: AbortSignal) =>
  api.put<FeeTier[], { tiers: FeeTierInput[] }>('/admin/fee-tiers', { tiers }, { signal });

export const getPlatformInvoices = (hospitalId?: string, signal?: AbortSignal) =>
  api.get<Invoice[]>('/admin/invoices', { params: hospitalId ? { hospitalId } : undefined, signal });

export const generateInvoice = (
  payload: { hospitalId: string; year: number; month: number },
  signal?: AbortSignal,
) => api.post<Invoice, typeof payload>('/admin/invoices', payload, { signal });

export const payInvoiceFromWallet = (invoiceId: string, signal?: AbortSignal) =>
  api.post<Invoice>(`/admin/invoices/${encodeURIComponent(invoiceId)}/pay-from-wallet`, undefined, { signal });

export const markInvoiceOverdue = (invoiceId: string, signal?: AbortSignal) =>
  api.post<Invoice>(`/admin/invoices/${encodeURIComponent(invoiceId)}/mark-overdue`, undefined, { signal });

export const getPlatformWithdrawals = (status?: string, signal?: AbortSignal) =>
  api.get<Withdrawal[]>('/admin/withdrawals', { params: status ? { status } : undefined, signal });

export const approveWithdrawal = (id: string, signal?: AbortSignal) =>
  api.post<Withdrawal>(`/admin/withdrawals/${encodeURIComponent(id)}/approve`, undefined, { signal });

export const rejectWithdrawal = (id: string, reason: string, signal?: AbortSignal) =>
  api.post<Withdrawal, { reason: string }>(`/admin/withdrawals/${encodeURIComponent(id)}/reject`, { reason }, { signal });

export const markWithdrawalPaid = (id: string, signal?: AbortSignal) =>
  api.post<Withdrawal>(`/admin/withdrawals/${encodeURIComponent(id)}/mark-paid`, undefined, { signal });

export const getPlatformPayments = (
  params: { hospitalId?: string; channel?: string; status?: string; page: number; size: number },
  signal?: AbortSignal,
) => api.get<PageResult<PaymentRow>>('/admin/payments', { params, signal });

export const setWalletStatus = (hospitalId: string, status: WalletView['status'], signal?: AbortSignal) =>
  api.patch<WalletView, { status: string }>(`/admin/wallets/${encodeURIComponent(hospitalId)}/status`, { status }, { signal });

export const getAdminAccounts = (signal?: AbortSignal) => api.get<AdminAccount[]>('/admin/admins', { signal });

export const createAdminAccount = (
  payload: { fullName: string; username: string; password: string; confirmPassword: string; email?: string },
  signal?: AbortSignal,
) => api.post<AdminAccount, typeof payload>('/admin/', payload, { signal });

export const setAdminStatus = (id: string, status: 'ACTIVE' | 'SUSPENDED', signal?: AbortSignal) =>
  api.patch<AdminAccount, { status: string }>(`/admin/admins/${encodeURIComponent(id)}/status`, { status }, { signal });

export const getPlatformUsers = (q: string, page: number, signal?: AbortSignal) =>
  api.get<PageResult<UserRow>>('/admin/users', { params: { q: q || undefined, page, size: 20 }, signal });

export const setUserStatus = (id: string, status: 'ACTIVE' | 'SUSPENDED', signal?: AbortSignal) =>
  api.patch<UserRow, { status: string }>(`/admin/users/${encodeURIComponent(id)}/status`, { status }, { signal });
