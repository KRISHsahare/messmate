import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { randomBytes } from "node:crypto";
import { get, run } from "./db";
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
  /** Null until the account picks a mess after signing in. */
  mess_id: string | null;
};

/** A session that has chosen a mess: what every mess-scoped page works with. */
export type MessUser = SessionUser & { mess_id: string };

/** Sends accounts that have not picked a mess to the picker, then narrows. */
function withMess(user: SessionUser): MessUser {
  if (!user.mess_id) redirect("/join-mess");
  return user as MessUser;
}

export function homeForRole(role: Role): string {
  return role === "admin" ? "/admin" : "/menu";
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const row = await get(
    `SELECT u.id, u.name, u.email, u.role, u.mess_id, s.expires_at
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token = ?`,
    token,
  );

  if (!row) return null;

  if (new Date(String(row.expires_at)).getTime() < Date.now()) {
    await run("DELETE FROM sessions WHERE token = ?", token);
    return null;
  }

  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    role: String(row.role) as Role,
    mess_id:
      row.mess_id === null || row.mess_id === undefined
        ? null
        : String(row.mess_id),
  };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireStudent(): Promise<MessUser> {
  const user = await requireUser();
  if (user.role === "admin") redirect("/admin");
  return withMess(user);
}

export async function requireAdmin(): Promise<MessUser> {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/menu");
  return withMess(user);
}

export async function startSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("hex");
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();

  await run("DELETE FROM sessions WHERE expires_at < ?", now.toISOString());
  await run(
    "INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
    token,
    userId,
    expiresAt,
    now.toISOString(),
  );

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
    await run("DELETE FROM sessions WHERE token = ?", token);
  }

  jar.delete(SESSION_COOKIE);
}

/** Drops every session for a user — used when a password is reset. */
export async function revokeSessions(userId: string): Promise<void> {
  await run("DELETE FROM sessions WHERE user_id = ?", userId);
}

export async function authenticate(
  email: string,
  password: string,
): Promise<UserRecord | null> {
  const user = await userByEmail(email);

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

export async function loginLockRemainingMs(email: string): Promise<number> {
  const row = await get(
    "SELECT count, last_at FROM login_failures WHERE email = ?",
    emailKey(email),
  );

  return row ? lockRemainingMs(Number(row.count), String(row.last_at)) : 0;
}

export async function recordLoginFailure(email: string): Promise<void> {
  const key = emailKey(email);
  const now = new Date().toISOString();

  // The table name qualifies the existing row: inside DO UPDATE an unqualified
  // column is ambiguous in Postgres (SQLite is happy either way).
  await run(
    `INSERT INTO login_failures (email, count, last_at) VALUES (?, 1, ?)
     ON CONFLICT(email) DO UPDATE SET
       count = CASE
         WHEN login_failures.last_at < ? THEN 1
         ELSE login_failures.count + 1
       END,
       last_at = excluded.last_at`,
    key,
    now,
    new Date(Date.now() - LOGIN_FAILURE_WINDOW_MS).toISOString(),
  );
}

export async function clearLoginFailures(email: string): Promise<void> {
  await run("DELETE FROM login_failures WHERE email = ?", emailKey(email));
}
