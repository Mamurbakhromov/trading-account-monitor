# Architecture

## Overview

The MVP is a client-side Trading Account Monitor built with Vite, React, and TypeScript. It has exactly two pages:

- **Admin**: create, edit, remove, and manage manually tracked trading accounts with targets, risk limits, and week notes.
- **Dashboard**: view portfolio totals, account-level PnL, target gaps, risk status, 4-week timelines, monthly archives, and performance badges.

Data is persisted in `localStorage` for the MVP. Broker integrations, authentication, trade imports, and server-side storage are future work.

## Application Flow

1. Admin creates a trading account with funded amount, current equity, and optional targets/risk limits.
2. Admin updates current equity as account performance changes and adds week notes.
3. Admin finishes weeks to trigger equity rollover and monthly archiving.
4. Dashboard derives PnL, target gaps, risk status, and badges from stored account values.
5. Dashboard renders portfolio totals, archived months, and account-level performance.

## Routes

The app uses a small hash router to avoid adding routing dependencies.

- `#/admin`
- `#/dashboard`

Any unknown hash falls back to Admin. There are no additional MVP pages.

## Data Model

```ts
type AccountStatus = "active" | "paused" | "closed";
type WeekNumber = 1 | 2 | 3 | 4;
type BadgeType = "hot-streak" | "new-account" | "target-met" | "at-risk";

type CompletedWeek = {
  week: WeekNumber;
  startingEquity: number;
  endingEquity: number;
  pnlAmount: number;
  pnlPercent: number;
  targetPercent: number;
  note: string;
  closedAt: string;
};

type MonthlyArchive = {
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

type TradingAccount = {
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
```

PnL, target gaps, risk status, and badges are derived and never stored.

```text
PnL $ = Current Equity - Funded Amount
PnL % = PnL $ / Funded Amount * 100
Weekly PnL $ = Current Equity - Week Starting Equity
Weekly PnL % = Weekly PnL $ / Week Starting Equity * 100
Monthly PnL $ = Current Equity - Month Starting Equity
Monthly PnL % = Monthly PnL $ / Month Starting Equity * 100
Target Gap % = PnL % - Target %
Drawdown % = (Peak Equity - Current Equity) / Peak Equity * 100
Risk Status = safe | warning | breached | not-set
  based on weekly loss limit and monthly drawdown limit
```

Each month has four weeks. When Admin finishes Week 1, 2, or 3, the next week starts with the current equity. When Admin finishes Week 4, a new month starts, both week and month starting equity become the current equity, and the completed month is archived with all four weeks stored.

## File Structure

```text
src/
  App.tsx        Main app, two-page routing, and UI composition
  domain.ts      PnL, portfolio, target gaps, risk, badges, grouping, and formatting helpers
  main.tsx       React entry point
  storage.ts     localStorage persistence, import/export, CSV parsing
  styles.css     Responsive app styling
  types.ts       Shared TypeScript types
```

## Persistence

Accounts are stored under a versioned key:

```text
trading-account-monitor:accounts:v2
```

A legacy v1 key is automatically migrated on first load. The versioned key gives the future backend/API implementation a migration boundary.

Data can be exported as JSON snapshots and imported back. CSV import is also supported for bulk account creation.

## Future Integration Boundary

Future broker synchronization should be isolated behind a data service that maps external broker balances into the `TradingAccount` shape or a replacement server-backed model. The current UI should not depend directly on broker-specific fields.

Out of scope for this MVP:

- Broker/API connections
- Authentication and roles
- Realtime updates
- Trade history
- Deposits and withdrawals
- Charts and risk alerts
- Server database
