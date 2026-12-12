import { Clock, ExternalLink, MapPin, Phone } from 'lucide-react';
import type { Branch, PageRoute } from '../types/restaurant';

interface LocationsPageProps {
  branches: Branch[];
  onNavigate: (route: PageRoute) => void;
}

export function LocationsPage({ branches, onNavigate }: LocationsPageProps) {
  return (
    <div className="bg-zinc-50 min-h-screen">
      <section className="bg-zinc-950 text-white py-16 border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-xs uppercase tracking-[0.2em] text-red-500 font-semibold font-sans mb-3">
            Visit Our Kitchens
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-white mb-4">
            Branch Locations
          </h1>
          <p className="text-sm sm:text-base text-zinc-300 max-w-2xl leading-relaxed">
            Dine beside our wood-fired brick ovens or pick up directly from
            your nearest neighborhood kitchen.
          </p>
        </div>
      </section>

      <section className="py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {branches.map((branch) => (
              <article
                key={branch.id}
                className="flex flex-col justify-between bg-white border border-zinc-200 rounded-xl p-7 space-y-6"
              >
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-xs text-zinc-500 font-medium">
                    <span>{branch.city}</span>
                    {branch.isPrimary && (
                      <>
                        <span aria-hidden="true">&middot;</span>
                        <span className="text-red-700 font-semibold">
                          Flagship Kitchen
                        </span>
                      </>
                    )}
                  </div>

                  <h2 className="font-display text-2xl font-semibold text-zinc-950">
                    {branch.name}
                  </h2>

                  <div className="space-y-3 text-sm text-zinc-600">
                    <p className="flex items-start gap-2.5">
                      <MapPin
                        className="w-4 h-4 text-red-600 mt-0.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{branch.address}</span>
                    </p>
                    <p className="flex items-center gap-2.5">
                      <Phone
                        className="w-4 h-4 text-red-600 shrink-0"
                        aria-hidden="true"
                      />
                      <a
                        href={`tel:${branch.phone.replace(/[^+\d]/g, '')}`}
                        className="hover:text-zinc-950 font-mono tabular-nums"
                      >
                        {branch.phone}
                      </a>
                    </p>
                    <p className="flex items-center gap-2.5">
                      <Clock
                        className="w-4 h-4 text-red-600 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{branch.hours}</span>
                    </p>
                  </div>
                </div>

                <div className="pt-5 border-t border-zinc-200 flex items-center gap-3">
                  <a
                    href={branch.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-zinc-950 hover:bg-red-700 text-white text-xs font-semibold rounded-lg transition-colors min-h-[40px]"
                  >
                    <span>Google Maps</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    onClick={() => onNavigate('order')}
                    className="px-4 py-2.5 border border-zinc-300 hover:border-zinc-950 text-zinc-900 text-xs font-semibold rounded-lg transition-colors min-h-[40px]"
                  >
                    Order Here
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
