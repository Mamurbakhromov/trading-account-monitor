import type { AccountStatus, BadgeType, TradingAccount, WeekNumber } from "./types";

export type AccountPnl = {
  amount: number;
  percent: number;
  tone: "positive" | "negative" | "neutral";
};

export type TargetStatus = "reached" | "not-reached" | "not-set";
export type TargetPeriod = "weekly" | "monthly";
export type RiskStatus = "safe" | "warning" | "breached" | "not-set";

export function getAccountPnl(account: TradingAccount): AccountPnl {
  return getPnlFromBase(account.currentEquity, account.fundedAmount);
}

export function getAccountWeeklyPnl(account: TradingAccount): AccountPnl {
  return getPnlFromBase(account.currentEquity, account.weekStartingEquity);
}

export function getAccountMonthlyPnl(account: TradingAccount): AccountPnl {
  return getPnlFromBase(account.currentEquity, account.monthStartingEquity);
}

function getPnlFromBase(currentEquity: number, startingEquity: number): AccountPnl {
  const amount = currentEquity - startingEquity;
  const percent = startingEquity > 0 ? (amount / startingEquity) * 100 : 0;

  return {
    amount,
    percent,
    tone: getTone(amount),
  };
}

export function getPortfolioSummary(accounts: TradingAccount[]) {
  const totalFunded = accounts.reduce((sum, account) => sum + account.fundedAmount, 0);
  const totalEquity = accounts.reduce((sum, account) => sum + account.currentEquity, 0);
  const totalPnl = totalEquity - totalFunded;
  const totalPnlPercent = totalFunded > 0 ? (totalPnl / totalFunded) * 100 : 0;
  const activeCount = accounts.filter((account) => account.status === "active").length;
  const bestAccount = accounts.reduce<TradingAccount | null>((best, account) => {
    if (!best) return account;
    return getAccountPnl(account).percent > getAccountPnl(best).percent ? account : best;
  }, null);

  return {
    totalFunded,
    totalEquity,
    totalPnl,
    totalPnlPercent,
    activeCount,
    bestAccount,
  };
}

export function getPortfolioTargetSummary(accounts: TradingAccount[], targetPeriod: TargetPeriod) {
  const totalEquity = accounts.reduce((sum, account) => sum + account.currentEquity, 0);
  const totalStartingEquity = accounts.reduce((sum, account) => sum + getAccountTargetBase(account, targetPeriod), 0);
  const totalTargetAmount = accounts.reduce(
    (sum, account) => sum + getAccountTargetBase(account, targetPeriod) * (getAccountTarget(account, targetPeriod) / 100),
    0,
  );
  const totalTargetPercent = totalStartingEquity > 0 ? (totalTargetAmount / totalStartingEquity) * 100 : 0;
  const totalPnl = totalEquity - totalStartingEquity;
  const totalPnlPercent = totalStartingEquity > 0 ? (totalPnl / totalStartingEquity) * 100 : 0;
  const targetProgressPercent = totalTargetPercent > 0 ? (totalPnlPercent / totalTargetPercent) * 100 : 0;

  return {
    totalStartingEquity,
    totalTargetAmount,
    totalTargetPercent,
    totalPnl,
    totalPnlPercent,
    targetProgressPercent,
    targetStatus: getTargetStatus(totalPnlPercent, totalTargetPercent),
  };
}

export function getAccountTargetStatus(account: TradingAccount, targetPeriod: TargetPeriod = "monthly"): TargetStatus {
  const pnl = targetPeriod === "weekly" ? getAccountWeeklyPnl(account) : getAccountMonthlyPnl(account);
  return getTargetStatus(pnl.percent, getAccountTarget(account, targetPeriod));
}

export function getAccountTarget(account: TradingAccount, targetPeriod: TargetPeriod): number {
  return targetPeriod === "weekly" ? account.weeklyTarget : account.monthlyTarget;
}

export function getAccountTargetBase(account: TradingAccount, targetPeriod: TargetPeriod): number {
  return targetPeriod === "weekly" ? account.weekStartingEquity : account.monthStartingEquity;
}

export function getTargetStatus(pnlPercent: number, monthlyTargetPercent: number): TargetStatus {
  if (monthlyTargetPercent <= 0) return "not-set";
  return pnlPercent >= monthlyTargetPercent ? "reached" : "not-reached";
}

