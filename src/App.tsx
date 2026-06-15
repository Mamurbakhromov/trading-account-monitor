import { Fragment, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  formatCurrency,
  formatPercent,
  formatSignedCurrency,
  formatRiskStatus,
  formatTargetPercent,
  formatTargetStatus,
  formatTargetGap,
  getTargetGapTone,
  formatArchiveLabel,
getAccountTarget,
  getAccountMonthlyPnl,
  getAccountWeeklyPnl,
  getAccountPnl,
  getPortfolioSummary,
  getPortfolioTargetSummary,
  getAccountTargetStatus,
  getRiskStatus,
  getDrawdownFromPeak,
  getTone,
  getAccountBadges,
  formatBadgeLabel,
  getBadgeTone,
  getWeekTimelineState,
  groupAccountsByTrader,
  getTraderGroupPnl,
  filterAccounts,
  sortAccounts,
  getUniqueTraders,
  getTargetStatus,
  type RiskStatus,
  type TargetStatus,
  type AccountFilter,
  type AccountSort,
} from "./domain";
import type { BadgeType } from "./types";
import { exportAccountsSnapshot, importAccountsSnapshot, parseCsvImport } from "./storage";
import { fetchAccounts, createAccount, updateAccount, deleteAccount } from "./api";
import { useAuth } from "./auth-context";
import AuthPage from "./AuthPage";
import type { AccountFormValues, AccountStatus, MonthlyArchive, TradingAccount, WeekNumber } from "./types";

type Page = "admin" | "dashboard";
type Theme = "dark" | "light";

const THEME_STORAGE_KEY = "trading-account-monitor:theme";

const emptyForm: AccountFormValues = {
  name: "",
  trader: "",
  strategy: "",
  fundedAmount: "10000",
  currentEquity: "10000",
  weeklyTarget: "",
  monthlyTarget: "",
  weeklyLossLimit: "",
  monthlyDrawdownLimit: "",
  currentWeekNote: "",
  currency: "USD",
  status: "active",
  notes: "",
};

function getInitialPage(): Page {
  return window.location.hash === "#/dashboard" ? "dashboard" : "admin";
}

function getInitialTheme(): Theme {
  if (typeof window === "undefined") return "dark";
  return window.localStorage.getItem(THEME_STORAGE_KEY) === "light" ? "light" : "dark";
}

