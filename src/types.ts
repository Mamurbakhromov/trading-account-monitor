export type AccountStatus = "active" | "paused" | "closed";
export type WeekNumber = 1 | 2 | 3 | 4;

export type BadgeType = "hot-streak" | "new-account" | "target-met" | "at-risk";

export type CompletedWeek = {
  week: WeekNumber;
  startingEquity: number;
  endingEquity: number;
  pnlAmount: number;
  pnlPercent: number;
  targetPercent: number;
  note: string;
  closedAt: string;
};

export type MonthlyArchive = {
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
};

export type TradingAccount = {
  id: string;
  name: string;
  trader: string;
  strategy: string;
  fundedAmount: number;
  currentEquity: number;
  monthStartingEquity: number;
  weekStartingEquity: number;
  currentWeek: WeekNumber;
  currentWeekNote: string;
  weeklyNotes: Partial<Record<WeekNumber, string>>;
  completedWeeks: CompletedWeek[];
  monthlyArchives: MonthlyArchive[];
  weeklyTarget: number;
  monthlyTarget: number;
  weeklyLossLimit: number;
  monthlyDrawdownLimit: number;
  peakEquity: number;
  currency: "USD";
  status: AccountStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
};

export type AccountFormValues = {
  name: string;
  trader: string;
  strategy: string;
  fundedAmount: string;
  currentEquity: string;
  weeklyTarget: string;
  monthlyTarget: string;
  weeklyLossLimit: string;
  monthlyDrawdownLimit: string;
  currentWeekNote: string;
  currency: "USD";
  status: AccountStatus;
  notes: string;
};

export type StorageSnapshot = {
  schemaVersion: 2;
  exportedAt: string;
  accounts: TradingAccount[];
};
