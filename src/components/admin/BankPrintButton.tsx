"use client";

import styles from "../../app/admin/admin.module.css";

export function BankPrintButton() {
  return (
    <button
      type="button"
      className={styles.bankPrintButton}
      aria-label="Imprimir extrato"
      title="Imprimir extrato"
      onClick={() => window.print()}
    >
      <span className={styles.printerIcon} aria-hidden="true" />
    </button>
  );
}
