# Product Requirements Document

## Product

Trading Account Monitor MVP.

## Problem

An admin needs a simple way to track funded trading accounts, monitor performance against targets, manage risk limits, and quickly see whether each account is profitable or losing money.

## Users

- **Admin/operator**: creates accounts, updates current equity, sets targets and risk limits, finishes weeks, adds notes.
- **Viewer/stakeholder**: reviews dashboard performance, archives, and badges.

The MVP does not include separate login or role management because the app must currently remain two pages only.

## MVP Scope

The app consists of two pages.

### Admin Page

The admin can:

- Create a trading account.
- Enter funded amount in USD.
- Enter or update current equity.
- Enter weekly and monthly target percentages.
- Enter max weekly loss percentage and max monthly drawdown percentage.
- Add current week notes and per-week notes.
- Finish the active week for an account (Weeks 1-4).
- Add trader/owner, strategy, status, and notes.
- Edit an existing account.
- Remove an account.
- Filter and sort accounts by status, target status, trader, name, PnL, and equity.
- Group accounts by trader with collapsible sections.
- Import accounts from JSON or CSV.

Validation:

- Account name is required.
- Funded amount must be greater than zero.
- Current equity cannot be negative.
- Weekly target cannot be negative.
- Monthly target cannot be negative.
- Weekly loss limit cannot be negative.
- Monthly drawdown limit cannot be negative.
- Numeric fields must contain valid numbers.

### Dashboard Page

The dashboard shows:

- Total funded amount.
- Total current equity.
- Total PnL in dollars.
- Total PnL percentage.
- Company weekly target percentage, status, progress bar, and gap.
- Company monthly target percentage, status, progress bar, and gap.
- Active account count.
- Best performing account.
- Monthly archive viewer to select and view past months.
- Account table with:
  - Account name, trader, strategy
  - 4-week timeline visualization
  - Completed weeks count
  - Funded amount, current equity, week starting equity
  - Weekly target % with gap
  - Weekly PnL % and status
  - Monthly target % with gap
  - Monthly PnL % and status
  - Drawdown %
  - Risk status
  - Total PnL ($)
  - Account status
  - Performance badges (Hot Streak, New, Target Met, At Risk)
  - Last update
- Filter and sort toolbar (status, target status, trader, sort).
- Group by trader with collapsible sections showing aggregate PnL.
- Import accounts from JSON or CSV.

## Calculations

```text
Account PnL $ = Current Equity - Funded Amount
Account PnL % = Account PnL $ / Funded Amount * 100
Portfolio PnL $ = Sum(Current Equity) - Sum(Funded Amount)
Portfolio PnL % = Portfolio PnL $ / Sum(Funded Amount) * 100
Weekly PnL $ = Current Equity - Week Starting Equity
Weekly PnL % = Weekly PnL $ / Week Starting Equity * 100
Monthly PnL $ = Current Equity - Month Starting Equity
Monthly PnL % = Monthly PnL $ / Month Starting Equity * 100
Target Gap % = PnL % - Target %
Drawdown % = (Peak Equity - Current Equity) / Peak Equity * 100
Risk Status:
  - not-set: no limits configured
  - safe: within limits
  - warning: within 80% of a limit
  - breached: at or beyond a limit
```

Each month has four weeks. Finishing a week stores that week's start/end equity, PnL, target, and note, then rolls the next week starting equity to the current equity. Finishing Week 4 archives the month (stores all four weeks, starting/ending equity, PnL, and targets) and starts a new month.

The Dashboard includes an eye toggle that hides dollar amounts and leaves percentage-based performance and target values visible.

Positive values are shown in green. Negative values are shown in red. Flat values are shown neutrally.

## Empty States

- Admin: show a prompt to create the first account.
- Dashboard: show a prompt to go to Admin when no accounts exist.

## Acceptance Criteria

- The app has exactly two user-facing pages: Admin and Dashboard.
- Created accounts persist after page refresh.
- Editing current equity updates dashboard PnL.
- Dashboard shows PnL in both dollars and percent for every account.
- Dashboard shows target gaps, drawdown, and risk status for every account.
- Dashboard shows 4-week timeline and performance badges for every account.
- Monthly archives are created automatically when Week 4 is finished.
- Archive viewer allows selecting past months and viewing historical KPIs.
- Filter and sort work on both Admin and Dashboard tables.
- Trader grouping works on both Admin and Dashboard tables.
- JSON and CSV import work correctly.
- Invalid forms do not save data.
- The production build completes successfully.

## Out of Scope

- Broker/API integration
- Realtime account sync
- Authentication
- Trade-level history
- Charts
- Multi-currency accounting
- Server database