function createId() {
  if ("randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export default function App() {
  const { user, isAuthenticated, isLoading: authLoading, logout } = useAuth();
  const [page, setPage] = useState<Page>(getInitialPage);
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [accounts, setAccounts] = useState<TradingAccount[]>([]);
  const [formValues, setFormValues] = useState<AccountFormValues>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);
  const [apiError, setApiError] = useState<string>("");

  useEffect(() => {
    const handleHashChange = () => setPage(getInitialPage());
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    if (!isAuthenticated) {
      setIsLoading(false);
      return;
    }

    async function load() {
      try {
        setIsLoading(true);
        setApiError("");
        const data = await fetchAccounts();
        setAccounts(data);
      } catch (err) {
        setApiError(err instanceof Error ? err.message : "Failed to load accounts");
      } finally {
        setIsLoading(false);
      }
    }

    load();
  }, [isAuthenticated]);

  const sortedAccounts = useMemo(
    () => [...accounts].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [accounts],
  );

  function navigate(nextPage: Page) {
    window.location.hash = `#/${nextPage}`;
    setPage(nextPage);
  }

  function handleFieldChange<K extends keyof AccountFormValues>(field: K, value: AccountFormValues[K]) {
    setFormValues((current) => ({ ...current, [field]: value }));
    if (formError) setFormError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const normalized = normalizeForm(formValues);
    if (typeof normalized === "string") {
      setFormError(normalized);
      return;
    }

    const now = new Date().toISOString();

    try {
      if (editingId) {
        const existingAccount = accounts.find((a) => a.id === editingId);
        if (!existingAccount) return;

        const updatedAccount = normalizeEditedAccountWeekStart(
          {
            ...existingAccount,
            ...normalized,
            updatedAt: now,
          },
          existingAccount,
        );

        const saved = await updateAccount(updatedAccount);
        setAccounts((current) =>
          current.map((account) => (account.id === saved.id ? saved : account))
        );
      } else {
        const newAccount: Omit<TradingAccount, "user_id" | "created_at" | "updated_at"> = {
          id: createId(),
          name: normalized.name,
          trader: normalized.trader,
          strategy: normalized.strategy,
          fundedAmount: normalized.fundedAmount,
          currentEquity: normalized.currentEquity,
          monthStartingEquity: normalized.fundedAmount,
          weekStartingEquity: normalized.fundedAmount,
          currentWeek: 1,
          currentWeekNote: normalized.currentWeekNote,
          weeklyNotes: {},
          completedWeeks: [],
          monthlyArchives: [],
          weeklyTarget: normalized.weeklyTarget,
          monthlyTarget: normalized.monthlyTarget,
          weeklyLossLimit: normalized.weeklyLossLimit,
          monthlyDrawdownLimit: normalized.monthlyDrawdownLimit,
          peakEquity: normalized.currentEquity,
          currency: normalized.currency,
          status: normalized.status,
          notes: normalized.notes,
          createdAt: now,
          updatedAt: now,
        };

        const saved = await createAccount(newAccount);
        setAccounts((current) => [saved, ...current]);
      }

      setFormValues(emptyForm);
      setEditingId(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save account");
    }
  }

  function handleEdit(account: TradingAccount) {
    setEditingId(account.id);
    setFormValues({
      name: account.name,
      trader: account.trader,
      strategy: account.strategy,
      fundedAmount: String(account.fundedAmount),
      currentEquity: String(account.currentEquity),
      weeklyTarget: String(account.weeklyTarget),
      monthlyTarget: String(account.monthlyTarget),
      weeklyLossLimit: String(account.weeklyLossLimit),
      monthlyDrawdownLimit: String(account.monthlyDrawdownLimit),
      currentWeekNote: account.currentWeekNote,
      currency: account.currency,
      status: account.status,
      notes: account.notes,
    });
    setFormError("");
    navigate("admin");
  }

  async function handleDelete(accountId: string) {
    const account = accounts.find((item) => item.id === accountId);
    if (!account) return;

    const shouldDelete = window.confirm(`Remove ${account.name}? This cannot be undone.`);
    if (!shouldDelete) return;

    try {
      await deleteAccount(accountId);
      setAccounts((current) => current.filter((item) => item.id !== accountId));
      if (editingId === accountId) {
        setEditingId(null);
        setFormValues(emptyForm);
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete account");
    }
  }

  async function handleFinishWeek(accountId: string) {
    const account = accounts.find((item) => item.id === accountId);
    if (!account) return;

    const isFinalWeek = account.currentWeek === 4;
    const weeklyPnl = getAccountWeeklyPnl(account);
    const shouldFinish = window.confirm(
      isFinalWeek
        ? `Finish Week 4 for ${account.name}?\n\nStart Equity: ${formatCurrency(account.weekStartingEquity)}\nEnd Equity: ${formatCurrency(account.currentEquity)}\nWeekly PnL: ${formatSignedCurrency(weeklyPnl.amount)} (${formatPercent(weeklyPnl.percent)})\nTarget: ${formatTargetPercent(account.weeklyTarget)}\n\nThis will archive the month and start a new month at the current equity.`
        : `Finish Week ${account.currentWeek} for ${account.name}?\n\nStart Equity: ${formatCurrency(account.weekStartingEquity)}\nEnd Equity: ${formatCurrency(account.currentEquity)}\nWeekly PnL: ${formatSignedCurrency(weeklyPnl.amount)} (${formatPercent(weeklyPnl.percent)})\nTarget: ${formatTargetPercent(account.weeklyTarget)}\n\nWeek ${account.currentWeek + 1} will start at the current equity.`,
    );
    if (!shouldFinish) return;

    const now = new Date().toISOString();

    const updatedAccounts = accounts.map((item) => {
      if (item.id !== accountId) return item;

      const weeklyPnl = getAccountWeeklyPnl(item);
      const completedWeek = {
        week: item.currentWeek,
        startingEquity: item.weekStartingEquity,
        endingEquity: item.currentEquity,
        pnlAmount: weeklyPnl.amount,
        pnlPercent: weeklyPnl.percent,
        targetPercent: item.weeklyTarget,
        note: item.currentWeekNote.trim(),
        closedAt: now,
      };
      const nextWeek = (item.currentWeek === 4 ? 1 : item.currentWeek + 1) as WeekNumber;
      const monthWeeks = [...item.completedWeeks.filter((week) => week.week !== item.currentWeek), completedWeek].sort(
        (a, b) => a.week - b.week,
      );
      const monthlyPnl = getAccountMonthlyPnl(item);
      const monthlyArchive: MonthlyArchive = {
        id: createId(),
        label: formatArchiveLabel(now),
        startingEquity: item.monthStartingEquity,
        endingEquity: item.currentEquity,
        pnlAmount: monthlyPnl.amount,
        pnlPercent: monthlyPnl.percent,
        weeklyTarget: item.weeklyTarget,
        monthlyTarget: item.monthlyTarget,
        weeks: monthWeeks,
        closedAt: now,
      };

      const newWeeklyNotes = { ...item.weeklyNotes };
      if (item.currentWeekNote.trim()) {
        newWeeklyNotes[item.currentWeek] = item.currentWeekNote.trim();
      }

      return {
        ...item,
        currentWeek: nextWeek,
        weekStartingEquity: item.currentEquity,
        monthStartingEquity: item.currentWeek === 4 ? item.currentEquity : item.monthStartingEquity,
        currentWeekNote: "",
        weeklyNotes: item.currentWeek === 4 ? {} : newWeeklyNotes,
        completedWeeks: item.currentWeek === 4 ? [] : monthWeeks,
        monthlyArchives: item.currentWeek === 4 ? [monthlyArchive, ...item.monthlyArchives].slice(0, 12) : item.monthlyArchives,
        updatedAt: now,
      };
    });

    const updatedAccount = updatedAccounts.find((a) => a.id === accountId);
    if (!updatedAccount) return;

    try {
      const saved = await updateAccount(updatedAccount);
      setAccounts((current) =>
        current.map((account) => (account.id === saved.id ? saved : account))
      );
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to finish week");
    }
  }

  async function handleImportJson(fileContent: string) {
    const result = importAccountsSnapshot(fileContent);
    if (typeof result === "string") {
      alert(result);
      return;
    }

    const newNames = new Set(result.map((a) => a.name.toLowerCase()));
    const existingAccounts = accounts.filter((a) => !newNames.has(a.name.toLowerCase()));
    const accountsToImport = result.filter((a) => !accounts.some((ea) => ea.name.toLowerCase() === a.name.toLowerCase()));

    setAccounts([...existingAccounts, ...result]);

    for (const account of accountsToImport) {
      try {
        const accountData = {
          ...account,
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        const saved = await createAccount(accountData);
        setAccounts((current) => current.map((a) => (a.id === accountData.id ? saved : a)));
      } catch (err) {
        console.error("Failed to import account:", account.name, err);
      }
    }
  }

  async function handleImportCsv(fileContent: string) {
    const result = parseCsvImport(fileContent);
    if (typeof result === "string") {
      alert(result);
      return;
    }

    const newNames = new Set(result.map((a) => a.name.toLowerCase()));
    const existingAccounts = accounts.filter((a) => !newNames.has(a.name.toLowerCase()));
    const accountsToImport = result.filter((a) => !accounts.some((ea) => ea.name.toLowerCase() === a.name.toLowerCase()));

    setAccounts([...existingAccounts, ...result]);

    for (const account of accountsToImport) {
      try {
        const accountData = {
          ...account,
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        const saved = await createAccount(accountData);
        setAccounts((current) => current.map((a) => (a.id === accountData.id ? saved : a)));
      } catch (err) {
        console.error("Failed to import account:", account.name, err);
      }
    }
  }

  function handleExportJson() {
    const snapshot = exportAccountsSnapshot(accounts);
    const blob = new Blob([snapshot], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `trading-accounts-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (!isAuthenticated) {
    return <AuthPage />;
  }

  if (authLoading || isLoading) {
    return (
      <div className="app-shell">
        <div className="loading-screen">
          <span className="material-symbols-outlined">sync</span>
          <p>Loading accounts...</p>
        </div>
      </div>
    );
  }

  if (apiError) {
    return (
      <div className="app-shell">
        <div className="loading-screen">
          <span className="material-symbols-outlined">error</span>
          <p>{apiError}</p>
          <button className="primary-button" onClick={() => window.location.reload()}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <TopNavigation onNavigate={navigate} onThemeToggle={() => setTheme((current) => (current === "dark" ? "light" : "dark"))} page={page} theme={theme} onLogout={logout} user={user} />

      <main className="main-layout">
        {page === "admin" ? (
          <AdminPage
            accounts={sortedAccounts}
            editingId={editingId}
            formError={formError}
            formValues={formValues}
            onCancelEdit={() => {
              setEditingId(null);
              setFormValues(emptyForm);
              setFormError("");
            }}
            onDelete={handleDelete}
            onEdit={handleEdit}
            onFinishWeek={handleFinishWeek}
            onFieldChange={handleFieldChange}
            onSubmit={handleSubmit}
          />
        ) : (
          <DashboardPage accounts={sortedAccounts} onCreateAccount={() => navigate("admin")} onImportJson={handleImportJson} onImportCsv={handleImportCsv} onExportJson={handleExportJson} />
        )}
      </main>
    </div>
  );
}

function normalizeEditedAccountWeekStart(account: TradingAccount, previousAccount: TradingAccount): TradingAccount {
  const isUnfinishedInitialWeek =
    previousAccount.currentWeek === 1 &&
    previousAccount.completedWeeks.length === 0 &&
    previousAccount.monthStartingEquity === previousAccount.fundedAmount;

  const updatedAccount = {
    ...account,
    peakEquity: Math.max(account.peakEquity, account.currentEquity),
  };

  if (!isUnfinishedInitialWeek) return updatedAccount;

  return {
    ...updatedAccount,
    monthStartingEquity: account.fundedAmount,
    weekStartingEquity: account.fundedAmount,
  };
}

function TopNavigation({
  onNavigate,
  onThemeToggle,
  page,
  theme,
  onLogout,
  user,
}: {
  onNavigate: (nextPage: Page) => void;
  onThemeToggle: () => void;
  page: Page;
  theme: Theme;
  onLogout: () => void;
  user: { name: string; email: string; role: string } | null;
}) {
  const nextThemeLabel = theme === "dark" ? "light" : "dark";

  return (
    <nav className="top-nav" aria-label="Primary navigation">
      <div className="nav-inner">
        <div className="nav-left">
          <div className="nav-tabs">
            <button className={page === "dashboard" ? "nav-tab active" : "nav-tab"} onClick={() => onNavigate("dashboard")}>
              Dashboard
            </button>
            <button className={page === "admin" ? "nav-tab active" : "nav-tab"} onClick={() => onNavigate("admin")}>
              Admin
            </button>
          </div>
        </div>

        <div className="nav-actions" aria-label="Account tools">
          <button className="icon-button theme-toggle" onClick={onThemeToggle} type="button" aria-label={`Switch to ${nextThemeLabel} mode`} title={`Switch to ${nextThemeLabel} mode`}>
            <span className="material-symbols-outlined">{theme === "dark" ? "light_mode" : "dark_mode"}</span>
          </button>
          {user && (
            <div className="user-info" title={user.email}>
              <span className="user-name">{user.name}</span>
              <span className="user-role">{user.role}</span>
            </div>
          )}
          <button className="icon-button nav-icon-button" onClick={onLogout} type="button" aria-label="Logout" title="Logout">
            <span className="material-symbols-outlined">logout</span>
          </button>
        </div>
      </div>
    </nav>
  );
}

type AdminPageProps = {
  accounts: TradingAccount[];
  editingId: string | null;
  formError: string;
  formValues: AccountFormValues;
  onCancelEdit: () => void;
  onDelete: (accountId: string) => void;
  onEdit: (account: TradingAccount) => void;
  onFinishWeek: (accountId: string) => void;
  onFieldChange: <K extends keyof AccountFormValues>(field: K, value: AccountFormValues[K]) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

function AdminPage({
  accounts,
  editingId,
  formError,
  formValues,
  onCancelEdit,
  onDelete,
  onEdit,
  onFinishWeek,
  onFieldChange,
  onSubmit,
}: AdminPageProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState<AccountStatus | "all">("all");
  const [filterTarget, setFilterTarget] = useState<TargetStatus | "all">("all");
  const [filterTrader, setFilterTrader] = useState("all");
  const [sortBy, setSortBy] = useState<AccountSort>("updated");
  const [groupByTrader, setGroupByTrader] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());

  const editingAccount = useMemo(() => accounts.find((a) => a.id === editingId) ?? null, [accounts, editingId]);

  const filter: AccountFilter = useMemo(
    () => ({
      status: filterStatus,
      targetStatus: filterTarget,
      trader: filterTrader,
      search: searchQuery,
    }),
    [filterStatus, filterTarget, filterTrader, searchQuery],
  );

  const visibleAccounts = useMemo(() => sortAccounts(filterAccounts(accounts, filter), sortBy), [accounts, filter, sortBy]);

  const uniqueTraders = useMemo(() => getUniqueTraders(accounts), [accounts]);

  const groupedAccounts = useMemo(() => {
    if (!groupByTrader) return null;
    return groupAccountsByTrader(visibleAccounts);
  }, [groupByTrader, visibleAccounts]);

  function toggleGroup(trader: string) {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(trader)) {
        next.delete(trader);
      } else {
        next.add(trader);
      }
      return next;
    });
  }

  const weekTimeline = editingAccount ? getWeekTimelineState(editingAccount) : [];

  return (
    <section className="admin-page" aria-labelledby="admin-title">
      <header className="page-header admin-page-header">
        <h1 id="admin-title">Account Administration</h1>
        <p>Create and manage funded trading accounts, adjust equity balances, and monitor strategy allocations.</p>
      </header>

      <section className="admin-form-column" aria-labelledby="account-form-title">
        <div className="obsidian-card form-panel">
          <h2 className="card-title" id="account-form-title">
            <span className="material-symbols-outlined">{editingId ? "edit_square" : "add_circle"}</span>
            {editingId ? "Update Account" : "Create New Account"}
          </h2>

          <form className="account-form" onSubmit={onSubmit}>
          <label className="field">
            <span>Account Name <strong>*</strong></span>
            <input
              autoComplete="off"
              onChange={(event) => onFieldChange("name", event.target.value)}
              placeholder="e.g. Alpha Quant Fund A"
              value={formValues.name}
            />
          </label>

          <label className="field">
            <span>Trader / Owner</span>
              <input
                autoComplete="off"
                onChange={(event) => onFieldChange("trader", event.target.value)}
              placeholder="Select or type..."
                value={formValues.trader}
              />
            </label>

          <label className="field">
            <span>Strategy</span>
            <input
              autoComplete="off"
              onChange={(event) => onFieldChange("strategy", event.target.value)}
              placeholder="Momentum / Trend"
              value={formValues.strategy}
            />
          </label>

          <div className="form-row amount-row">
            <label className="field">
              <span>Funded Amount (USD) <strong>*</strong></span>
              <div className="money-input">
                <span>$</span>
                <input
                  inputMode="decimal"
                  min="0"
                  onChange={(event) => onFieldChange("fundedAmount", event.target.value)}
                  placeholder="100000"
                  type="number"
                  value={formValues.fundedAmount}
                />
              </div>
            </label>

            <label className="field">
              <span>Current Equity (USD)</span>
              <div className="money-input">
                <span>$</span>
                <input
                  inputMode="decimal"
                  min="0"
                  onChange={(event) => onFieldChange("currentEquity", event.target.value)}
                  placeholder="100000"
                  type="number"
                  value={formValues.currentEquity}
                />
              </div>
            </label>
          </div>

          <div className="form-row target-row">
            <label className="field">
              <span>Weekly Target (%)</span>
              <div className="percent-input">
                <input
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  onChange={(event) => onFieldChange("weeklyTarget", event.target.value)}
                  placeholder="1.25"
                  type="number"
                  value={formValues.weeklyTarget}
                />
                <span>%</span>
              </div>
            </label>

            <label className="field">
              <span>Monthly Target (%)</span>
              <div className="percent-input">
                <input
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  onChange={(event) => onFieldChange("monthlyTarget", event.target.value)}
                  placeholder="5"
                  type="number"
                  value={formValues.monthlyTarget}
                />
                <span>%</span>
              </div>
            </label>
          </div>

          <div className="form-row risk-row">
            <label className="field">
              <span>Max Weekly Loss (%)</span>
              <div className="percent-input">
                <input
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  onChange={(event) => onFieldChange("weeklyLossLimit", event.target.value)}
                  placeholder="2"
                  type="number"
                  value={formValues.weeklyLossLimit}
                />
                <span>%</span>
              </div>
            </label>

            <label className="field">
              <span>Max Monthly Drawdown (%)</span>
              <div className="percent-input">
                <input
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  onChange={(event) => onFieldChange("monthlyDrawdownLimit", event.target.value)}
                  placeholder="6"
                  type="number"
                  value={formValues.monthlyDrawdownLimit}
                />
                <span>%</span>
              </div>
            </label>
          </div>

          <div className="status-field">
            <span>Status</span>
            <div className="radio-group">
              {(["active", "paused", "closed"] as AccountStatus[]).map((status) => (
                <label key={status} className="radio-option">
                  <input
                    checked={formValues.status === status}
                    name="status"
                    onChange={() => onFieldChange("status", status)}
                    type="radio"
                    value={status}
                  />
                  <span>{capitalize(status)}</span>
                </label>
              ))}
            </div>
          </div>

          <label className="field">
            <span>Notes</span>
            <textarea
              onChange={(event) => onFieldChange("notes", event.target.value)}
              placeholder="Internal notes..."
              rows={3}
              value={formValues.notes}
            />
          </label>

          <label className="field">
            <span>Current Week Note</span>
            <textarea
              onChange={(event) => onFieldChange("currentWeekNote", event.target.value)}
              placeholder="What happened this week?"
              rows={3}
              value={formValues.currentWeekNote}
            />
          </label>

          {editingId && weekTimeline.length > 0 && (
            <div className="field">
              <span>Month Progress</span>
              <div className="week-timeline">
                {weekTimeline.map(({ week, status }) => (
                  <div key={week} className={`week-segment ${status}`} title={`Week ${week}`} />
                ))}
              </div>
            </div>
          )}

          {formError ? <p className="form-error">{formError}</p> : null}

          <div className="form-actions">
            <button className="primary-button" type="submit">
              {editingId ? "Save Changes" : "Create Account"}
            </button>
            <button className="secondary-button" onClick={onCancelEdit} type="button">
              Cancel
            </button>
          </div>
        </form>
      </div>
      </section>

      <section className="admin-list-column" aria-labelledby="managed-accounts-title">
        <div className="obsidian-card account-list-panel">
          <div className="list-toolbar">
            <h2 className="card-title" id="managed-accounts-title">
              <span className="material-symbols-outlined">list</span>
              Managed Accounts
            </h2>
            <label className="search-field" aria-label="Search accounts">
              <span className="material-symbols-outlined">search</span>
              <input
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search accounts..."
                type="search"
                value={searchQuery}
              />
            </label>
          </div>

          <div className="filter-bar">
            <select className="filter-chip" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value as AccountStatus | "all")}>
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="paused">Paused</option>
              <option value="closed">Closed</option>
            </select>
            <select className="filter-chip" value={filterTarget} onChange={(e) => setFilterTarget(e.target.value as TargetStatus | "all")}>
              <option value="all">All Targets</option>
              <option value="reached">Reached</option>
              <option value="not-reached">Not Reached</option>
              <option value="not-set">No Target</option>
            </select>
            <select className="filter-chip" value={filterTrader} onChange={(e) => setFilterTrader(e.target.value)}>
              <option value="all">All Traders</option>
              {uniqueTraders.map((trader) => (
                <option key={trader} value={trader}>{trader}</option>
              ))}
            </select>
            <select className="filter-chip" value={sortBy} onChange={(e) => setSortBy(e.target.value as AccountSort)}>
              <option value="updated">Last Updated</option>
              <option value="name">Name A-Z</option>
              <option value="pnl-high">PnL High-Low</option>
              <option value="pnl-low">PnL Low-High</option>
              <option value="equity-high">Equity High-Low</option>
            </select>
            <button
              className={`filter-chip group-toggle ${groupByTrader ? "active" : ""}`}
              onClick={() => setGroupByTrader((v) => !v)}
              type="button"
            >
              <span className="material-symbols-outlined">group</span>
              Group by Trader
            </button>
          </div>

        {accounts.length === 0 ? (
          <EmptyState
            actionLabel="Create the first account"
            message="No accounts yet. Add a funded account to start tracking PnL."
          />
        ) : visibleAccounts.length === 0 ? (
          <EmptyState
            actionLabel="Clear search"
            message="No accounts match your search. Try another account, trader, strategy, or status."
            onAction={() => {
              setSearchQuery("");
              setFilterStatus("all");
              setFilterTarget("all");
              setFilterTrader("all");
            }}
          />
        ) : (
          <div className="table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Trader</th>
                  <th>Strategy</th>
                  <th>Week</th>
                  <th>Funded</th>
                  <th>Equity</th>
                  <th>Week Start</th>
                  <th>Weekly Target</th>
                  <th>Monthly Target</th>
                  <th>Drawdown</th>
                  <th>Risk</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {groupByTrader && groupedAccounts
                  ? Array.from(groupedAccounts.entries()).map(([trader, groupAccounts]) => {
                      const isCollapsed = collapsedGroups.has(trader);
                      const groupPnl = getTraderGroupPnl(groupAccounts);
                      return (
                        <Fragment key={trader}>
                          <tr className="group-header-row" onClick={() => toggleGroup(trader)}>
                            <td colSpan={13}>
                              <div className="group-header-content">
                                <span className="material-symbols-outlined">
                                  {isCollapsed ? "expand_more" : "expand_less"}
                                </span>
                                <strong>{trader}</strong>
                                <span className="group-count">{groupAccounts.length} account{groupAccounts.length !== 1 ? "s" : ""}</span>
                                <span className={`money ${groupPnl.tone}`}>
                                  {formatSignedCurrency(groupPnl.amount)} ({formatPercent(groupPnl.percent)})
                                </span>
                              </div>
                            </td>
                          </tr>
                          {!isCollapsed && groupAccounts.map((account) => (
                            <AdminTableRow key={account.id} account={account} onEdit={onEdit} onFinishWeek={onFinishWeek} onDelete={onDelete} />
                          ))}
                        </Fragment>
                      );
                    })
                  : visibleAccounts.map((account) => (
                      <AdminTableRow key={account.id} account={account} onEdit={onEdit} onFinishWeek={onFinishWeek} onDelete={onDelete} />
                    ))}
              </tbody>
            </table>
          </div>
        )}

          <div className="table-footer">
            <span>Showing {visibleAccounts.length} of {accounts.length} accounts</span>
            <div className="pagination-buttons" aria-hidden="true">
              <button disabled type="button"><span className="material-symbols-outlined">chevron_left</span></button>
              <button disabled type="button"><span className="material-symbols-outlined">chevron_right</span></button>
            </div>
          </div>
      </div>
      </section>
    </section>
  );
}

function AdminTableRow({
  account,
  onEdit,
  onFinishWeek,
  onDelete,
}: {
  account: TradingAccount;
  onEdit: (account: TradingAccount) => void;
  onFinishWeek: (accountId: string) => void;
  onDelete: (accountId: string) => void;
}) {
  const pnl = getAccountPnl(account);
  const weeklyPnl = getAccountWeeklyPnl(account);
  const monthlyPnl = getAccountMonthlyPnl(account);
  const badges = getAccountBadges(account);
  const timeline = getWeekTimelineState(account);
  const hasNotes = account.currentWeekNote.trim() || Object.values(account.weeklyNotes).some((n) => n?.trim());

  return (
    <tr>
      <td>
        <div className="account-cell">
          <strong>{account.name}</strong>
          {badges.length > 0 && (
            <div className="badge-row">
              {badges.map((badge) => (
                <span key={badge} className={`badge ${getBadgeTone(badge)}`}>
                  {formatBadgeLabel(badge)}
                </span>
              ))}
            </div>
          )}
        </div>
      </td>
      <td className="muted-cell">{account.trader || "Unassigned"}</td>
      <td>
        <span className="strategy-chip">{account.strategy || "Not set"}</span>
      </td>
      <td>
        <div className="week-dots">
          {timeline.map(({ week, status }) => (
            <span key={week} className={`week-dot ${status}`} title={`Week ${week}`} />
          ))}
        </div>
      </td>
      <td className="number-cell">{formatCurrency(account.fundedAmount)}</td>
      <td className={`number-cell ${pnl.tone}`}>{formatCurrency(account.currentEquity)}</td>
      <td className={`number-cell ${weeklyPnl.tone}`}>{formatCurrency(account.weekStartingEquity)}</td>
      <td className="number-cell">
        {formatTargetPercent(account.weeklyTarget)}
        {account.weeklyTarget > 0 && (
          <div className={`gap-chip ${getTargetGapTone(weeklyPnl.percent, account.weeklyTarget)}`}>
            {formatTargetGap(weeklyPnl.percent, account.weeklyTarget)}
          </div>
        )}
      </td>
      <td className="number-cell">
        {formatTargetPercent(account.monthlyTarget)}
        {account.monthlyTarget > 0 && (
          <div className={`gap-chip ${getTargetGapTone(monthlyPnl.percent, account.monthlyTarget)}`}>
            {formatTargetGap(monthlyPnl.percent, account.monthlyTarget)}
          </div>
        )}
      </td>
      <td className="number-cell">{getDrawdownFromPeak(account).toFixed(2)}%</td>
      <td>
        <RiskStatusBadge account={account} />
      </td>
      <td>
        <StatusPill status={account.status} />
      </td>
      <td>
        <div className="table-actions">
          <button className="icon-table-button" onClick={() => onEdit(account)} type="button" aria-label={`Edit ${account.name}`}>
            <span className="material-symbols-outlined">edit</span>
          </button>
          <button className="icon-table-button" onClick={() => onFinishWeek(account.id)} type="button" aria-label={`Finish Week ${account.currentWeek} for ${account.name}`}>
            <span className="material-symbols-outlined">event_available</span>
          </button>
          <button className="icon-table-button danger" onClick={() => onDelete(account.id)} type="button" aria-label={`Remove ${account.name}`}>
            <span className="material-symbols-outlined">delete</span>
          </button>
        </div>
      </td>
    </tr>
  );
}

function RiskStatusBadge({ account }: { account: TradingAccount }) {
  const status = getRiskStatus(account);
  return <span className={`risk-status-badge ${status}`}>{formatRiskStatus(status)}</span>;
}

type DashboardPageProps = {
  accounts: TradingAccount[];
  onCreateAccount: () => void;
  onImportJson: (fileContent: string) => void;
  onImportCsv: (fileContent: string) => void;
  onExportJson: () => void;
};

function DashboardPage({ accounts, onCreateAccount, onImportJson, onImportCsv, onExportJson }: DashboardPageProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [amountsVisible, setAmountsVisible] = useState(true);
  const [filterStatus, setFilterStatus] = useState<AccountStatus | "all">("all");
  const [filterTarget, setFilterTarget] = useState<TargetStatus | "all">("all");
  const [filterTrader, setFilterTrader] = useState("all");
  const [sortBy, setSortBy] = useState<AccountSort>("updated");
  const [groupByTrader, setGroupByTrader] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [archiveMonth, setArchiveMonth] = useState("");
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const isViewingArchive = archiveMonth !== "";

  const archiveOptions = useMemo(() => {
    const labels = new Set<string>();
    for (const account of accounts) {
      for (const archive of account.monthlyArchives) {
        labels.add(archive.label);
      }
    }
    return Array.from(labels).sort().reverse();
  }, [accounts]);

  const uniqueTraders = useMemo(() => getUniqueTraders(accounts), [accounts]);

  const filter: AccountFilter = useMemo(
    () => ({ status: filterStatus, targetStatus: filterTarget, trader: filterTrader, search: searchQuery }),
    [filterStatus, filterTarget, filterTrader, searchQuery],
  );

  const filteredAccounts = useMemo(
    () => sortAccounts(filterAccounts(accounts, filter), sortBy),
    [accounts, filter, sortBy],
  );

  const viewAccounts = useMemo(() => {
    if (!isViewingArchive) return filteredAccounts;
    return filteredAccounts.filter((account) =>
      account.monthlyArchives.some((archive) => archive.label === archiveMonth),
    );
  }, [filteredAccounts, archiveMonth, isViewingArchive]);

  const summary = useMemo(() => {
    if (!isViewingArchive) return getPortfolioSummary(accounts);
    let totalFunded = 0;
    let totalEquity = 0;
    let activeCount = 0;
    let bestAccount: TradingAccount | null = null;
    let bestPnlPercent = -Infinity;
    for (const account of accounts) {
      const archive = account.monthlyArchives.find((a) => a.label === archiveMonth);
      if (!archive) continue;
      totalFunded += archive.startingEquity;
      totalEquity += archive.endingEquity;
      activeCount++;
      if (archive.pnlPercent > bestPnlPercent) {
        bestPnlPercent = archive.pnlPercent;
        bestAccount = account;
      }
    }
    const totalPnl = totalEquity - totalFunded;
    const totalPnlPercent = totalFunded > 0 ? (totalPnl / totalFunded) * 100 : 0;
    return { totalFunded, totalEquity, totalPnl, totalPnlPercent, activeCount, bestAccount };
  }, [accounts, archiveMonth, isViewingArchive]);

  const weeklySummary = useMemo(() => {
    if (!isViewingArchive) return getPortfolioTargetSummary(accounts, "weekly");
    let totalStartingEquity = 0;
    let totalPnl = 0;
    let totalWeeklyTargetAmount = 0;
    for (const account of accounts) {
      const archive = account.monthlyArchives.find((a) => a.label === archiveMonth);
      if (!archive) continue;
      totalStartingEquity += archive.startingEquity;
      totalPnl += archive.pnlAmount;
      totalWeeklyTargetAmount += archive.startingEquity * (archive.weeklyTarget / 100);
    }
    const totalPnlPercent = totalStartingEquity > 0 ? (totalPnl / totalStartingEquity) * 100 : 0;
    const totalTargetPercent = totalStartingEquity > 0 ? (totalWeeklyTargetAmount / totalStartingEquity) * 100 : 0;
    const targetProgressPercent = totalTargetPercent > 0 ? (totalPnlPercent / totalTargetPercent) * 100 : 0;
    return {
      totalStartingEquity,
      totalTargetAmount: totalWeeklyTargetAmount,
      totalTargetPercent,
      totalPnl,
      totalPnlPercent,
      targetProgressPercent,
      targetStatus: getTargetStatus(totalPnlPercent, totalTargetPercent),
    };
  }, [accounts, archiveMonth, isViewingArchive]);

  const monthlySummary = useMemo(() => {
    if (!isViewingArchive) return getPortfolioTargetSummary(accounts, "monthly");
    let totalStartingEquity = 0;
    let totalPnl = 0;
    let totalMonthlyTargetAmount = 0;
    for (const account of accounts) {
      const archive = account.monthlyArchives.find((a) => a.label === archiveMonth);
      if (!archive) continue;
      totalStartingEquity += archive.startingEquity;
      totalPnl += archive.pnlAmount;
      totalMonthlyTargetAmount += archive.startingEquity * (archive.monthlyTarget / 100);
    }
    const totalPnlPercent = totalStartingEquity > 0 ? (totalPnl / totalStartingEquity) * 100 : 0;
    const totalTargetPercent = totalStartingEquity > 0 ? (totalMonthlyTargetAmount / totalStartingEquity) * 100 : 0;
    const targetProgressPercent = totalTargetPercent > 0 ? (totalPnlPercent / totalTargetPercent) * 100 : 0;
    return {
      totalStartingEquity,
      totalTargetAmount: totalMonthlyTargetAmount,
      totalTargetPercent,
      totalPnl,
      totalPnlPercent,
      targetProgressPercent,
      targetStatus: getTargetStatus(totalPnlPercent, totalTargetPercent),
    };
  }, [accounts, archiveMonth, isViewingArchive]);

  const portfolioTone = getTone(summary.totalPnl);
  const weeklyTargetTone = getTargetTone(weeklySummary.targetStatus);
  const monthlyTargetTone = getTargetTone(monthlySummary.targetStatus);
  const bestAccountPnl = summary.bestAccount ? getAccountPnl(summary.bestAccount) : null;

  const groupedAccounts = useMemo(() => {
    if (!groupByTrader) return null;
    return groupAccountsByTrader(viewAccounts);
  }, [groupByTrader, viewAccounts]);

  function toggleGroup(trader: string) {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(trader)) {
        next.delete(trader);
      } else {
        next.add(trader);
      }
      return next;
    });
  }

  function handleJsonFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onImportJson(reader.result);
      }
    };
    reader.readAsText(file);
    event.target.value = "";
  }

  function handleCsvFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onImportCsv(reader.result);
      }
    };
    reader.readAsText(file);
    event.target.value = "";
  }

  const columnCount = amountsVisible ? 19 : 15;

  return (
    <section className="dashboard" aria-labelledby="dashboard-title">
      <header className="dashboard-header">
        <div>
          <h1 id="dashboard-title">Portfolio Summary</h1>
          <p>{isViewingArchive ? `Viewing archive: ${archiveMonth}` : "Real-time overview of all active trading accounts."}</p>
        </div>
        <div className="dashboard-actions">
          <select
            className="filter-chip archive-select"
            value={archiveMonth}
            onChange={(e) => setArchiveMonth(e.target.value)}
          >
            <option value="">Current Month</option>
            {archiveOptions.map((label) => (
              <option key={label} value={label}>{label}</option>
            ))}
          </select>
          <button
            className="dashboard-secondary-button eye-toggle-button"
            onClick={() => setAmountsVisible((visible) => !visible)}
            type="button"
            aria-label={amountsVisible ? "Hide dollar amounts" : "Show dollar amounts"}
          >
            <span className="material-symbols-outlined">{amountsVisible ? "visibility" : "visibility_off"}</span>
            {amountsVisible ? "Hide Amounts" : "Show Amounts"}
          </button>
          <button className="dashboard-secondary-button" onClick={() => jsonInputRef.current?.click()} type="button">
            <span className="material-symbols-outlined">upload</span>
            Import JSON
          </button>
          <input ref={jsonInputRef} accept=".json" style={{ display: "none" }} type="file" onChange={handleJsonFileChange} />
          <button className="dashboard-secondary-button" onClick={() => csvInputRef.current?.click()} type="button">
            <span className="material-symbols-outlined">table_chart</span>
            Import CSV
          </button>
          <input ref={csvInputRef} accept=".csv" style={{ display: "none" }} type="file" onChange={handleCsvFileChange} />
          <button className="dashboard-secondary-button" onClick={onExportJson} type="button" disabled={accounts.length === 0}>
            <span className="material-symbols-outlined">download</span>
            Export JSON
          </button>
          <button className="dashboard-secondary-button" onClick={() => exportAccountsCsv(accounts)} type="button" disabled={accounts.length === 0}>
            <span className="material-symbols-outlined">table_chart</span>
            Export CSV
          </button>
          {!isViewingArchive && (
            <button className="dashboard-primary-button" onClick={onCreateAccount} type="button">
              <span className="material-symbols-outlined">add</span>
              New Account
            </button>
          )}
        </div>
      </header>

      {accounts.length === 0 ? (
        <EmptyState
          actionLabel="Go to Admin"
          message="No accounts exist yet. Create an account on the Admin page to populate the dashboard."
          onAction={onCreateAccount}
        />
      ) : (
        <>
          <div className="kpi-grid">
            <MetricCard
              detail="Allocated capital"
              icon="account_balance"
              label="Total Funded"
              value={amountsVisible ? formatCurrency(summary.totalFunded) : "••••"}
            />
            <MetricCard
              detail="Manual equity balance"
              icon="trending_up"
              label="Current Equity"
              value={amountsVisible ? formatCurrency(summary.totalEquity) : "••••"}
            />
            <MetricCard
              detail={amountsVisible ? formatPercent(summary.totalPnlPercent) : "Dollar amount hidden"}
              icon="monitoring"
              label="Total PnL"
              tone={portfolioTone}
              value={amountsVisible ? formatSignedCurrency(summary.totalPnl) : formatPercent(summary.totalPnlPercent)}
            />
            <MetricCard
              detail={`Current PnL: ${formatPercent(weeklySummary.totalPnlPercent)}`}
              icon="flag"
              label="Weekly Target"
              tone={weeklyTargetTone}
              value={formatTargetPercent(weeklySummary.totalTargetPercent)}
              progressPercent={weeklySummary.targetProgressPercent}
              progressLabel={formatTargetGap(weeklySummary.totalPnlPercent, weeklySummary.totalTargetPercent)}
              progressTone={getTargetGapTone(weeklySummary.totalPnlPercent, weeklySummary.totalTargetPercent)}
            />
            <MetricCard
              detail={`Current PnL: ${formatPercent(monthlySummary.totalPnlPercent)}`}
              icon={monthlySummary.targetStatus === "reached" ? "task_alt" : "flag"}
              label="Monthly Target"
              tone={monthlyTargetTone}
              value={formatTargetPercent(monthlySummary.totalTargetPercent)}
              progressPercent={monthlySummary.targetProgressPercent}
              progressLabel={formatTargetGap(monthlySummary.totalPnlPercent, monthlySummary.totalTargetPercent)}
              progressTone={getTargetGapTone(monthlySummary.totalPnlPercent, monthlySummary.totalTargetPercent)}
            />
            <MetricCard
              detail={bestAccountPnl ? formatPercent(bestAccountPnl.percent) : "No performance yet"}
              icon="emoji_events"
              label="Top Performer"
              tone={bestAccountPnl?.tone}
              value={summary.bestAccount ? summary.bestAccount.name : "None"}
            />
          </div>

          <div className="dashboard-table-card">
            <div className="dashboard-table-toolbar">
              <h2>Account Performance</h2>
              <label className="dashboard-search" aria-label="Search account performance">
                <span className="material-symbols-outlined">search</span>
                <input
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search accounts..."
                  type="search"
                  value={searchQuery}
                />
              </label>
            </div>

            <div className="filter-bar">
              <select className="filter-chip" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value as AccountStatus | "all")}>
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="paused">Paused</option>
                <option value="closed">Closed</option>
              </select>
              <select className="filter-chip" value={filterTarget} onChange={(e) => setFilterTarget(e.target.value as TargetStatus | "all")}>
                <option value="all">All Targets</option>
                <option value="reached">Reached</option>
                <option value="not-reached">Not Reached</option>
                <option value="not-set">No Target</option>
              </select>
              <select className="filter-chip" value={filterTrader} onChange={(e) => setFilterTrader(e.target.value)}>
                <option value="all">All Traders</option>
                {uniqueTraders.map((trader) => (
                  <option key={trader} value={trader}>{trader}</option>
                ))}
              </select>
              <select className="filter-chip" value={sortBy} onChange={(e) => setSortBy(e.target.value as AccountSort)}>
                <option value="updated">Last Updated</option>
                <option value="name">Name</option>
                <option value="pnl-high">PnL High-Low</option>
                <option value="pnl-low">PnL Low-High</option>
                <option value="equity-high">Equity High-Low</option>
              </select>
              <button
                className={`filter-chip group-toggle ${groupByTrader ? "active" : ""}`}
                onClick={() => setGroupByTrader((prev) => !prev)}
                type="button"
              >
                <span className="material-symbols-outlined">group</span>
                Group by Trader
              </button>
            </div>

            <div className="table-wrap dashboard-table">
              <table>
                <thead>
                  <tr>
                    <th>Account</th>
                    <th>Trader</th>
                    <th>Strategy</th>
                    <th className="text-center">Week Timeline</th>
                    <th className="text-center">Completed</th>
                    {amountsVisible ? <th className="text-right">Funded Amount</th> : null}
                    {amountsVisible ? <th className="text-right">Current Equity</th> : null}
                    {amountsVisible ? <th className="text-right">Week Start</th> : null}
                    <th className="text-right">Weekly Target %</th>
                    <th className="text-right">Weekly PnL %</th>
                    <th className="text-center">Weekly Status</th>
                    <th className="text-right">Monthly Target %</th>
                    <th className="text-right">Monthly PnL %</th>
                    <th className="text-center">Monthly Status</th>
                    <th className="text-right">Drawdown %</th>
                    <th className="text-center">Risk Status</th>
                    {amountsVisible ? <th className="text-right">PnL ($)</th> : null}
                    <th className="text-center">Account Status</th>
                    <th className="text-right">Last Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {groupByTrader && groupedAccounts
                    ? Array.from(groupedAccounts.entries()).map(([trader, traderAccounts]) => (
                        <Fragment key={trader}>
                          <TraderGroupHeader
                            trader={trader}
                            accounts={traderAccounts}
                            isCollapsed={collapsedGroups.has(trader)}
                            onToggle={() => toggleGroup(trader)}
                            colSpan={columnCount}
                          />
                          {collapsedGroups.has(trader)
                            ? null
                            : traderAccounts.map((account) => (
                                <DashboardRow
                                  key={account.id}
                                  account={account}
                                  amountsVisible={amountsVisible}
                                />
                              ))}
                        </Fragment>
                      ))
                    : viewAccounts.map((account) => (
                        <DashboardRow
                          key={account.id}
                          account={account}
                          amountsVisible={amountsVisible}
                        />
                      ))}
                </tbody>
              </table>
            </div>

            {viewAccounts.length === 0 ? (
              <EmptyState
                actionLabel="Clear filters"
                message="No accounts match your filters. Try adjusting the status, target, or trader filter."
                onAction={() => { setSearchQuery(""); setFilterStatus("all"); setFilterTarget("all"); setFilterTrader("all"); }}
              />
            ) : null}

            <div className="dashboard-table-footer">
              <span>Showing {viewAccounts.length} of {accounts.length} accounts</span>
              <div className="dashboard-pagination" aria-hidden="true">
                <button disabled type="button"><span className="material-symbols-outlined">chevron_left</span></button>
                <span>Page 1 of 1</span>
                <button disabled type="button"><span className="material-symbols-outlined">chevron_right</span></button>
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

function MetricCard({
  detail,
  icon,
  label,
  tone = "neutral",
  value,
  progressPercent,
  progressLabel,
  progressTone,
}: {
  detail?: string;
  icon: string;
  label: string;
  tone?: string;
  value: string;
  progressPercent?: number;
  progressLabel?: string;
  progressTone?: string;
}) {
  return (
    <article className="metric-card">
      <div className="metric-card-topline">
        <span>{label}</span>
        <span className={`material-symbols-outlined ${tone}`}>{icon}</span>
      </div>
      <strong className={tone}>{value}</strong>
      {detail ? <small className={tone}>{detail}</small> : null}
      {progressPercent !== undefined ? (
        <div className="target-progress">
          <div
            className={`target-progress-fill ${progressTone === "positive" ? "positive" : progressTone === "negative" ? "negative" : "neutral"}`}
            style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
          />
        </div>
      ) : null}
      {progressLabel ? <small className={`progress-label ${progressTone || "neutral"}`}>{progressLabel}</small> : null}
    </article>
  );
}

function DashboardRow({ account, amountsVisible }: { account: TradingAccount; amountsVisible: boolean }) {
  const pnl = getAccountPnl(account);
  const weeklyPnl = getAccountWeeklyPnl(account);
  const monthlyPnl = getAccountMonthlyPnl(account);
  const weeklyTargetStatus = getAccountTargetStatus(account, "weekly");
  const monthlyTargetStatus = getAccountTargetStatus(account, "monthly");
  const badges = getAccountBadges(account);
  const weekTimeline = getWeekTimelineState(account);
  const drawdown = getDrawdownFromPeak(account);
  const riskStatus = getRiskStatus(account);
  const weeklyTarget = getAccountTarget(account, "weekly");
  const monthlyTarget = getAccountTarget(account, "monthly");

  return (
    <tr>
      <td data-label="Account">
        <strong>{account.name}</strong>
        {badges.length > 0 ? (
          <div className="badge-row">
            {badges.map((badge) => (
              <span key={badge} className={`badge ${getBadgeTone(badge)}`}>
                {formatBadgeLabel(badge)}
              </span>
            ))}
          </div>
        ) : null}
      </td>
      <td data-label="Trader">{account.trader || "Unassigned"}</td>
      <td data-label="Strategy"><span className="strategy-chip dashboard-strategy-chip">{account.strategy || "Not set"}</span></td>
      <td className="center-cell" data-label="Week Timeline">
        <div className="week-dots">
          {weekTimeline.map(({ week, status }) => (
            <span key={week} className={`week-dot ${status}`} title={`Week ${week}`} />
          ))}
        </div>
      </td>
      <td className="center-cell" data-label="Completed"><span className="week-chip muted-week-chip">{account.completedWeeks.length}/4</span></td>
      {amountsVisible ? <td className="number-cell" data-label="Funded Amount">{formatCurrency(account.fundedAmount)}</td> : null}
      {amountsVisible ? <td className="number-cell" data-label="Current Equity">{formatCurrency(account.currentEquity)}</td> : null}
      {amountsVisible ? <td className="number-cell" data-label="Week Start">{formatCurrency(account.weekStartingEquity)}</td> : null}
      <td className="number-cell" data-label="Weekly Target %">
        <div>
          <span>{formatTargetPercent(weeklyTarget)}</span>
          <span className={`gap-chip ${getTargetGapTone(weeklyPnl.percent, weeklyTarget)}`}>
            {formatTargetGap(weeklyPnl.percent, weeklyTarget)}
          </span>
        </div>
      </td>
      <td className="number-cell" data-label="Weekly PnL %"><span className={`money ${weeklyPnl.tone}`}>{formatPercent(weeklyPnl.percent)}</span></td>
      <td className="center-cell" data-label="Weekly Status"><TargetStatusBadge status={weeklyTargetStatus} /></td>
      <td className="number-cell" data-label="Monthly Target %">
        <div>
          <span>{formatTargetPercent(monthlyTarget)}</span>
          <span className={`gap-chip ${getTargetGapTone(monthlyPnl.percent, monthlyTarget)}`}>
            {formatTargetGap(monthlyPnl.percent, monthlyTarget)}
          </span>
        </div>
      </td>
      <td className="number-cell" data-label="Monthly PnL %"><span className={`money ${monthlyPnl.tone}`}>{formatPercent(monthlyPnl.percent)}</span></td>
      <td className="center-cell" data-label="Monthly Status"><TargetStatusBadge status={monthlyTargetStatus} /></td>
      <td className="number-cell" data-label="Drawdown %">{drawdown.toFixed(2)}%</td>
      <td className="center-cell" data-label="Risk Status"><span className={`risk-status-badge ${riskStatus}`}>{formatRiskStatus(riskStatus)}</span></td>
      {amountsVisible ? (
        <td className="number-cell" data-label="PnL ($)">
          <span className={`money ${pnl.tone}`}>{formatSignedCurrency(pnl.amount)}</span>
        </td>
      ) : null}
      <td className="center-cell" data-label="Account Status"><DashboardStatusBadge status={account.status} /></td>
      <td className="number-cell updated-cell" data-label="Last Updated">{formatRelativeUpdate(account.updatedAt)}</td>
    </tr>
  );
}

function TraderGroupHeader({ trader, accounts, isCollapsed, onToggle, colSpan }: { trader: string; accounts: TradingAccount[]; isCollapsed: boolean; onToggle: () => void; colSpan: number }) {
  const pnl = getTraderGroupPnl(accounts);
  return (
    <tr className="group-header-row" onClick={onToggle}>
      <td colSpan={colSpan}>
        <div className="group-header-content">
          <span className="material-symbols-outlined">{isCollapsed ? "expand_more" : "expand_less"}</span>
          <strong>{trader}</strong>
          <span className="group-count">{accounts.length} account{accounts.length !== 1 ? "s" : ""}</span>
          <span className={`money ${pnl.tone}`}>{formatSignedCurrency(pnl.amount)} ({formatPercent(pnl.percent)})</span>
        </div>
      </td>
    </tr>
  );
}

function EmptyState({ actionLabel, message, onAction }: { actionLabel: string; message: string; onAction?: () => void }) {
  return (
    <div className="empty-state">
      <strong>No data yet</strong>
      <p>{message}</p>
      {onAction ? (
        <button className="primary-button" onClick={onAction} type="button">
          {actionLabel}
        </button>
      ) : (
        <span>{actionLabel}</span>
      )}
    </div>
  );
}

function PnlValue({ amount, percent }: { amount: number; percent: number }) {
  const tone = getTone(amount);

  return (
    <div className="pnl-value">
      <span className={`money ${tone}`}>{formatSignedCurrency(amount)}</span>
      <small>{formatPercent(percent)}</small>
    </div>
  );
}

function StatusPill({ status }: { status: AccountStatus }) {
  return (
    <span className={`status-pill ${status}`}>
      <span className="status-dot" />
      {status}
    </span>
  );
}

function DashboardStatusBadge({ status }: { status: AccountStatus }) {
  return <span className={`dashboard-status-badge ${status}`}>{capitalize(status)}</span>;
}

function TargetStatusBadge({ status }: { status: TargetStatus }) {
  return <span className={`target-status-badge ${status}`}>{formatTargetStatus(status)}</span>;
}

function getTargetTone(status: TargetStatus) {
  if (status === "reached") return "positive";
  if (status === "not-reached") return "negative";
  return "neutral";
}

function formatTargetCardDetail(summary: ReturnType<typeof getPortfolioTargetSummary>) {
  if (summary.totalTargetPercent <= 0) {
    return `Current PnL: ${formatPercent(summary.totalPnlPercent)} · Set target in Admin`;
  }

  return `Current PnL: ${formatPercent(summary.totalPnlPercent)} · Gap: ${formatPercent(
    summary.totalPnlPercent - summary.totalTargetPercent,
  )}`;
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function normalizeForm(values: AccountFormValues) {
  const name = values.name.trim();
  const trader = values.trader.trim();
  const strategy = values.strategy.trim();
  const notes = values.notes.trim();
  const currentWeekNote = values.currentWeekNote.trim();
  const fundedAmount = Number(values.fundedAmount);
  const currentEquity = Number(values.currentEquity);
  const weeklyTarget = Number(values.weeklyTarget);
  const monthlyTarget = Number(values.monthlyTarget);
  const weeklyLossLimit = Number(values.weeklyLossLimit);
  const monthlyDrawdownLimit = Number(values.monthlyDrawdownLimit);

  if (!name) return "Account name is required.";
  if (!Number.isFinite(fundedAmount) || fundedAmount <= 0) return "Funded amount must be greater than zero.";
  if (!Number.isFinite(currentEquity) || currentEquity < 0) return "Current equity must be zero or greater.";
  if (!Number.isFinite(weeklyTarget) || weeklyTarget < 0) return "Weekly target percentage must be zero or greater.";
  if (!Number.isFinite(monthlyTarget) || monthlyTarget < 0) return "Monthly target percentage must be zero or greater.";
  if (!Number.isFinite(weeklyLossLimit) || weeklyLossLimit < 0) return "Weekly loss limit must be zero or greater.";
  if (!Number.isFinite(monthlyDrawdownLimit) || monthlyDrawdownLimit < 0) return "Monthly drawdown limit must be zero or greater.";

  return {
    name,
    trader,
    strategy,
    fundedAmount,
    currentEquity,
    weeklyTarget,
    monthlyTarget,
    weeklyLossLimit,
    monthlyDrawdownLimit,
    currentWeekNote,
    currency: values.currency,
    status: values.status,
    notes,
  };
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatRelativeUpdate(value: string) {
  const diffMs = Date.now() - new Date(value).getTime();
  const diffMinutes = Math.max(0, Math.floor(diffMs / 60000));

  if (diffMinutes < 1) return "Just now";
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  return formatDate(value);
}

function exportAccountsCsv(accounts: TradingAccount[]) {
  if (accounts.length === 0) return;

  const headers = [
    "Account",
    "Trader",
    "Strategy",
    "Current Week",
    "Funded Amount",
    "Current Equity",
    "Week Starting Equity",
    "Month Starting Equity",
    "Weekly Target %",
    "Weekly PnL $",
    "Weekly PnL %",
    "Weekly Target Status",
    "Monthly Target %",
    "Monthly PnL $",
    "Monthly PnL %",
    "Monthly Target Status",
    "PnL $",
    "PnL %",
    "Account Status",
    "Completed Weeks",
    "Last Updated",
  ];
  const rows = accounts.map((account) => {
    const pnl = getAccountPnl(account);
    const weeklyPnl = getAccountWeeklyPnl(account);
    const monthlyPnl = getAccountMonthlyPnl(account);
    const weeklyTargetStatus = getAccountTargetStatus(account, "weekly");
    const monthlyTargetStatus = getAccountTargetStatus(account, "monthly");
    return [
      account.name,
      account.trader || "Unassigned",
      account.strategy || "Not set",
      `Week ${account.currentWeek}/4`,
      account.fundedAmount.toFixed(2),
      account.currentEquity.toFixed(2),
      account.weekStartingEquity.toFixed(2),
      account.monthStartingEquity.toFixed(2),
      account.weeklyTarget.toFixed(2),
      weeklyPnl.amount.toFixed(2),
      weeklyPnl.percent.toFixed(2),
      formatTargetStatus(weeklyTargetStatus),
      account.monthlyTarget.toFixed(2),
      monthlyPnl.amount.toFixed(2),
      monthlyPnl.percent.toFixed(2),
      formatTargetStatus(monthlyTargetStatus),
      pnl.amount.toFixed(2),
      pnl.percent.toFixed(2),
      account.status,
      `${account.completedWeeks.length}/4`,
      account.updatedAt,
    ];
  });

  const csv = [headers, ...rows]
    .map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "trading-account-performance.csv";
  link.click();
  URL.revokeObjectURL(url);
}
