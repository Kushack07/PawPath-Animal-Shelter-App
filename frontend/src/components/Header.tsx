import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { UserProfile } from '../types';

export type AppRoute =
  | 'home'
  | 'directory'
  | 'pet'
  | 'shelters'
  | 'guides'
  | 'match'
  | 'account'
  | 'shelter_portal'
  | 'admin'
  | 'about'
  | 'privacy'
  | 'terms'
  | 'report'
  | 'setup';

interface HeaderProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  user: UserProfile | null;
}

const NAV_ITEMS: { label: string; route: AppRoute }[] = [
  { label: 'Adopt', route: 'directory' },
  { label: 'Shelters', route: 'shelters' },
  { label: 'Care Guides', route: 'guides' },
  { label: 'Match', route: 'match' },
  { label: 'About', route: 'about' },
];

export function Header({ route, onNavigate, user }: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const go = (next: AppRoute) => {
    setMobileOpen(false);
    onNavigate(next);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5E0D7] bg-[#FAF8F4]/95 backdrop-blur-sm print:hidden">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
        <div className="relative flex items-center gap-2.5 shrink-0">
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              go('home');
            }}
            className="group relative inline-flex items-center gap-2.5 font-display text-2xl font-semibold tracking-tight text-[#1E4D3B] whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E4D3B]/40 rounded-lg"
          >
            <img
              src="/pawpath-icon.jpg"
              alt="PawPath icon"
              className="h-9 w-9 rounded-lg border border-[#D8D3C8] object-cover object-top shadow-sm shrink-0 transition-all duration-300 ease-out group-hover:scale-115 group-hover:border-[#1E4D3B]/50 group-hover:shadow-md group-focus-visible:scale-115"
            />
            <span>PawPath</span>

            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-full z-50 mt-3 w-48 origin-top-left scale-90 -translate-y-1.5 rounded-2xl border border-[#DDD7CB] bg-[#FAF8F4] p-2.5 opacity-0 shadow-xl ring-1 ring-[#1E4D3B]/5 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-100 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:scale-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100"
            >
              <img
                src="/pawpath-icon.jpg"
                alt=""
                className="aspect-square w-full rounded-xl border border-[#E5E0D7] object-cover object-top shadow-inner"
              />
              <span className="mt-2 block text-center font-display text-sm font-semibold leading-tight text-[#1E4D3B]">
                PawPath
              </span>
              <span className="block text-center font-sans text-[11px] font-medium tracking-normal text-[#586059]">
                Find your new best friend
              </span>
            </span>
          </a>
        </div>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-7 md:flex"
        >
          {NAV_ITEMS.map((item) => {
            const active =
              route === item.route || (item.route === 'directory' && route === 'pet');
            return (
              <a
                key={item.route}
                href={`#${item.route}`}
                onClick={(e) => {
                  e.preventDefault();
                  go(item.route);
                }}
                className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors underline-offset-8 ${
                  active
                    ? 'text-[#1E4D3B] underline decoration-2'
                    : 'text-[#4F5851] hover:text-[#1E4D3B] hover:underline'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => go('account')}
            className="hidden rounded-lg bg-[#1E4D3B] px-4 py-2 text-sm font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#173D2E] md:inline-flex"
          >
            {user ? 'Account' : 'Sign in'}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E5E0D7] bg-white text-[#1F2421] md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-[#E5E0D7] bg-[#FAF8F4] px-4 py-4 md:hidden"
        >
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.route}
                type="button"
                onClick={() => go(item.route)}
                className={`min-h-[44px] rounded-lg px-3 text-left text-base font-medium transition-colors ${
                  route === item.route
                    ? 'bg-[#EBF2EE] text-[#1E4D3B]'
                    : 'text-[#1F2421] hover:bg-[#F2EFE9]'
                }`}
              >
                {item.label}
              </button>
            ))}
            <hr className="my-2 border-[#E5E0D7]" />
            <button
              type="button"
              onClick={() => go('shelter_portal')}
              className="min-h-[44px] rounded-lg px-3 text-left text-sm font-medium text-[#4F5851] hover:bg-[#F2EFE9]"
            >
              Shelter Portal
            </button>
            <button
              type="button"
              onClick={() => go('admin')}
              className="min-h-[44px] rounded-lg px-3 text-left text-sm font-medium text-[#4F5851] hover:bg-[#F2EFE9]"
            >
              Admin Dashboard
            </button>
            <button
              type="button"
              onClick={() => go('account')}
              className="mt-2 min-h-[44px] rounded-lg bg-[#1E4D3B] px-4 text-center text-sm font-medium text-white hover:bg-[#173D2E]"
            >
              {user ? 'My Account' : 'Sign in'}
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}
