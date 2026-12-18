"use client";

import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { institutionalNotice as notice } from "../../data/institutional-notice";
import styles from "./InstitutionalNoticeModal.module.css";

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
            <div>
              <h2 id={titleId} tabIndex={-1} ref={titleRef}>{notice.title}</h2>
              <p><strong>{notice.subtitle}</strong></p>
            </div>
          </div>
          <div id={summaryId} className={styles.summary}>
            {notice.summary.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          </div>

          <ul className={styles.topics} role="list">
            {notice.topics.map((topic) => (
              <li key={topic.title}><strong>{topic.title}:</strong> {topic.text}</li>
            ))}
          </ul>

          <section className={styles.payments}>
            <h3>{notice.nextSteps.title}</h3>
            <p>{notice.nextSteps.text}</p>
          </section>

          <p>{notice.closing}</p>
          <div className={styles.signature}>
            {notice.signature.map((line) => <p key={line}>{line}</p>)}
          </div>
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
