export interface User {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  role: "admin" | "viewer";
  createdAt: string;
  updatedAt: string;
}

export interface UserPublic {
  id: string;
  email: string;
  name: string;
  role: "admin" | "viewer";
  createdAt: string;
  updatedAt: string;
}

export interface CompletedWeek {
  week: 1 | 2 | 3 | 4;
  startingEquity: number;
  endingEquity: number;
  pnlAmount: number;
  pnlPercent: number;
  targetPercent: number;
  note: string;
  closedAt: string;
}

export interface MonthlyArchive {
  id: string;
  label: string;
  startingEquity: number;
  endingEquity: number;
  pnlAmount: number;
  pnlPercent: number;
  weeklyTarget: number;
  monthlyTarget: number;
  weeks: CompletedWeek[];
  closedAt: string;
}

export interface TradingAccount {
  id: string;
  user_id: string;
  name: string;
  trader: string;
  strategy: string;
  fundedAmount: number;
  currentEquity: number;
  monthStartingEquity: number;
  weekStartingEquity: number;
  currentWeek: 1 | 2 | 3 | 4;
  currentWeekNote: string;
  weeklyNotes: Partial<Record<1 | 2 | 3 | 4, string>>;
  completedWeeks: CompletedWeek[];
  monthlyArchives: MonthlyArchive[];
  weeklyTarget: number;
  monthlyTarget: number;
  weeklyLossLimit: number;
  monthlyDrawdownLimit: number;
  peakEquity: number;
  currency: "USD";
  status: "active" | "paused" | "closed";
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthenticatedRequest extends Express.Request {
  user?: UserPublic;
}
