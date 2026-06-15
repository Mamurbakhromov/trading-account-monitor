import { TradingAccount } from "./types";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";

function getToken(): string | null {
  return localStorage.getItem("token");
}

function getHeaders(): HeadersInit {
  const token = getToken();
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: "Request failed" }));
    throw new Error(error.error || `Request failed: ${response.status}`);
  }
  return response.json();
}

export interface AuthResponse {
  token: string;
  user: {
    id: string;
    email: string;
    name: string;
    role: string;
  };
}

export async function register(email: string, password: string, name: string): Promise<AuthResponse> {
  const response = await fetch(`${API_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, name }),
  });
  return handleResponse<AuthResponse>(response);
}

export async function login(email: string, password: string): Promise<AuthResponse> {
  const response = await fetch(`${API_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return handleResponse<AuthResponse>(response);
}

export async function getCurrentUser(): Promise<{ user: AuthResponse["user"] } | null> {
  const token = getToken();
  if (!token) return null;

  const response = await fetch(`${API_URL}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!response.ok) return null;
  return response.json();
}

export async function fetchAccounts(): Promise<TradingAccount[]> {
  const response = await fetch(`${API_URL}/api/accounts`, {
    headers: getHeaders(),
  });
  return handleResponse<TradingAccount[]>(response);
}

export async function createAccount(account: Omit<TradingAccount, "user_id" | "created_at" | "updated_at">): Promise<TradingAccount> {
  const response = await fetch(`${API_URL}/api/accounts`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(account),
  });
  return handleResponse<TradingAccount>(response);
}

export async function updateAccount(account: Omit<TradingAccount, "user_id" | "created_at" | "updated_at">): Promise<TradingAccount> {
  const response = await fetch(`${API_URL}/api/accounts/${account.id}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(account),
  });
  return handleResponse<TradingAccount>(response);
}

export async function deleteAccount(accountId: string): Promise<void> {
  const response = await fetch(`${API_URL}/api/accounts/${accountId}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  await handleResponse(response);
}
