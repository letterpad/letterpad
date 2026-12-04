import { RefCallback, RefObject, useEffect, useRef, useState } from "react";
import {
  FiExternalLink,
  FiMenu,
  FiMoon,
  FiMoreHorizontal,
  FiSun,
} from "react-icons/fi";
import { useTheme } from "ui/dist/index.mjs";

import FeedbackForm from "./feedback-form";
import { NotificationDropdown } from "../notification-dd/list";
import { ProfileDropdown } from "../profile-dd";

interface Props {
  sidebarVisible: boolean;
  toggleSidebar: () => void;
  toggleRef: RefObject<HTMLButtonElement>;
  headerRef: RefCallback<HTMLDivElement>;
}

export const TopBar = ({
  sidebarVisible,
  toggleSidebar,
  toggleRef,
  headerRef,
}: Props) => {
  const [toolsOpen, setToolsOpen] = useState(false);
  const tools = useRef<HTMLDivElement>(null);
  const toolsToggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!toolsOpen) return;
    const outside = (event: PointerEvent) => {
      if (!tools.current?.contains(event.target as Node)) setToolsOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        setToolsOpen(false);
        toolsToggle.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [toolsOpen]);
  const { theme, toggleTheme } = useTheme();
  const dark = theme === "dark";
  const themeLabel = dark ? "Switch to light theme" : "Switch to dark theme";

  return (
    <header className="workspace-topbar">
      <button
        ref={toggleRef}
        type="button"
        className="workspace-icon-button"
        onClick={toggleSidebar}
        aria-label={sidebarVisible ? "Close navigation" : "Open navigation"}
        aria-expanded={sidebarVisible}
        aria-controls="workspace-sidebar"
        data-testid="menu-open-btn"
      >
        <FiMenu aria-hidden="true" />
      </button>
      <div className="workspace-page-header-slot" ref={headerRef} />
      <div className="workspace-tools-wrapper" ref={tools}>
        <button
          ref={toolsToggle}
          className="workspace-icon-button workspace-more-tools"
          type="button"
          aria-label="More tools"
          aria-expanded={toolsOpen}
          aria-controls="workspace-tools"
          onClick={() => setToolsOpen(!toolsOpen)}
        >
          <FiMoreHorizontal aria-hidden="true" />
        </button>
        <div
          id="workspace-tools"
          className="workspace-tools"
          data-open={toolsOpen}
        >
          <a
            href="https://docs.letterpad.app/"
            target="_blank"
            rel="noreferrer"
            className="workspace-help"
          >
            Help <FiExternalLink aria-hidden="true" />
          </a>
          <FeedbackForm />
          <div className="workspace-utility-group">
            <button
              type="button"
              className="workspace-icon-button"
              aria-label={themeLabel}
              title={themeLabel}
              onClick={toggleTheme}
            >
              {dark ? (
                <FiSun aria-hidden="true" />
              ) : (
                <FiMoon aria-hidden="true" />
              )}
            </button>
            <NotificationDropdown />
            <ProfileDropdown adminPage />
          </div>
        </div>
      </div>
    </header>
  );
};
