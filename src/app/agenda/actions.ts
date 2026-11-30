"use server";

import { redirect, RedirectType } from "next/navigation";
import { agendaCredentials, createAgendaSession, endAgendaSession, hasAgendaSession } from "../../lib/agenda-auth.ts";
import { verifyPassword } from "../../lib/passwords.ts";
import { allowAttempt } from "../../lib/rate-limit.ts";
import { closers } from "./closers";

export async function loginAgenda(form: FormData) {
  const rawEmail = form.get("email");
  const password = form.get("password");
  const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";
  if (!email || email.length > 254 || typeof password !== "string" || !password || password.length > 256) {
    redirect("/agenda?erro=credenciais", RedirectType.replace);
  }

  const credentials = agendaCredentials();
  if (!credentials) redirect("/agenda?erro=indisponivel", RedirectType.replace);

  let error: "credenciais" | "limite" | "indisponivel" | undefined;
  try {
    if (!await allowAttempt("agenda-login", "all", 20, 900)) {
      error = "limite";
    } else {
      const validPassword = await verifyPassword(password, credentials.passwordHash);
      if (email === credentials.email && validPassword) {
        await createAgendaSession(credentials.credentialHash);
      } else {
        error = "credenciais";
      }
    }
  } catch {
    error = "indisponivel";
  }

  redirect(error ? `/agenda?erro=${error}` : "/agenda", RedirectType.replace);
}

export async function logoutAgenda() {
  try {
    await endAgendaSession();
  } catch {
    redirect("/agenda?erro=sair", RedirectType.replace);
  }
  redirect("/agenda", RedirectType.replace);
}

export async function openCalendar(form: FormData) {
  let authenticated: boolean;
  try {
    authenticated = await hasAgendaSession();
  } catch {
    redirect("/agenda?erro=indisponivel", RedirectType.replace);
  }
  if (!authenticated) redirect("/agenda?erro=sessao", RedirectType.replace);

  const closerId = form.get("closer");
  const closer = closers.find(({ id }) => id === closerId);
  if (!closer) redirect("/agenda?erro=closer", RedirectType.replace);

  redirect(closer.calendar);
}
