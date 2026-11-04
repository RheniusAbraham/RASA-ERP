"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type Theme = "light" | "dark";

/** The sun/moon switch in the sidebar. The choice is saved; the first visit follows the computer's setting. */
export default function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("light");

  // the page script already set the attribute before painting: read it back
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  }, []);

  const choose = (next: Theme) => {
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {
      // private window: the choice just isn't remembered
    }
  };

  return (
    <div className="theme-toggle">
      <button type="button" className={`theme-btn${theme === "light" ? " active" : ""}`} aria-label="Light mode" title="Light mode" aria-pressed={theme === "light"} onClick={() => choose("light")}>
        <Sun size={14} strokeWidth={1.75} />
      </button>
      <button type="button" className={`theme-btn${theme === "dark" ? " active" : ""}`} aria-label="Dark mode" title="Dark mode" aria-pressed={theme === "dark"} onClick={() => choose("dark")}>
        <Moon size={14} strokeWidth={1.75} />
      </button>
    </div>
  );
}
