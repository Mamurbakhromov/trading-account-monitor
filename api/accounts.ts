import type { VercelRequest, VercelResponse } from "@vercel/node";
import { supabase } from "../_utils/db";
import { authenticateRequest, requireAdmin } from "../_utils/auth";

function accountToJson(row: any): any {
  return {
    id: row.id,
    user_id: row.user_id,
    name: row.name,
    trader: row.trader,
    strategy: row.strategy,
    fundedAmount: row.funded_amount,
    currentEquity: row.current_equity,
    monthStartingEquity: row.month_starting_equity,
    weekStartingEquity: row.week_starting_equity,
    currentWeek: row.current_week,
    currentWeekNote: row.current_week_note,
    weeklyNotes: JSON.parse(row.weekly_notes || "{}"),
    completedWeeks: JSON.parse(row.completed_weeks || "[]"),
    monthlyArchives: JSON.parse(row.monthly_archives || "[]"),
    weeklyTarget: row.weekly_target,
    monthlyTarget: row.monthly_target,
    weeklyLossLimit: row.weekly_loss_limit,
    monthlyDrawdownLimit: row.monthly_drawdown_limit,
    peakEquity: row.peak_equity,
    currency: "USD",
    status: row.status,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const auth = await authenticateRequest(req);
  if (auth.error) {
    return res.status(auth.status).json({ error: auth.error });
  }

  const user = auth.user;

  try {
    if (req.method === "GET") {
      const { data: rows, error } = await supabase
        .from("accounts")
        .select("*")
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false });

      if (error) {
        return res.status(500).json({ error: "Failed to get accounts" });
      }

      return res.json((rows || []).map(accountToJson));
    }

    if (req.method === "POST") {
      const adminCheck = requireAdmin(user);
      if (adminCheck.error) {
        return res.status(adminCheck.status).json({ error: adminCheck.error });
      }

      const now = new Date().toISOString();
      const accountData = {
        ...req.body,
        user_id: user.id,
        created_at: now,
        updated_at: now,
      };

      const { data: row, error } = await supabase
        .from("accounts")
        .insert(accountData)
        .select()
        .single();

      if (error || !row) {
        return res.status(500).json({ error: "Failed to create account" });
      }

      return res.status(201).json(accountToJson(row));
    }

    if (req.method === "PUT") {
      const adminCheck = requireAdmin(user);
      if (adminCheck.error) {
        return res.status(adminCheck.status).json({ error: adminCheck.error });
      }

      const { id } = req.query;
      const now = new Date().toISOString();
      const accountData = {
        ...req.body,
        updated_at: now,
      };

      const { data: row, error } = await supabase
        .from("accounts")
        .update(accountData)
        .eq("id", id)
        .eq("user_id", user.id)
        .select()
        .single();

      if (error || !row) {
        return res.status(404).json({ error: "Account not found" });
      }

      return res.json(accountToJson(row));
    }

    if (req.method === "DELETE") {
      const adminCheck = requireAdmin(user);
      if (adminCheck.error) {
        return res.status(adminCheck.status).json({ error: adminCheck.error });
      }

      const { id } = req.query;

      const { error } = await supabase
        .from("accounts")
        .delete()
        .eq("id", id)
        .eq("user_id", user.id);

      if (error) {
        return res.status(404).json({ error: "Account not found" });
      }

      return res.json({ success: true, deletedId: id });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    console.error("Accounts error:", error);
    return res.status(500).json({ error: "Failed to process request" });
  }
}
