import { CheckCircle2, Clock, ExternalLink, Mail, MapPin, Phone } from 'lucide-react';
import { normalizeAreaKey, resolveBranchZones } from '../lib/locationCoverage';
import { formatCurrency } from '../lib/pricing';
import type {
  Branch,
  PageRoute,
  SelectedLocation,
  StorefrontSettings,
} from '../types/restaurant';
import { SafeImage } from './SafeImage';

interface LocationsPageProps {
  branches: Branch[];
  settings: StorefrontSettings;
  selectedLocation: SelectedLocation | null;
  onNavigate: (route: PageRoute) => void;
}

export function LocationsPage({
  branches,
  settings,
  selectedLocation,
  onNavigate,
}: LocationsPageProps) {
  const normCity = selectedLocation?.displayCity.trim().toLowerCase() ?? '';
  const normAreaKey = normalizeAreaKey(selectedLocation?.displayArea ?? '');
  const activeBranches = branches.filter((b) => b.isActive !== false);

  return (
    <div className="bg-zinc-50 min-h-screen">
      <section className="bg-zinc-950 text-white py-16 border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-xs uppercase tracking-[0.2em] text-red-500 font-semibold font-sans mb-3">
            Visit Our Kitchens
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-white mb-4">
            Branch Locations &amp; Delivery Zones
          </h1>
          <p className="text-sm sm:text-base text-zinc-300 max-w-2xl leading-relaxed">
            Dine beside our wood-fired brick ovens, pick up directly, or check
            which neighborhood delivery zones and area delivery fees apply at each branch.
          </p>
        </div>
      </section>

      <section className="py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {activeBranches.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-xl p-12 text-center space-y-3">
              <h2 className="font-display text-2xl font-semibold text-zinc-950">
                No Active Branches Available Right Now
              </h2>
              <p className="text-sm text-zinc-600 max-w-md mx-auto">
                All branches are temporarily closed or updating schedules. Please check back shortly.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {activeBranches.map((branch) => {
                const enabledZones = resolveBranchZones(branch).filter(
                  (z) => z.enabled !== false,
                );
                const coversSelected =
                  Boolean(normCity && normAreaKey) &&
                  branch.deliveryEnabled &&
                  branch.city.trim().toLowerCase() === normCity &&
                  enabledZones.some(
                    (z) => normalizeAreaKey(z.name) === normAreaKey,
                  );

                return (
                  <article
                    key={branch.id}
                    className={`flex flex-col justify-between bg-white border rounded-xl overflow-hidden ${
                      coversSelected ? 'border-red-600' : 'border-zinc-200'
                    }`}
                  >
                    {branch.imageUrl && (
                      <div className="aspect-[16/9] bg-zinc-950 overflow-hidden">
                        <SafeImage
                          src={branch.imageUrl}
                          alt={branch.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}

                    <div className="flex-1 flex flex-col justify-between p-7 space-y-6">
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 font-medium">
                          <span>{branch.city}</span>
                          {branch.isPrimary && (
                            <>
                              <span aria-hidden="true">&middot;</span>
                              <span className="text-red-700 font-semibold">
                                Flagship Kitchen
                              </span>
                            </>
                          )}
                          {coversSelected && (
                            <>
                              <span aria-hidden="true">&middot;</span>
                              <span className="inline-flex items-center gap-1 text-red-700 font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                Delivers to {selectedLocation?.displayArea}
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
                          {branch.email && (
                            <p className="flex items-center gap-2.5">
                              <Mail
                                className="w-4 h-4 text-red-600 shrink-0"
                                aria-hidden="true"
                              />
                              <a
                                href={`mailto:${branch.email}`}
                                className="hover:text-zinc-950 truncate"
                              >
                                {branch.email}
                              </a>
                            </p>
                          )}
                          <p className="flex items-center gap-2.5">
                            <Clock
                              className="w-4 h-4 text-red-600 shrink-0"
                              aria-hidden="true"
                            />
                            <span>{branch.hours}</span>
                          </p>
                        </div>

                        <div className="pt-3 border-t border-zinc-100 text-xs text-zinc-600 space-y-1.5">
                          <p className="font-semibold text-zinc-900">
                            {branch.deliveryEnabled
                              ? `Delivery Zones (~${branch.estimatedDeliveryMins} min)`
                              : 'Pickup & Dine-In Only'}
                          </p>
                          {branch.deliveryEnabled && enabledZones.length > 0 ? (
                            <div className="space-y-1">
                              {enabledZones.map((zone) => (
                                <div
                                  key={zone.id}
                                  className="flex items-center justify-between text-zinc-600"
                                >
                                  <span>{zone.name}</span>
                                  <span className="font-mono tabular-nums text-zinc-800">
                                    {zone.deliveryFee === 0
                                      ? 'Free'
                                      : formatCurrency(zone.deliveryFee, settings.currencySymbol)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-zinc-400">
                              No active home delivery zones assigned.
                            </p>
                          )}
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
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
