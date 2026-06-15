import { Request, Response, NextFunction } from "express";
import { verifyToken } from "../utils/jwt.js";
import { get } from "../config/database.js";
import type { UserPublic, AuthenticatedRequest } from "../types/index.js";

export function authenticateToken(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    res.status(401).json({ error: "Access token required" });
    return;
  }

  const payload = verifyToken(token);
  if (!payload) {
    res.status(403).json({ error: "Invalid or expired token" });
    return;
  }

  try {
    const row = get(
      "SELECT id, email, name, role, created_at as createdAt, updated_at as updatedAt FROM users WHERE id = ?",
      [payload.userId]
    ) as UserPublic | undefined;

    if (!row) {
      res.status(403).json({ error: "User not found" });
      return;
    }

    (req as AuthenticatedRequest).user = row;
    next();
  } catch (error) {
    console.error("Auth middleware error:", error);
    res.status(500).json({ error: "Authentication failed" });
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const user = (req as AuthenticatedRequest).user;
  if (!user || user.role !== "admin") {
    res.status(403).json({ error: "Admin access required" });
    return;
  }
  next();
}
