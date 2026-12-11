"use client";

import { useOptimistic, useState, useTransition } from "react";
import { saveMovementCheck } from "../../app/admin/extratos/actions";
import styles from "../../app/admin/admin.module.css";

export function BankMovementCheck({ id, label, checked }: { id: string; label: string; checked: boolean }) {
  const [pending, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(checked);
  const [failed, setFailed] = useState(false);

  return (
    <>
      <input
        type="checkbox"
        className={styles.bankCheck}
        aria-label={`Movimentação ${label} checada`}
        checked={optimistic}
        disabled={pending}
        onChange={event => {
          const next = event.currentTarget.checked;
          setFailed(false);
          startTransition(async () => {
            setOptimistic(next);
            const saved = await saveMovementCheck(id, next).catch(() => false);
            setFailed(!saved);
          });
        }}
      />
      {failed && <small role="alert">Não foi possível salvar.</small>}
    </>
  );
}
