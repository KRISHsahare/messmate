"use server";

import { redirect } from "next/navigation";
import {
  authenticate,
  clearLoginFailures,
  endSession,
  homeForRole,
  loginLockRemainingMs,
  recordLoginFailure,
  startSession,
} from "@/lib/auth";
import { newId, run } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { allMesses, messById, userByEmail } from "@/lib/queries";
import { isValidEmail, LIMITS } from "@/lib/validation";

export type AuthState = {
  error?: string;
  email?: string;
  name?: string;
} | null;

function safeNext(value: FormDataEntryValue | null): string | null {
  const next = typeof value === "string" ? value : "";
  if (!next.startsWith("/") || next.startsWith("//")) return null;
  return next;
}

export async function loginAction(
  _previous: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!isValidEmail(email)) {
    return { error: "Enter a valid email address.", email };
  }

  if (password.length === 0) {
    return { error: "Enter your password.", email };
  }

  const lockedFor = await loginLockRemainingMs(email);
  if (lockedFor > 0) {
    const minutes = Math.max(1, Math.ceil(lockedFor / 60000));
    return {
      error: `Too many failed attempts. Try again in ${minutes} minute${
        minutes === 1 ? "" : "s"
      }.`,
      email,
    };
  }

  const user = await authenticate(email, password);
  if (!user) {
    await recordLoginFailure(email);
    return { error: "That email and password combination is not correct.", email };
  }

  await clearLoginFailures(email);
  await startSession(user.id);
  redirect(safeNext(formData.get("next")) ?? homeForRole(user.role));
}

export async function signupAction(
  _previous: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const messId = String(formData.get("mess_id") ?? "");

  if (name.length < 2) {
    return {
      error: "Tell us your name so the kitchen knows who wrote in.",
      name,
      email,
    };
  }

  if (!isValidEmail(email)) {
    return { error: "Enter a valid email address.", name, email };
  }

  if (password.length < LIMITS.password) {
    return {
      error: `Use at least ${LIMITS.password} characters for your password.`,
      name,
      email,
    };
  }

  if (await userByEmail(email)) {
    return {
      error: "An account with this email already exists — sign in instead.",
      name,
      email,
    };
  }

  const mess = (await messById(messId)) ?? (await allMesses())[0];
  if (!mess) {
    return {
      error: "No mess is configured yet. Ask your secretary to set one up.",
      name,
      email,
    };
  }

  const id = newId("user");
  await run(
    `INSERT INTO users (id, email, name, role, mess_id, password_hash, created_at)
     VALUES (?, ?, ?, 'student', ?, ?, ?)`,
    id,
    email,
    name,
    mess.id,
    hashPassword(password),
    new Date().toISOString(),
  );

  await startSession(id);
  redirect("/menu");
}

export async function logoutAction(): Promise<void> {
  await endSession();
  redirect("/login");
}
