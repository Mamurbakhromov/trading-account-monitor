import type { VercelRequest, VercelResponse } from "@vercel/node";
import { verifyToken } from "../_utils/jwt";
import { supabase } from "../_utils/db";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.split(" ")[1];

    if (!token) {
      return res.status(401).json({ error: "No token provided" });
    }

    const payload = verifyToken(token);

    if (!payload) {
      return res.status(403).json({ error: "Invalid token" });
    }

    const { data: user, error } = await supabase
      .from("users")
      .select("id, email, name, role, created_at, updated_at")
      .eq("id", payload.userId)
      .single();

    if (error || !user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({ user });
  } catch (error) {
    console.error("Get user error:", error);
    return res.status(500).json({ error: "Failed to get user" });
  }
}
