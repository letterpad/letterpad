"use client";

import { createContext, ReactNode, useContext } from "react";
import { createPortal } from "react-dom";

export const WorkspaceHeaderTarget = createContext<HTMLElement | null>(null);

export function WorkspacePageHeader({
  title,
  extra,
  actions,
  children,
}: {
  title: ReactNode;
  extra?: ReactNode[];
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const target = useContext(WorkspaceHeaderTarget);
  const header = (
    <>
      <h1>{title}</h1>
      <div className="sr-only">{children}</div>
      {(extra || actions) && (
        <div className="workspace-page-actions">
          {extra}
          {actions}
        </div>
      )}
    </>
  );
  return target ? (
    createPortal(header, target)
  ) : (
    <div className="sr-only">
      <h1>{title}</h1>
      {children}
    </div>
  );
}
