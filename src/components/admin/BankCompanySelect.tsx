"use client";

import { useRouter } from "next/navigation";
import styles from "../../app/admin/admin.module.css";

export function BankCompanySelect({ companies, company }: { companies: string[]; company: string }) {
  const router = useRouter();

  return (
    <label className={styles.bankCompany}>
      Empresa
      <select
        key={company}
        name="empresa"
        defaultValue={company}
        onChange={event => {
          const name = event.currentTarget.value;
          const query = name ? `?${new URLSearchParams({ empresa: name })}` : "";
          router.replace(`/admin/extratos${query}`, { scroll: false });
        }}
      >
        <option value="">Selecione uma empresa</option>
        {companies.map(name => <option key={name} value={name}>{name}</option>)}
      </select>
    </label>
  );
}
