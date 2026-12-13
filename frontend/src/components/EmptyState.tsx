import { Empty } from "antd";
import type { ReactNode } from "react";

type EmptyStateProps = {
  title: string;
  description?: string;
  extra?: ReactNode;
};

export function EmptyState({ title, description, extra }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={
          <div>
            <p className="m-0 text-sm font-semibold text-[var(--ink)]">{title}</p>
            {description ? <p className="m-0 mt-1 text-sm text-[var(--muted)]">{description}</p> : null}
          </div>
        }
      />
      {extra ? <div className="mt-3">{extra}</div> : null}
    </div>
  );
}