export function getTargetGap(pnlPercent: number, targetPercent: number): number {
  return pnlPercent - targetPercent;
}

export function formatTargetGap(pnlPercent: number, targetPercent: number): string {
  const gap = getTargetGap(pnlPercent, targetPercent);
  if (targetPercent <= 0) return "—";
  if (gap >= 0) return `+${gap.toFixed(2)}% over`;
  return `${gap.toFixed(2)}% gap`;
}

export function getTargetGapTone(pnlPercent: number, targetPercent: number): AccountPnl["tone"] {
  const gap = getTargetGap(pnlPercent, targetPercent);
  if (targetPercent <= 0) return "neutral";
  if (gap >= 0) return "positive";
  return "negative";
}

export function getRiskStatus(account: TradingAccount): RiskStatus {
  const weeklyPnl = getAccountWeeklyPnl(account).percent;
  const monthlyPnl = getAccountMonthlyPnl(account).percent;
  const hasWeeklyLimit = account.weeklyLossLimit > 0;
  const hasMonthlyLimit = account.monthlyDrawdownLimit > 0;

  if (!hasWeeklyLimit && !hasMonthlyLimit) return "not-set";
  if ((hasWeeklyLimit && weeklyPnl <= -account.weeklyLossLimit) || (hasMonthlyLimit && monthlyPnl <= -account.monthlyDrawdownLimit)) {
    return "breached";
  }
  if (
    (hasWeeklyLimit && weeklyPnl <= -account.weeklyLossLimit * 0.8) ||
    (hasMonthlyLimit && monthlyPnl <= -account.monthlyDrawdownLimit * 0.8)
  ) {
    return "warning";
  }
  return "safe";
}

export function getDrawdownFromPeak(account: TradingAccount): number {
  if (account.peakEquity <= 0) return 0;
  return Math.max(0, ((account.peakEquity - account.currentEquity) / account.peakEquity) * 100);
}

export function formatRiskStatus(status: RiskStatus): string {
  if (status === "safe") return "Safe";
  if (status === "warning") return "Warning";
  if (status === "breached") return "Breached";
  return "No limit";
}

