"use client";

import { useLayoutEffect } from "react";

function applyTheme(light: boolean) {
  document.documentElement.classList.toggle("light-mode", light);
  document.documentElement.style.colorScheme = light ? "light" : "dark";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", light ? "#f3efe4" : "#07141c");
}

export function ThemeSync() {
  useLayoutEffect(() => {
    try {
      applyTheme(localStorage.getItem("theme") === "light");
    } catch {
      applyTheme(false);
    }
  }, []);
  return null;
}

export function ThemeToggle() {
  return (
    <button
      type="button"
      className="rounded-full border border-border bg-raised px-3 py-1 text-sm hover:border-accent"
      onClick={() => {
        const next = !document.documentElement.classList.contains("light-mode");
        applyTheme(next);
        try {
          localStorage.setItem("theme", next ? "light" : "dark");
        } catch {
          /* private mode */
        }
      }}
    >
      <span className="when-dark">Light mode</span>
      <span className="when-light">Dark mode</span>
    </button>
  );
}
