import { api } from '@/libs/api';
import type { AboutMeResponse, LoginResponse, RegisterResponse, UserAccount } from '@/response/AuthResponse';

export interface LoginPayload {
  username: string;
  password: string;
}

export interface RegisterPayload {
  fullName: string;
  username: string;
  password: string;
  confirmPassword: string;
  patientInfo: {
    phone: string;
    email: string;
  };
}

export interface UpdateProfilePayload {
  phone?: string;
  email?: string;
  gender?: 'Nam' | 'Nữ' | 'Khác';
  dateOfBirth?: string;
}

export const loginAccount = (payload: LoginPayload, signal?: AbortSignal) =>
  api.post<LoginResponse, LoginPayload>('/auth/login', payload, { signal });

export const loginAdmin = (payload: LoginPayload, signal?: AbortSignal) =>
  api.post<LoginResponse, LoginPayload>('/auth/login-admin', payload, { signal });

export const loginWithGoogle = (idToken: string, signal?: AbortSignal) =>
  api.post<LoginResponse, { idToken: string }>('/auth/google', { idToken }, { signal });

export const registerAccount = (payload: RegisterPayload, signal?: AbortSignal) =>
  api.post<RegisterResponse, RegisterPayload>('/users', payload, { signal });

export const getMe = (signal?: AbortSignal) =>
  api.get<AboutMeResponse>('/auth/me', { signal });

export const updateMyProfile = (payload: UpdateProfilePayload, signal?: AbortSignal) =>
  api.patch<UserAccount, UpdateProfilePayload>('/users/me', payload, { signal });

export const sendEmailOtp = (signal?: AbortSignal) =>
  api.post<void>('/auth/me/send-otp', undefined, { signal });

export const verifyEmailOtp = (otp: string, signal?: AbortSignal) =>
  api.post<UserAccount, { otp: string }>('/auth/me/verify-otp', { otp }, { signal });
