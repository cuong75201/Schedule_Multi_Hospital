export type HospitalSummary = {
  id: string;
  code: string;
  name: string;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  walletBalance: number;
  createdAt: string | null;
};

export type HospitalWallet = {
  id: string;
  hospitalId: string;
  hospitalCode: string;
  hospitalName: string;
  balance: number;
  currency: string;
  status: 'ACTIVE' | 'WITHDRAW_LOCKED' | 'CLOSED';
  updatedAt: string | null;
};

export type PlatformStats = {
  totalHospitals: number;
  activeHospitals: number;
  suspendedHospitals: number;
  onlineRevenue: number;
  counterRevenue: number;
  totalWalletBalance: number;
};

export type WalletTxType = 'CREDIT_PAYMENT' | 'WITHDRAWAL' | 'REFUND' | 'MONTHLY_FEE' | 'ADJUSTMENT';

export type WalletTransaction = {
  id: string;
  hospitalId: string;
  type: WalletTxType;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  refType: string | null;
  refId: string | null;
  description: string | null;
  createdAt: string | null;
};

export type FeeTier = {
  id: string;
  code: string;
  minRevenue: number;
  maxRevenue: number | null;
  feeRatePct: number;
  status: string;
  effectiveFrom: string | null;
  effectiveTo: string | null;
};

export type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'PAID' | 'OVERDUE' | 'VOID';

export type Invoice = {
  id: string;
  hospitalId: string;
  hospitalCode: string;
  hospitalName: string;
  periodYear: number;
  periodMonth: number;
  onlineRevenue: number;
  counterRevenue: number;
  totalRevenue: number;
  feeRatePct: number;
  feeTierCode: string | null;
  feeAmount: number;
  status: InvoiceStatus;
  dueDate: string | null;
  paidAt: string | null;
  paidFromWallet: boolean;
  debtAmount: number;
  createdAt: string | null;
};

export type WithdrawalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'PAID';

export type Withdrawal = {
  id: string;
  hospitalId: string;
  hospitalCode: string;
  hospitalName: string;
  amount: number;
  bankName: string;
  bankAccountNo: string;
  accountHolder: string;
  status: WithdrawalStatus;
  requestedBy: string | null;
  rejectionReason: string | null;
  requestedAt: string | null;
  processedAt: string | null;
};

export type PaymentRow = {
  id: string;
  bookingCode: string | null;
  hospitalId: string;
  hospitalName: string;
  patientName: string;
  channel: 'ONLINE' | 'COUNTER';
  method: string;
  status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUNDED';
  amount: number;
  paidAt: string | null;
  createdAt: string | null;
};

export type PageResult<T> = {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

export type AdminAccount = {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  createdAt: string | null;
};

export type UserRow = {
  id: string;
  username: string;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  verified: boolean;
  createdAt: string | null;
};

export type WalletView = {
  hospitalId: string;
  hospitalCode: string;
  hospitalName: string;
  balance: number;
  currency: string;
  status: 'ACTIVE' | 'WITHDRAW_LOCKED' | 'CLOSED';
  updatedAt: string | null;
};
