import type { CompletedWeek, MonthlyArchive, StorageSnapshot, TradingAccount, WeekNumber } from "./types";

const STORAGE_KEY = "trading-account-monitor:accounts:v2";
const LEGACY_STORAGE_KEY = "trading-account-monitor:accounts:v1";

export function loadAccounts(): TradingAccount[] {
  if (typeof window === "undefined") return [];

  try {
    const rawValue = window.localStorage.getItem(STORAGE_KEY);
    if (rawValue) {
      const parsedValue = JSON.parse(rawValue);
      if (Array.isArray(parsedValue)) {
        return parsedValue.map(normalizeStoredAccount).filter((account): account is TradingAccount => Boolean(account));
      }
    }

    const legacyValue = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyValue) {
      const parsedLegacy = JSON.parse(legacyValue);
      if (Array.isArray(parsedLegacy)) {
        const migrated = parsedLegacy.map(normalizeStoredAccount).filter((account): account is TradingAccount => Boolean(account));
        if (migrated.length > 0) {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
        }
        return migrated;
      }
    }
  } catch {
    return [];
  }

  return [];
}

export function saveAccounts(accounts: TradingAccount[]) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(accounts));
}

export function exportAccountsSnapshot(accounts: TradingAccount[]): string {
  const snapshot: StorageSnapshot = {
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    accounts,
  };
  return JSON.stringify(snapshot, null, 2);
}

export function importAccountsSnapshot(jsonString: string): TradingAccount[] | string {
  try {
    const parsed = JSON.parse(jsonString);
    if (!parsed || typeof parsed !== "object") return "Invalid JSON file.";

    let rawAccounts: unknown[];
    if (Array.isArray(parsed)) {
      rawAccounts = parsed;
    } else if (Array.isArray(parsed.accounts)) {
      rawAccounts = parsed.accounts;
    } else {
      return "Invalid file format. Expected an array of accounts or a snapshot object.";
    }

    const accounts = rawAccounts.map(normalizeStoredAccount).filter((account): account is TradingAccount => Boolean(account));
    if (accounts.length === 0) return "No valid accounts found in the file.";

    const seenNames = new Set<string>();
    for (const account of accounts) {
      if (seenNames.has(account.name.toLowerCase())) {
        return `Duplicate account name found: ${account.name}`;
      }
      seenNames.add(account.name.toLowerCase());
    }

    return accounts;
  } catch {
    return "Failed to parse JSON file.";
  }
}

export function parseCsvImport(csvText: string): TradingAccount[] | string {
  const lines = csvText.trim().split("\n");
  if (lines.length < 2) return "CSV file is empty or has no data rows.";

  const headers = parseCsvLine(lines[0]);
  const nameIndex = headers.indexOf("Account");
  const traderIndex = headers.indexOf("Trader");
  const strategyIndex = headers.indexOf("Strategy");
  const fundedIndex = headers.indexOf("Funded Amount");
  const equityIndex = headers.indexOf("Current Equity");
  const weeklyTargetIndex = headers.indexOf("Weekly Target %");
  const monthlyTargetIndex = headers.indexOf("Monthly Target %");

  if (nameIndex < 0 || fundedIndex < 0 || equityIndex < 0) {
    return "CSV missing required columns: Account, Funded Amount, Current Equity.";
  }

  const accounts: TradingAccount[] = [];
  const seenNames = new Set<string>();
  const now = new Date().toISOString();

  for (let i = 1; i < lines.length; i++) {
    const values = parseCsvLine(lines[i]);
    if (values.length < Math.max(nameIndex, fundedIndex, equityIndex) + 1) continue;

    const name = values[nameIndex]?.trim();
    if (!name) continue;

    if (seenNames.has(name.toLowerCase())) {
      return `Duplicate account name in CSV: ${name}`;
    }
    seenNames.add(name.toLowerCase());

    const fundedAmount = Number(values[fundedIndex]);
    const currentEquity = Number(values[equityIndex]);
    if (!Number.isFinite(fundedAmount) || fundedAmount <= 0) continue;
    if (!Number.isFinite(currentEquity) || currentEquity < 0) continue;

    const trader = traderIndex >= 0 ? values[traderIndex]?.trim() || "" : "";
    const strategy = strategyIndex >= 0 ? values[strategyIndex]?.trim() || "" : "";
    const weeklyTarget = weeklyTargetIndex >= 0 ? Number(values[weeklyTargetIndex]) : 0;
    const monthlyTarget = monthlyTargetIndex >= 0 ? Number(values[monthlyTargetIndex]) : 0;

    const account: TradingAccount = {
      id: generateId(),
      name,
      trader,
      strategy,
      fundedAmount,
      currentEquity,
      monthStartingEquity: fundedAmount,
      weekStartingEquity: fundedAmount,
      currentWeek: 1,
      currentWeekNote: "",
      weeklyNotes: {},
      completedWeeks: [],
      monthlyArchives: [],
      weeklyTarget: Number.isFinite(weeklyTarget) && weeklyTarget >= 0 ? weeklyTarget : 0,
      monthlyTarget: Number.isFinite(monthlyTarget) && monthlyTarget >= 0 ? monthlyTarget : 0,
      weeklyLossLimit: 0,
      monthlyDrawdownLimit: 0,
      peakEquity: currentEquity,
      currency: "USD",
      status: "active",
      notes: "",
      createdAt: now,
      updatedAt: now,
    };

    accounts.push(account);
  }

  if (accounts.length === 0) return "No valid accounts could be imported from the CSV.";
  return accounts;
}

