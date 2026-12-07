import { randomBytes } from "node:crypto";

/**
 * Demo data policy
 * ------------------------------------------------------------------
 * The seeded accounts are a development fixture, not something a real mess
 * should ever sign in with. Two rules make that true:
 *
 *   1. Demo data is seeded automatically only outside production. A production
 *      database starts empty unless the operator explicitly asks for it with
 *      SEED_DEMO_DATA=1.
 *   2. In production the seeded password is never the documented demo password:
 *      it comes from MESSMATE_DEMO_PASSWORD, or is generated per seed run and
 *      printed to the log once. `Messmate@123` exists only in development and
 *      the test suite.
 */

export const DEVELOPMENT_DEMO_PASSWORD = "Messmate@123";

export function demoDataEnabled(): boolean {
  if (process.env.NODE_ENV !== "production") return true;
  return process.env.SEED_DEMO_DATA === "1";
}

export function demoPassword(): { password: string; generated: boolean } {
  const configured = process.env.MESSMATE_DEMO_PASSWORD?.trim();
  if (configured && configured.length >= 8) {
    return { password: configured, generated: false };
  }

  if (process.env.NODE_ENV !== "production") {
    return { password: DEVELOPMENT_DEMO_PASSWORD, generated: false };
  }

  return { password: randomBytes(12).toString("base64url"), generated: true };
}
