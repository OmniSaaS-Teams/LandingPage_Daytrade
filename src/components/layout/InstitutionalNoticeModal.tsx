"use client";

import { usePathname } from "next/navigation";
import { Fragment, useEffect, useId, useRef, useState } from "react";
import { institutionalNotice as notice } from "../../data/institutional-notice";
import styles from "./InstitutionalNoticeModal.module.css";

const accountIconPaths = {
  person: "M17 7a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM3 22a9 9 0 0 1 18 0Z",
  business: "M8 22V6l6-4 7 4v16ZM8 12H5a2 2 0 0 0-2 2v8h5M12 9h5m-5 4h5m-5 4h5",
  escrow: "m2 8 10-6 10 6-10 6Zm0 4 10 6 10-6M2 16l10 6 10-6",
};

function linkGovBr(text: string) {
  return text.split(/(gov\.br)/).map((part, index) => (
    <Fragment key={index}>
      {part === "gov.br" ? <a href="https://www.gov.br/" target="_blank" rel="noopener noreferrer">{part}</a> : part}
    </Fragment>
  ));
}

export function InstitutionalNoticeModal() {
  const pathname = usePathname();
  const hiddenRoute = /^\/(admin|agenda)(\/|$)/.test(pathname);
  const [isOpen, setIsOpen] = useState(true);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const reopenRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const summaryId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
      bodyRef.current?.scrollTo(0, 0);
      titleRef.current?.focus({ preventScroll: true });
    }

    if (!isOpen) reopenRef.current?.focus({ preventScroll: true });
  }, [hiddenRoute, isOpen]);

  function closeNotice() {
    dialogRef.current?.close();
  }

  if (hiddenRoute) return null;

  return (
    <>
      {!isOpen && (
        <aside className={styles.banner} aria-label="Comunicado institucional">
          <p>{notice.title}</p>
          <button ref={reopenRef} type="button" onClick={() => setIsOpen(true)}>
            {notice.reopenButtonLabel}
          </button>
        </aside>
      )}

      <dialog
        ref={dialogRef}
        className={styles.dialog}
        aria-labelledby={titleId}
        aria-describedby={summaryId}
        onClose={() => setIsOpen(false)}
      >
        <header className={styles.header}>
          <span className={styles.brand}>Daytrade Invest</span>
          <span className={styles.eyebrow}>Comunicado</span>
          <button className={styles.close} type="button" aria-label="Fechar comunicado" onClick={closeNotice}>
            ×
          </button>
        </header>

        <div ref={bodyRef} className={styles.body}>
          <div className={styles.heading}>
            <span className={styles.attention} aria-hidden="true">!</span>
            <h2 id={titleId} tabIndex={-1} ref={titleRef}>{notice.title}</h2>
          </div>
          <div id={summaryId} className={styles.summary}>
            {notice.summary.map((paragraph) => <p key={paragraph}>{linkGovBr(paragraph)}</p>)}
          </div>

          <div className={styles.documentation}>
            <h3>{notice.documentationHeading}</h3>
            {notice.accounts.map((account) => (
              <details key={account.title} className={styles.account}>
                <summary>
                  <span className={styles.accountLabel}>
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                      <path d={accountIconPaths[account.icon]} />
                    </svg>
                    <span>{account.title}</span>
                  </span>
                </summary>
                <div className={styles.accountContent}>
                  {account.introduction && <p>{account.introduction}</p>}
                  <ul role="list">
                    {account.documents.map((item) => <li key={item}>{linkGovBr(item)}</li>)}
                  </ul>
                </div>
              </details>
            ))}
            <p>{linkGovBr(notice.documentInstructions)}</p>
          </div>

          <div className={styles.payments}>
            <h3>{notice.payments.title}</h3>
            <p>{notice.payments.instructions}</p>
            <p>
              {notice.payments.contactInstructions}{" "}
              <a href={`mailto:${notice.payments.email}`}>{notice.payments.email}</a>.
            </p>
          </div>

          <p className={styles.signature}>{notice.signature}</p>
        </div>

        <footer className={styles.actions}>
          <a href={notice.officialAct.href} target="_blank" rel="noopener noreferrer">
            {notice.officialAct.label}
          </a>
          <button type="button" onClick={closeNotice}>{notice.closeButtonLabel}</button>
        </footer>
      </dialog>
    </>
  );
}