export function formatTargetStatus(status: TargetStatus): string {
  if (status === "reached") return "Reached";
  if (status === "not-reached") return "Not reached";
  return "No target";
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatSignedCurrency(value: number): string {
  const formattedValue = formatCurrency(value);
  return value > 0 ? `+${formattedValue}` : formattedValue;
}

export function formatPercent(value: number): string {
  return `${value > 0 ? "+" : ""}${value.toFixed(2)}%`;
}

export function formatTargetPercent(value: number): string {
  return `${value.toFixed(2)}%`;
}

export function formatTargetPeriodLabel(targetPeriod: TargetPeriod): string {
  return targetPeriod === "weekly" ? "Weekly" : "Monthly";
}

export function getTone(value: number): AccountPnl["tone"] {
  if (value > 0) return "positive";
  if (value < 0) return "negative";
  return "neutral";
}

export function getAccountBadges(account: TradingAccount): BadgeType[] {
  const badges: BadgeType[] = [];
  const now = Date.now();
  const createdAt = new Date(account.createdAt).getTime();
  const oneWeekMs = 7 * 24 * 60 * 60 * 1000;

  if (now - createdAt < oneWeekMs) {
    badges.push("new-account");
  }

  const monthlyTargetStatus = getAccountTargetStatus(account, "monthly");
  if (monthlyTargetStatus === "reached") {
    badges.push("target-met");
  }

  const consecutive = getConsecutiveTargetMetWeeks(account);
  if (consecutive >= 2) {
    badges.push("hot-streak");
  }

  const riskStatus = getRiskStatus(account);
  if (riskStatus === "warning" || riskStatus === "breached") {
    badges.push("at-risk");
  }

  return badges;
}

function getConsecutiveTargetMetWeeks(account: TradingAccount): number {
  if (account.completedWeeks.length === 0) return 0;
  const sorted = [...account.completedWeeks].sort((a, b) => b.week - a.week);
  let count = 0;
  for (const week of sorted) {
    if (week.pnlPercent >= week.targetPercent && week.targetPercent > 0) {
      count++;
    } else {
      break;
    }
  }
  return count;
}

export function formatBadgeLabel(badge: BadgeType): string {
  if (badge === "hot-streak") return "Hot Streak";
  if (badge === "new-account") return "New";
  if (badge === "target-met") return "Target Met";
  if (badge === "at-risk") return "At Risk";
  return badge;
}

export function getBadgeTone(badge: BadgeType): AccountPnl["tone"] {
  if (badge === "hot-streak") return "positive";
  if (badge === "new-account") return "neutral";
  if (badge === "target-met") return "positive";
  if (badge === "at-risk") return "negative";
  return "neutral";
}

export function groupAccountsByTrader(accounts: TradingAccount[]): Map<string, TradingAccount[]> {
  const groups = new Map<string, TradingAccount[]>();
  for (const account of accounts) {
    const trader = account.trader.trim() || "Unassigned";
    const existing = groups.get(trader) ?? [];
    existing.push(account);
    groups.set(trader, existing);
  }
  return groups;
}

export function getTraderGroupPnl(accounts: TradingAccount[]): AccountPnl {
  const totalFunded = accounts.reduce((sum, a) => sum + a.fundedAmount, 0);
  const totalEquity = accounts.reduce((sum, a) => sum + a.currentEquity, 0);
  return getPnlFromBase(totalEquity, totalFunded);
}

export type AccountFilter = {
  status: AccountStatus | "all";
  targetStatus: TargetStatus | "all";
  trader: string;
  search: string;
};

export type AccountSort = "updated" | "name" | "pnl-high" | "pnl-low" | "equity-high";

export function filterAccounts(accounts: TradingAccount[], filter: AccountFilter): TradingAccount[] {
  let result = [...accounts];

  if (filter.search.trim()) {
    const query = filter.search.trim().toLowerCase();
    result = result.filter((account) =>
      [account.name, account.trader, account.strategy, account.status, account.notes].some((value) =>
        value.toLowerCase().includes(query),
      ),
    );
  }

  if (filter.status !== "all") {
    result = result.filter((account) => account.status === filter.status);
  }

  if (filter.targetStatus !== "all") {
    result = result.filter((account) => getAccountTargetStatus(account, "monthly") === filter.targetStatus);
  }

  if (filter.trader !== "all") {
    result = result.filter((account) => (account.trader.trim() || "Unassigned") === filter.trader);
  }

  return result;
}

export function sortAccounts(accounts: TradingAccount[], sort: AccountSort): TradingAccount[] {
  const result = [...accounts];
  switch (sort) {
    case "name":
      result.sort((a, b) => a.name.localeCompare(b.name));
      break;
    case "pnl-high":
      result.sort((a, b) => getAccountPnl(b).percent - getAccountPnl(a).percent);
      break;
    case "pnl-low":
      result.sort((a, b) => getAccountPnl(a).percent - getAccountPnl(b).percent);
      break;
    case "equity-high":
      result.sort((a, b) => b.currentEquity - a.currentEquity);
      break;
    case "updated":
    default:
      result.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      break;
  }
  return result;
}

export function getWeekTimelineState(account: TradingAccount): {
  week: WeekNumber;
  status: "completed-target-met" | "completed-target-missed" | "current" | "future";
}[] {
  const timeline: { week: WeekNumber; status: "completed-target-met" | "completed-target-missed" | "current" | "future" }[] = [];
  for (let week = 1; week <= 4; week++) {
    const weekNum = week as WeekNumber;
    if (weekNum < account.currentWeek) {
      const completed = account.completedWeeks.find((w) => w.week === weekNum);
      if (completed && completed.targetPercent > 0 && completed.pnlPercent >= completed.targetPercent) {
        timeline.push({ week: weekNum, status: "completed-target-met" });
      } else {
        timeline.push({ week: weekNum, status: "completed-target-missed" });
      }
    } else if (weekNum === account.currentWeek) {
      timeline.push({ week: weekNum, status: "current" });
    } else {
      timeline.push({ week: weekNum, status: "future" });
    }
  }
  return timeline;
}

export function formatArchiveLabel(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

export function getUniqueTraders(accounts: TradingAccount[]): string[] {
  const traders = new Set<string>();
  for (const account of accounts) {
    traders.add(account.trader.trim() || "Unassigned");
  }
  return Array.from(traders).sort();
}
