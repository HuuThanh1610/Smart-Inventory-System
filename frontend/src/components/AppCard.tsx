import type { HTMLAttributes, ReactNode } from "react";

type AppCardProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
  padding?: "none" | "sm" | "md";
};

export function AppCard({ children, className, padding = "md", ...rest }: AppCardProps) {
  const pad = padding === "none" ? "p-0" : padding === "sm" ? "p-4" : "p-5";
  return (
    <div className={`app-card ${pad} ${className ?? ""}`} {...rest}>
      {children}
    </div>
  );
}