function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      values.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  values.push(current.trim());
  return values;
}

function normalizeStoredAccount(value: unknown): TradingAccount | null {
  if (!value || typeof value !== "object") return null;

  const account = value as Partial<TradingAccount>;

  const isValid =
    typeof account.id === "string" &&
    typeof account.name === "string" &&
    typeof account.trader === "string" &&
    typeof account.strategy === "string" &&
    typeof account.fundedAmount === "number" &&
    typeof account.currentEquity === "number" &&
    account.currency === "USD" &&
    (account.status === "active" || account.status === "paused" || account.status === "closed") &&
    typeof account.notes === "string" &&
    typeof account.createdAt === "string" &&
    typeof account.updatedAt === "string";

  if (!isValid) return null;

  const completedWeeks = normalizeCompletedWeeks(account.completedWeeks);
  const currentWeek = normalizeWeekNumber(account.currentWeek);
  const monthStartingEquity =
    typeof account.monthStartingEquity === "number" ? account.monthStartingEquity : account.fundedAmount!;
  const weekStartingEquity = normalizeWeekStartingEquity({
    completedWeeks,
    currentEquity: account.currentEquity!,
    currentWeek,
    fundedAmount: account.fundedAmount!,
    monthStartingEquity,
    weekStartingEquity: account.weekStartingEquity,
  });

  const peakEquity = normalizePeakEquity(account, completedWeeks, currentWeek, weekStartingEquity, monthStartingEquity);

  return {
    id: account.id!,
    name: account.name!,
    trader: account.trader!,
    strategy: account.strategy!,
    fundedAmount: account.fundedAmount!,
    currentEquity: account.currentEquity!,
    monthStartingEquity,
    weekStartingEquity,
    currentWeek,
    currentWeekNote: typeof account.currentWeekNote === "string" ? account.currentWeekNote : "",
    weeklyNotes: normalizeWeeklyNotes(account.weeklyNotes),
    completedWeeks,
    monthlyArchives: normalizeMonthlyArchives(account.monthlyArchives),
    weeklyTarget: normalizeWeeklyTargetPercent(account.weeklyTarget, account.monthlyTarget, account.fundedAmount!),
    monthlyTarget: normalizeTargetPercent(account.monthlyTarget, account.fundedAmount!),
    weeklyLossLimit: normalizeTargetPercent(account.weeklyLossLimit, account.fundedAmount!),
    monthlyDrawdownLimit: normalizeTargetPercent(account.monthlyDrawdownLimit, account.fundedAmount!),
    peakEquity,
    currency: account.currency!,
    status: account.status!,
    notes: account.notes!,
    createdAt: account.createdAt!,
    updatedAt: account.updatedAt!,
  };
}

function normalizeWeekStartingEquity({
  completedWeeks,
  currentEquity,
  currentWeek,
  fundedAmount,
  monthStartingEquity,
  weekStartingEquity,
}: {
  completedWeeks: CompletedWeek[];
  currentEquity: number;
  currentWeek: WeekNumber;
  fundedAmount: number;
  monthStartingEquity: number;
  weekStartingEquity: unknown;
}) {
  if (currentWeek === 1 && completedWeeks.length === 0 && monthStartingEquity === fundedAmount) {
    return fundedAmount;
  }

  if (typeof weekStartingEquity === "number") return weekStartingEquity;
  return currentWeek === 1 ? fundedAmount : currentEquity;
}

