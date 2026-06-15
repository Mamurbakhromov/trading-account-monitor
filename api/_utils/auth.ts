import { verifyToken } from "./jwt";
import { supabase } from "./db";

export async function authenticateRequest(req: any) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.split(" ")[1];

  if (!token) {
    return { error: "Access token required", status: 401 };
  }

  const payload = verifyToken(token);
  if (!payload) {
    return { error: "Invalid or expired token", status: 403 };
  }

  const { data: user, error } = await supabase
    .from("users")
    .select("id, email, name, role, created_at, updated_at")
    .eq("id", payload.userId)
    .single();

  if (error || !user) {
    return { error: "User not found", status: 403 };
  }

  return { user };
}

export function requireAdmin(user: any) {
  if (!user || user.role !== "admin") {
    return { error: "Admin access required", status: 403 };
  }
  return { user };
}
