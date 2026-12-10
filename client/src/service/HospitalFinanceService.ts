import { api } from '@/libs/api';
import type { Invoice, WalletTransaction, WalletView, Withdrawal } from '@/response/PlatformAdminResponse';

const base = (hospitalId: string) => `/hospitals/${encodeURIComponent(hospitalId)}`;

export const getHospitalWallet = (hospitalId: string, signal?: AbortSignal) =>
  api.get<WalletView>(`${base(hospitalId)}/wallet`, { signal });

export const getHospitalWalletTransactions = (hospitalId: string, type?: string, signal?: AbortSignal) =>
  api.get<WalletTransaction[]>(`${base(hospitalId)}/wallet/transactions`, {
    params: type ? { type } : undefined,
    signal,
  });

export const getHospitalWithdrawals = (hospitalId: string, signal?: AbortSignal) =>
  api.get<Withdrawal[]>(`${base(hospitalId)}/withdrawals`, { signal });

export type WithdrawalPayload = { amount: number; bankName: string; bankAccountNo: string; accountHolder: string };

export const requestWithdrawal = (hospitalId: string, payload: WithdrawalPayload, signal?: AbortSignal) =>
  api.post<Withdrawal, WithdrawalPayload>(`${base(hospitalId)}/withdrawals`, payload, { signal });

export const getHospitalInvoices = (hospitalId: string, signal?: AbortSignal) =>
  api.get<Invoice[]>(`${base(hospitalId)}/invoices`, { signal });
