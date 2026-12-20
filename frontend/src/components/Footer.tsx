import type { AppRoute } from './Header';

export function Footer({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const link = (label: string, route: AppRoute) => (
    <button
      type="button"
      onClick={() => onNavigate(route)}
      className="text-left text-sm text-[#586059] transition-colors hover:text-[#1E4D3B] hover:underline underline-offset-4"
    >
      {label}
    </button>
  );

  return (
    <footer className="mt-20 border-t border-[#E5E0D7] bg-[#F4F1EA] print:hidden">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        <div>
          <div className="group relative inline-flex items-center gap-2.5">
            <img
              src="/pawpath-icon.jpg"
              alt="PawPath icon"
              className="h-8 w-8 rounded-lg border border-[#D8D3C8] object-cover object-top shrink-0 transition-all duration-300 ease-out group-hover:scale-125 group-hover:border-[#1E4D3B]/50 group-hover:shadow-md"
            />
            <span className="font-display text-xl font-semibold text-[#1E4D3B]">PawPath</span>

            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-full left-0 z-50 mb-3 w-40 origin-bottom-left scale-90 translate-y-1.5 rounded-2xl border border-[#DDD7CB] bg-[#FAF8F4] p-2 opacity-0 shadow-xl ring-1 ring-[#1E4D3B]/5 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-100 group-hover:translate-y-0 group-hover:opacity-100"
            >
              <img
                src="/pawpath-icon.jpg"
                alt=""
                className="aspect-square w-full rounded-xl border border-[#E5E0D7] object-cover object-top"
              />
            </span>
          </div>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#586059]">
            Helping people connect with trustworthy animal shelters and make thoughtful, informed adoption decisions.
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <h3 className="text-sm font-semibold text-[#1F2421]">Discover</h3>
          {link('Browse adoptable pets', 'directory')}
          {link('Participating shelters', 'shelters')}
          {link('Preference matcher', 'match')}
          {link('Care guides', 'guides')}
        </div>

        <div className="flex flex-col gap-2.5">
          <h3 className="text-sm font-semibold text-[#1F2421]">Workspaces</h3>
          {link('Adopter account', 'account')}
          {link('Shelter portal', 'shelter_portal')}
          {link('Admin moderation', 'admin')}
          {link('Setup instructions', 'setup')}
        </div>

        <div className="flex flex-col gap-2.5">
          <h3 className="text-sm font-semibold text-[#1F2421]">Trust &amp; Policies</h3>
          {link('About PawPath', 'about')}
          {link('Privacy policy', 'privacy')}
          {link('Terms of use', 'terms')}
          {link('Contact or report a listing', 'report')}
        </div>
      </div>

      <div className="border-t border-[#E5E0D7]">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-[#586059] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>Demo shelters, pets, and guides are clearly marked as sample data with fictional contact details.</span>
          <span>Educational content is not a substitute for veterinary care.</span>
        </div>
      </div>
    </footer>
  );
}
