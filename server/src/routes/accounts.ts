import { Router } from "express";
import { all, get, run } from "../config/database.js";
import { authenticateToken, requireAdmin } from "../middleware/auth.js";
import type { TradingAccount } from "../types/index.js";

const router = Router();

function accountToJson(row: Record<string, unknown>): TradingAccount {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    name: row.name as string,
    trader: row.trader as string,
    strategy: row.strategy as string,
    fundedAmount: Number(row.funded_amount),
    currentEquity: Number(row.current_equity),
    monthStartingEquity: Number(row.month_starting_equity),
    weekStartingEquity: Number(row.week_starting_equity),
    currentWeek: Number(row.current_week) as 1 | 2 | 3 | 4,
    currentWeekNote: (row.current_week_note as string) || "",
    weeklyNotes: JSON.parse((row.weekly_notes as string) || "{}"),
    completedWeeks: JSON.parse((row.completed_weeks as string) || "[]"),
    monthlyArchives: JSON.parse((row.monthly_archives as string) || "[]"),
    weeklyTarget: Number(row.weekly_target),
    monthlyTarget: Number(row.monthly_target),
    weeklyLossLimit: Number(row.weekly_loss_limit),
    monthlyDrawdownLimit: Number(row.monthly_drawdown_limit),
    peakEquity: Number(row.peak_equity),
    currency: "USD",
    status: row.status as "active" | "paused" | "closed",
    notes: (row.notes as string) || "",
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

router.use(authenticateToken);

router.get("/", (req, res) => {
  try {
    const user = (req as any).user;
    const rows = all(
      "SELECT * FROM accounts WHERE user_id = ? ORDER BY updated_at DESC",
      [user.id]
    ) as Record<string, unknown>[];
    res.json(rows.map(accountToJson));
  } catch (error) {
    console.error("Get accounts error:", error);
    res.status(500).json({ error: "Failed to get accounts" });
  }
});

router.get("/:id", (req, res) => {
  try {
    const user = (req as any).user;
    const row = get(
      "SELECT * FROM accounts WHERE id = ? AND user_id = ?",
      [req.params.id, user.id]
    ) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: "Account not found" });
      return;
    }
    res.json(accountToJson(row));
  } catch (error) {
    console.error("Get account error:", error);
    res.status(500).json({ error: "Failed to get account" });
  }
});

router.post("/", requireAdmin, (req, res) => {
  try {
    const user = (req as any).user;
    const now = new Date().toISOString();
    const accountId = req.body.id || crypto.randomUUID();

    run(
      `INSERT INTO accounts (
        id, user_id, name, trader, strategy, funded_amount, current_equity,
        month_starting_equity, week_starting_equity, current_week, current_week_note,
        weekly_notes, completed_weeks, monthly_archives, weekly_target, monthly_target,
        weekly_loss_limit, monthly_drawdown_limit, peak_equity, status, notes,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        accountId,
        user.id,
        req.body.name,
        req.body.trader || "",
        req.body.strategy || "",
        req.body.fundedAmount,
        req.body.currentEquity,
        req.body.monthStartingEquity,
        req.body.weekStartingEquity,
        req.body.currentWeek,
        req.body.currentWeekNote || "",
        JSON.stringify(req.body.weeklyNotes || {}),
        JSON.stringify(req.body.completedWeeks || []),
        JSON.stringify(req.body.monthlyArchives || []),
        req.body.weeklyTarget || 0,
        req.body.monthlyTarget || 0,
        req.body.weeklyLossLimit || 0,
        req.body.monthlyDrawdownLimit || 0,
        req.body.peakEquity,
        req.body.status || "active",
        req.body.notes || "",
        now,
        now,
      ]
    );

    const row = get("SELECT * FROM accounts WHERE id = ?", [accountId]) as Record<string, unknown>;
    res.status(201).json(accountToJson(row));
  } catch (error) {
    console.error("Create account error:", error);
    res.status(500).json({ error: "Failed to create account" });
  }
});

router.put("/:id", requireAdmin, (req, res) => {
  try {
    const user = (req as any).user;
    const now = new Date().toISOString();

    const result = run(
      `UPDATE accounts SET
        name = ?, trader = ?, strategy = ?, funded_amount = ?, current_equity = ?,
        month_starting_equity = ?, week_starting_equity = ?, current_week = ?,
        current_week_note = ?, weekly_notes = ?, completed_weeks = ?, monthly_archives = ?,
        weekly_target = ?, monthly_target = ?, weekly_loss_limit = ?, monthly_drawdown_limit = ?,
        peak_equity = ?, status = ?, notes = ?, updated_at = ?
      WHERE id = ? AND user_id = ?`,
      [
        req.body.name,
        req.body.trader || "",
        req.body.strategy || "",
        req.body.fundedAmount,
        req.body.currentEquity,
        req.body.monthStartingEquity,
        req.body.weekStartingEquity,
        req.body.currentWeek,
        req.body.currentWeekNote || "",
        JSON.stringify(req.body.weeklyNotes || {}),
        JSON.stringify(req.body.completedWeeks || []),
        JSON.stringify(req.body.monthlyArchives || []),
        req.body.weeklyTarget || 0,
        req.body.monthlyTarget || 0,
        req.body.weeklyLossLimit || 0,
        req.body.monthlyDrawdownLimit || 0,
        req.body.peakEquity,
        req.body.status || "active",
        req.body.notes || "",
        now,
        req.params.id,
        user.id,
      ]
    );

    if (result.changes === 0) {
      res.status(404).json({ error: "Account not found" });
      return;
    }

    const row = get("SELECT * FROM accounts WHERE id = ?", [req.params.id]) as Record<string, unknown>;
    res.json(accountToJson(row));
  } catch (error) {
    console.error("Update account error:", error);
    res.status(500).json({ error: "Failed to update account" });
  }
});

router.delete("/:id", requireAdmin, (req, res) => {
  try {
    const user = (req as any).user;
    const result = run(
      "DELETE FROM accounts WHERE id = ? AND user_id = ?",
      [req.params.id, user.id]
    );

    if (result.changes === 0) {
      res.status(404).json({ error: "Account not found" });
      return;
    }

    res.json({ success: true, deletedId: req.params.id });
  } catch (error) {
    console.error("Delete account error:", error);
    res.status(500).json({ error: "Failed to delete account" });
  }
});

export default router;
