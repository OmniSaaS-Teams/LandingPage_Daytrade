import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";
import { brand } from "../../data/brand";
import { hasAgendaSession } from "../../lib/agenda-auth.ts";
import { loginAgenda, logoutAgenda, openCalendar } from "./actions";
import { closers } from "./closers";
import styles from "./Agenda.module.css";

export const metadata: Metadata = {
  title: "Agenda comercial | Daytrade Invest",
  robots: { index: false, follow: false },
};

type AgendaPageProps = {
  searchParams: Promise<{ erro?: string | string[] }>;
};

const messages = new Map([
  ["credenciais", "E-mail ou senha incorretos."],
  ["limite", "Muitas tentativas. Aguarde alguns minutos e tente novamente."],
  ["indisponivel", "A agenda está indisponível no momento. Se o problema persistir, fale com a equipe responsável."],
  ["sessao", "Entre para consultar os horários."],
  ["closer", "Selecione um closer da lista para continuar."],
  ["sair", "Não foi possível encerrar a sessão. Tente novamente."],
]);

async function AgendaPanel({ searchParams }: AgendaPageProps) {
  const { erro } = await searchParams;
  let message = typeof erro === "string" ? messages.get(erro) : undefined;
  let authenticated = false;

  try {
    authenticated = await hasAgendaSession();
  } catch {
    message = messages.get("indisponivel");
  }

  return (
    <section className={styles.panel} aria-labelledby="agenda-panel-title">
      <div className={styles.panelHeader}>
        <h2 id="agenda-panel-title">{authenticated ? "Agendar reunião" : "Acesso da equipe"}</h2>
        {authenticated && (
          <form action={logoutAgenda}>
            <button className={styles.logout} type="submit">Sair</button>
          </form>
        )}
      </div>
      <p className={styles.description}>
        {authenticated ? "Após qualificar o lead, selecione o closer responsável." : "Use as credenciais da equipe comercial."}
      </p>
      {message && <p className={styles.alert} role="alert">{message}</p>}

      {authenticated ? (
        <form action={openCalendar} className={styles.form}>
          <label>
            Closer
            <span className={styles.select}>
              <select name="closer" required defaultValue="">
                <option value="" disabled>Selecione um closer</option>
                {closers.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </span>
          </label>
          <button className={styles.submit} type="submit">Consultar horários</button>
        </form>
      ) : (
        <form action={loginAgenda} className={styles.form}>
          <label>
            E-mail
            <input name="email" type="email" autoComplete="username" required maxLength={254} />
          </label>
          <label>
            Senha
            <input name="password" type="password" autoComplete="current-password" required maxLength={256} />
          </label>
          <button className={styles.submit} type="submit">Entrar</button>
        </form>
      )}
    </section>
  );
}

export default function AgendaPage(props: AgendaPageProps) {
  return (
    <main className={styles.page}>
      <div className={styles.frame}>
        <div className={styles.intro}>
          <Image className={styles.logo} src={brand.logo} alt={brand.name} width={515} height={192} unoptimized />
          <div className={styles.introText}>
            <h1>Agenda <span>comercial</span></h1>
            <p>Consulte a disponibilidade dos closers e reserve reuniões no Google Agenda.</p>
          </div>
        </div>
        <Suspense fallback={<div className={styles.panel} role="status">Carregando agenda…</div>}>
          <AgendaPanel {...props} />
        </Suspense>
      </div>
    </main>
  );
}
