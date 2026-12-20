import { Clock, Mail, MapPin, Phone } from 'lucide-react';
import { formatBranchHoursSummary } from '../lib/locationCoverage';
import type { Branch, PageRoute, StorefrontSettings } from '../types/restaurant';

interface FooterProps {
  settings: StorefrontSettings;
  branches: Branch[];
  selectedBranchId?: string;
  onNavigate: (route: PageRoute) => void;
}

export function Footer({
  settings,
  branches,
  selectedBranchId,
  onNavigate,
}: FooterProps) {
  const activeBranches = branches.filter((b) => b.isActive !== false);
  const defaultBranch =
    activeBranches.find((b) => b.isPrimary) ?? activeBranches[0];
  const selectedBranch = selectedBranchId
    ? activeBranches.find((b) => b.id === selectedBranchId)
    : undefined;
  const displayBranch = selectedBranch ?? defaultBranch;

  const branchAddress = displayBranch?.address?.trim() ?? '';
  const branchHours =
    displayBranch?.hours?.trim() ||
    (displayBranch?.openingTime?.trim() && displayBranch?.closingTime?.trim()
      ? formatBranchHoursSummary(
          displayBranch.openingTime,
          displayBranch.closingTime,
          displayBranch.operatingDays ?? [],
        )
      : '');
  const branchEmail = displayBranch?.email?.trim() ?? '';
  const branchPhone = displayBranch?.phone?.trim() ?? '';

  return (
    <footer className="bg-zinc-950 text-zinc-300 border-t border-zinc-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5 space-y-4">
            <div className="flex items-center gap-3">
              {settings.logoUrl ? (
                <img
                  src={settings.logoUrl}
                  alt={`${settings.brandName} logo`}
                  className="w-9 h-9 rounded-md object-cover border border-white/15"
                />
              ) : null}
              <h2 className="font-display text-2xl font-semibold text-white">
                {settings.brandName}
              </h2>
            </div>
            <p className="text-sm text-zinc-400 leading-relaxed max-w-md">
              {settings.tagline} Hand-stretched 72-hour fermented sourdough, DOP
              San Marzano tomatoes, and oak-fired baking across our kitchens.
            </p>
            <div className="pt-2 space-y-2 text-sm text-zinc-400">
              {branchAddress && (
                <p className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-red-500 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{branchAddress}</span>
                </p>
              )}
              {branchHours && (
                <p className="flex items-center gap-2.5">
                  <Clock className="w-4 h-4 text-red-500 shrink-0" aria-hidden="true" />
                  <span>{branchHours}</span>
                </p>
              )}
              {branchEmail && (
                <p className="flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-red-500 shrink-0" aria-hidden="true" />
                  <a
                    href={`mailto:${branchEmail}`}
                    className="hover:text-white transition-colors"
                  >
                    {branchEmail}
                  </a>
                </p>
              )}
              {branchPhone && (
                <p className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-red-500 shrink-0" aria-hidden="true" />
                  <a
                    href={`tel:${branchPhone.replace(/[^+\d]/g, '')}`}
                    className="hover:text-white transition-colors tabular-nums"
                  >
                    {branchPhone}
                  </a>
                </p>
              )}
            </div>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs uppercase tracking-[0.16em] text-zinc-400 font-semibold font-sans">
              Explore
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home')}
                  className="hover:text-white transition-colors"
                >
                  Home
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('menu')}
                  className="hover:text-white transition-colors"
                >
                  Full Menu &amp; Deals
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('about')}
                  className="hover:text-white transition-colors"
                >
                  Our Story &amp; Craft
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('locations')}
                  className="hover:text-white transition-colors"
                >
                  Branch Locations
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('order')}
                  className="hover:text-white transition-colors"
                >
                  Online Ordering
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-3">
            <h3 className="text-xs uppercase tracking-[0.16em] text-zinc-400 font-semibold font-sans">
              Connect &amp; Management
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('contact')}
                  className="hover:text-white transition-colors"
                >
                  Contact Us
                </button>
              </li>
              <li>
                <a
                  href={`https://wa.me/${settings.whatsappNumber.replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white transition-colors"
                >
                  WhatsApp Concierge
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="hover:text-white transition-colors"
                >
                  Admin Dashboard
                </button>
              </li>
            </ul>

            <div className="pt-4 border-t border-zinc-800/80 flex items-center gap-5 text-xs text-zinc-400">
              <a
                href="https://instagram.com"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white transition-colors"
              >
                Instagram
              </a>
              <a
                href="https://facebook.com"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white transition-colors"
              >
                Facebook
              </a>
              <a
                href="https://x.com"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white transition-colors"
              >
                X / Twitter
              </a>
            </div>
          </div>
        </div>

        <div className="mt-12 pt-8 border-t border-zinc-800/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-zinc-500">
          <p>
            &copy; {new Date().getFullYear()} {settings.brandName}. All rights
            reserved.
          </p>
          <p>Wood-Fired Artisanal Kitchen · Dine-In &amp; Express Delivery</p>
        </div>
      </div>
    </footer>
  );
}
