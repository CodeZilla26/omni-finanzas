export type AccountType = 'cash' | 'bank' | 'card' | 'wallet' | 'savings';
export type TransactionType = 'expense' | 'income' | 'transfer';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  color: string;
  icon: string;
  initialBalance: number;
  isTransitCard?: boolean;
  regularFare?: number;
  holidayFare?: number;
  rechargeFromCashOnly?: boolean;
  excludeFromDailyBudget?: boolean;
}

export interface AccountWithBalance extends Account {
  currentBalance: number;
  transactionCount: number;
}

export interface Category {
  id: string;
  name: string;
  type: TransactionType;
  icon: string;
  color: string;
  bgColor: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  description: string;
  amount: number;
  date: string;          // YYYY-MM-DD
  accountId: string;
  accountName: string;
  toAccountId?: string;
  toAccountName?: string;
  isCash: boolean;
  categoryId: string;
  categoryName: string;
  notes?: string;
  createdAt: string;
}

export interface TransactionFilter {
  search: string;
  type: 'all' | TransactionType;
  accountId: string;
  categoryId: string;
  date: string;
}

export interface FinancialSummary {
  totalNetWorth: number;
  cashBalance: number;
  bankBalance: number;
}

export interface ModalInitialPreset {
  type: TransactionType;
  fromAccountId?: string;
  toAccountId?: string;
}

export interface TransactionPayload {
  type: TransactionType;
  description: string;
  amount: number;
  date: string;
  accountId: string;
  toAccountId?: string;
  categoryId: string;
  notes?: string;
}

export interface AccountPayload {
  name: string;
  type: AccountType;
  initialBalance: number;
  color?: string;
  icon?: string;
  isTransitCard?: boolean;
  regularFare?: number;
  holidayFare?: number;
  rechargeFromCashOnly?: boolean;
  excludeFromDailyBudget?: boolean;
}
