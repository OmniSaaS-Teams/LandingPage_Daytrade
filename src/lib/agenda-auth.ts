import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "./db.ts";
import { tokenHash } from "./session-store.ts";

const sessionCookie = "daytrade_agenda";
const sessionDuration = 8 * 60 * 60;
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/agenda",
} as const;

export function agendaCredentials() {
  const email = process.env.AGENDA_EMAIL?.trim().toLowerCase();
  const passwordHash = process.env.AGENDA_PASSWORD_HASH;
  if (!email || !passwordHash || !/^scrypt:[a-f0-9]{64}:[a-f0-9]{128}$/.test(passwordHash)) return null;

  // Replacing the credentials invalidates every existing agenda session.
  const credentialHash = tokenHash(JSON.stringify([email, passwordHash]));
  return { email, passwordHash, credentialHash };
}

async function agendaToken() {
  const token = (await cookies()).get(sessionCookie)?.value;
  return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
}

export async function hasAgendaSession() {
  const token = await agendaToken();
  const credentials = agendaCredentials();
  if (!token || !credentials) return false;

  const { rows } = await db.query(
    "SELECT 1 FROM agenda_sessions WHERE token_hash=$1 AND credential_hash=$2 AND expires_at>unixepoch('subsec')*1000",
    [tokenHash(token), credentials.credentialHash],
  );
  return rows.length > 0;
}

export async function createAgendaSession(credentialHash: string) {
  const token = randomBytes(32).toString("hex");
  await db.query("INSERT INTO agenda_sessions(token_hash,credential_hash,expires_at) VALUES($1,$2,$3)", [
    tokenHash(token), credentialHash, Date.now() + sessionDuration * 1000,
  ]);
  (await cookies()).set(sessionCookie, token, { ...cookieOptions, maxAge: sessionDuration });
}

export async function endAgendaSession() {
  const token = await agendaToken();
  if (token) await db.query("DELETE FROM agenda_sessions WHERE token_hash=$1", [tokenHash(token)]);
  (await cookies()).set(sessionCookie, "", { ...cookieOptions, maxAge: 0 });
}
