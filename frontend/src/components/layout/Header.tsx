import { useEffect, useState } from "react";
import { NavTabs, type NavItem } from "./NavTabs";
import { Link, usePath } from "../../router";

const MenuIcon = (
  <svg className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
    <path fillRule="evenodd" d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" />
  </svg>
);
const CloseIcon = (
  <svg className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
    <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
  </svg>
);

export function Header({ items }: { items: NavItem[] }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const path = usePath();

  // Close the mobile menu whenever the route changes.
  useEffect(() => setMenuOpen(false), [path]);

  return (
    <header className="sticky top-0 z-40 border-b border-ink-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white">
            <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path
                fillRule="evenodd"
                d="M4 2a2 2 0 00-2 2v12a2 2 0 002 2h8a2 2 0 002-2V7.414A2 2 0 0013.414 6L10 2.586A2 2 0 008.586 2H4zm5 1.5V6a1 1 0 001 1h2.5L9 3.5zM5 11a1 1 0 100 2h6a1 1 0 100-2H5zm0 3a1 1 0 100 2h4a1 1 0 100-2H5z"
                clipRule="evenodd"
              />
            </svg>
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold uppercase tracking-wide text-ink-900">
              Генератор исполнительной документации
            </h1>
            <p className="hidden truncate text-xs text-ink-400 sm:block">
              Формирование актов, реестров и приказов
            </p>
          </div>
        </div>

        <div className="hidden lg:block">
          <NavTabs items={items} />
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          className="shrink-0 rounded-lg p-2 text-ink-500 hover:bg-ink-100 hover:text-ink-700 lg:hidden"
          aria-expanded={menuOpen}
          aria-label={menuOpen ? "Закрыть меню" : "Открыть меню"}
        >
          {menuOpen ? CloseIcon : MenuIcon}
        </button>
      </div>

      {menuOpen && (
        <nav className="border-t border-ink-200 bg-white px-4 py-2 lg:hidden">
          <div className="flex flex-col gap-1">
            {items.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={[
                  "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  item.active ? "bg-brand-50 text-brand-700" : "text-ink-500 hover:bg-ink-100 hover:text-ink-700",
                ].join(" ")}
              >
                {item.icon}
                {item.label}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
