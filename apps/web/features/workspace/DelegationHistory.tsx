import { useTranslation } from "@/features/language/LanguageProvider";
import { Check, Mail, PenLine, ShieldOff, History } from "lucide-react";
import { describeGrantEvent, type GrantEvent } from "./grantEventModel";
import styles from "./DelegationHistory.module.css";

const icons = new Map([
  ["workspace.delegation.invited", Mail],
  ["workspace.delegation.accepted", Check],
  ["workspace.delegation.saved", PenLine],
  ["workspace.delegation.revoked", ShieldOff],
]);

export default function DelegationHistory({
  events,
  grant,
}: {
  events: GrantEvent[];
  grant: { ownerId: string; helperId: string | null };
}) {
  const ui = useTranslation();
  if (!events.length) return null;
  return (
    <details className={styles.history}>
      <summary>
        {ui("Nhật ký người thực hiện và thay đổi")} <span>{events.length}</span>
      </summary>
      <ol>
        {events.map((event) => {
          const { title, info, changes, actor } = describeGrantEvent(
            event,
            grant,
          );
          const Icon = icons.get(event.kind) ?? History;
          return (
            <li key={event.id}>
              <span className={styles.icon} aria-hidden="true">
                <Icon size={17} />
              </span>
              <div className={styles.entry}>
                <div className={styles.heading}>
                  <strong>{title}</strong>
                  <time dateTime={event.created_at}>
                    {new Date(event.created_at).toLocaleString("vi-VN")}
                  </time>
                </div>
                <p>{actor}</p>
                {info && <p className={styles.info}>{info}</p>}
                {changes.map(({ field, before, after }, index) => (
                  <div key={index} className={styles.change}>
                    <strong>{field}</strong>
                    <dl>
                      <div>
                        <dt>{ui("Trước khi sửa")}</dt>
                        <dd>{before}</dd>
                      </div>
                      <div>
                        <dt>{ui("Sau khi sửa")}</dt>
                        <dd>{after}</dd>
                      </div>
                    </dl>
                  </div>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
    </details>
  );
}