function normalizePeakEquity(
  account: Partial<TradingAccount>,
  completedWeeks: CompletedWeek[],
  currentWeek: WeekNumber,
  weekStartingEquity: number,
  monthStartingEquity: number,
): number {
  if (typeof account.peakEquity === "number" && account.peakEquity > 0) {
    return Math.max(account.peakEquity, account.currentEquity!);
  }

  let peak = account.fundedAmount!;
  peak = Math.max(peak, account.currentEquity!);
  peak = Math.max(peak, monthStartingEquity);
  peak = Math.max(peak, weekStartingEquity);

  for (const week of completedWeeks) {
    peak = Math.max(peak, week.endingEquity);
  }

  if (account.monthlyArchives && Array.isArray(account.monthlyArchives)) {
    for (const archive of account.monthlyArchives) {
      if (typeof archive.endingEquity === "number") {
        peak = Math.max(peak, archive.endingEquity);
      }
    }
  }

  return peak;
}

function normalizeWeeklyNotes(value: unknown): Partial<Record<WeekNumber, string>> {
  if (!value || typeof value !== "object") return {};
  const result: Partial<Record<WeekNumber, string>> = {};
  const record = value as Record<string, unknown>;
  for (const key of ["1", "2", "3", "4"]) {
    if (typeof record[key] === "string") {
      result[Number(key) as WeekNumber] = record[key];
    }
  }
  return result;
}

function normalizeTargetPercent(target: unknown, fundedAmount: number): number {
  if (typeof target !== "number" || target <= 0) return 0;

  if (target > 100 && fundedAmount > 0) return (target / fundedAmount) * 100;

  return target;
}

function normalizeWeeklyTargetPercent(weeklyTarget: unknown, monthlyTarget: unknown, fundedAmount: number): number {
  if (typeof weeklyTarget === "number") return normalizeTargetPercent(weeklyTarget, fundedAmount);
  return normalizeTargetPercent(monthlyTarget, fundedAmount) / 4;
}

function normalizeWeekNumber(value: unknown): WeekNumber {
  return value === 2 || value === 3 || value === 4 ? value : 1;
}

function normalizeCompletedWeeks(value: unknown): CompletedWeek[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((week): CompletedWeek | null => {
      if (!week || typeof week !== "object") return null;
      const item = week as Partial<CompletedWeek>;
      if (
        (item.week !== 1 && item.week !== 2 && item.week !== 3 && item.week !== 4) ||
        typeof item.startingEquity !== "number" ||
        typeof item.endingEquity !== "number" ||
        typeof item.pnlAmount !== "number" ||
        typeof item.pnlPercent !== "number" ||
        typeof item.targetPercent !== "number" ||
        typeof item.closedAt !== "string"
      ) {
        return null;
      }

      return {
        week: item.week,
        startingEquity: item.startingEquity,
        endingEquity: item.endingEquity,
        pnlAmount: item.pnlAmount,
        pnlPercent: item.pnlPercent,
        targetPercent: item.targetPercent,
        note: typeof item.note === "string" ? item.note : "",
        closedAt: item.closedAt,
      };
    })
    .filter((week): week is CompletedWeek => Boolean(week));
}

function normalizeMonthlyArchives(value: unknown): MonthlyArchive[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((archive): MonthlyArchive | null => {
      if (!archive || typeof archive !== "object") return null;
      const item = archive as Partial<MonthlyArchive>;
      if (
        typeof item.id !== "string" ||
        typeof item.label !== "string" ||
        typeof item.startingEquity !== "number" ||
        typeof item.endingEquity !== "number" ||
        typeof item.pnlAmount !== "number" ||
        typeof item.pnlPercent !== "number" ||
        typeof item.weeklyTarget !== "number" ||
        typeof item.monthlyTarget !== "number" ||
        typeof item.closedAt !== "string"
      ) {
        return null;
      }

      return {
        id: item.id,
        label: item.label,
        startingEquity: item.startingEquity,
        endingEquity: item.endingEquity,
        pnlAmount: item.pnlAmount,
        pnlPercent: item.pnlPercent,
        weeklyTarget: item.weeklyTarget,
        monthlyTarget: item.monthlyTarget,
        weeks: normalizeCompletedWeeks(item.weeks),
        closedAt: item.closedAt,
      };
    })
    .filter((archive): archive is MonthlyArchive => Boolean(archive));
}

function generateId() {
  if ("randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
