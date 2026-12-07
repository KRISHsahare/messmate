import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { randomBytes } from "node:crypto";
import { database } from "./db";
import { hashPassword, verifyPassword } from "./password";
import { userByEmail, type UserRecord } from "./queries";
import {
  LOGIN_FAILURE_WINDOW_MS,
  lockRemainingMs,
} from "./throttle";
import type { Role } from "./types";

const SESSION_COOKIE = "mm_session";
const SESSION_DAYS = 30;

/**
 * Checked against when the email is unknown, so a failed sign-in costs the same
 * scrypt work either way and the response time does not reveal which addresses
 * have accounts.
 */
const DUMMY_HASH = hashPassword("messmate-timing-equaliser");

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  mess_id: string;
};

export function homeForRole(role: Role): string {
  return role === "admin" ? "/admin" : "/menu";
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const row = database()
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.mess_id, s.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`,
    )
    .get(token) as
    | {
        id: string;
        name: string;
        email: string;
        role: Role;
        mess_id: string;
        expires_at: string;
      }
    | undefined;

  if (!row) return null;

  if (new Date(row.expires_at).getTime() < Date.now()) {
    database().prepare("DELETE FROM sessions WHERE token = ?").run(token);
    return null;
  }

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    mess_id: row.mess_id,
  };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireStudent(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role === "admin") redirect("/admin");
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/menu");
  return user;
}

export async function startSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("hex");
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();

  const db = database();
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(now.toISOString());
  db.prepare(
    "INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
  ).run(token, userId, expiresAt, now.toISOString());

  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
    secure: process.env.NODE_ENV === "production",
  });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;

  if (token) {
    database().prepare("DELETE FROM sessions WHERE token = ?").run(token);
  }

  jar.delete(SESSION_COOKIE);
}

/** Drops every session for a user — used when a password is reset. */
export function revokeSessions(userId: string): void {
  database().prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
}

export function authenticate(
  email: string,
  password: string,
): UserRecord | null {
  const user = userByEmail(email);

  if (!user) {
    verifyPassword(password, DUMMY_HASH);
    return null;
  }

  if (!verifyPassword(password, user.password_hash)) return null;
  return user;
}

/**
 * Sign-in throttling: the limit is per email and per 15 minutes, so a shared
 * hostel IP can't be used to hammer one account — and because scrypt is
 * deliberately slow, throttling also protects the server from CPU exhaustion.
 *
 * The key is lower-cased because the users table is case-insensitive; without
 * that, "Aarav@…" and "aarav@…" would each get their own allowance.
 */
function emailKey(email: string): string {
  return email.trim().toLowerCase();
}

export function loginLockRemainingMs(email: string): number {
  const row = database()
    .prepare("SELECT count, last_at FROM login_failures WHERE email = ?")
    .get(emailKey(email)) as { count: number; last_at: string } | undefined;

  return row ? lockRemainingMs(Number(row.count), row.last_at) : 0;
}

export function recordLoginFailure(email: string): void {
  const key = emailKey(email);
  const now = new Date().toISOString();

  database()
    .prepare(
      `INSERT INTO login_failures (email, count, last_at) VALUES (?, 1, ?)
       ON CONFLICT(email) DO UPDATE SET
         count = CASE WHEN last_at < ? THEN 1 ELSE count + 1 END,
         last_at = excluded.last_at`,
    )
    .run(
      key,
      now,
      new Date(Date.now() - LOGIN_FAILURE_WINDOW_MS).toISOString(),
    );
}

export function clearLoginFailures(email: string): void {
  database()
    .prepare("DELETE FROM login_failures WHERE email = ?")
    .run(emailKey(email));
}
