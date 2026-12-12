import { ArrowRight } from 'lucide-react';
import { ABOUT_OVEN_IMAGE_URL } from '../data/seedCatalog';
import type { PageRoute, StorefrontSettings } from '../types/restaurant';
import { SafeImage } from './SafeImage';

interface AboutPageProps {
  settings: StorefrontSettings;
  onNavigate: (route: PageRoute) => void;
}

export function AboutPage({ settings, onNavigate }: AboutPageProps) {
  return (
    <div className="bg-white">
      <section className="bg-zinc-950 text-white py-16 border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-xs uppercase tracking-[0.2em] text-red-500 font-semibold font-sans mb-3">
            Our Heritage & Craft
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-white max-w-2xl text-balance">
            Respect for Dough, Fire, and Harvest.
          </h1>
        </div>
      </section>

      {/* Story Split */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
            <div className="lg:col-span-6 space-y-6 flex flex-col justify-center">
              <p className="text-xs uppercase tracking-[0.2em] text-red-700 font-semibold font-sans">
                01. Restaurant Story
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-zinc-950 tracking-tight">
                Born in a single brick hearth, built for modern cities.
              </h2>
              <p className="text-base text-zinc-600 leading-relaxed">
                {settings.brandName} opened in 2018 with a quiet conviction: great
                pizza requires patience, not shortcuts. Our founding pizzaioli
                spent two years calibrating hydration ratios and wild sourdough
                starters to achieve a crust that blisters cleanly in ninety
                seconds yet stays crisp from first slice to final bite.
              </p>
              <p className="text-base text-zinc-600 leading-relaxed">
                Today, every {settings.brandName} kitchen still mixes dough in
                small batches each morning, fermenting it cold for three full
                days before stretching each pie strictly by hand.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('menu')}
                  className="inline-flex items-center gap-2 px-5 py-3 bg-zinc-950 hover:bg-red-700 text-white text-sm font-semibold rounded-lg transition-colors"
                >
                  <span>Taste the Craft</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[360px] rounded-xl overflow-hidden bg-zinc-950">
                <SafeImage
                  src={ABOUT_OVEN_IMAGE_URL}
                  alt="Master pizzaiolo baking pizza inside Pizza House wood-fired brick oven"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Our Ingredients */}
      <section className="py-20 bg-zinc-50 border-y border-zinc-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-xl space-y-2 mb-12">
            <p className="text-xs uppercase tracking-[0.2em] text-red-700 font-semibold font-sans">
              02. Our Ingredients
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-zinc-950 tracking-tight">
              Three Non-Negotiable Foundations
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="p-8 bg-white border border-zinc-200 rounded-xl space-y-3">
              <span className="font-mono text-xs text-red-700 font-semibold">
                01
              </span>
              <h3 className="font-display text-xl font-semibold text-zinc-950">
                Stone-Milled Tipo 00 Flour
              </h3>
              <p className="text-sm text-zinc-600 leading-relaxed">
                Unbleached Italian wheat milled for high elasticity and delicate
                mineral sweetness, hydrated to 68% with filtered spring water.
              </p>
            </div>

            <div className="p-8 bg-white border border-zinc-200 rounded-xl space-y-3">
              <span className="font-mono text-xs text-red-700 font-semibold">
                02
              </span>
              <h3 className="font-display text-xl font-semibold text-zinc-950">
                DOP San Marzano Tomatoes
              </h3>
              <p className="text-sm text-zinc-600 leading-relaxed">
                Grown in the volcanic soil south of Mount Vesuvius and crushed
                raw with sea salt so the oven concentrates their natural brightness.
              </p>
            </div>

            <div className="p-8 bg-white border border-zinc-200 rounded-xl space-y-3">
              <span className="font-mono text-xs text-red-700 font-semibold">
                03
              </span>
              <h3 className="font-display text-xl font-semibold text-zinc-950">
                Fior di Latte & Burrata
              </h3>
              <p className="text-sm text-zinc-600 leading-relaxed">
                Delivered chilled daily from partner creameries, torn by hand so
                every slice balances rich creaminess with clean herbal finish.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Quality Standards */}
      <section className="py-20 bg-zinc-950 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-xl space-y-2 mb-12">
            <p className="text-xs uppercase tracking-[0.2em] text-red-500 font-semibold font-sans">
              03. Our Quality Standards
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-white tracking-tight">
              Precision in Every Bake
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="p-8 border border-zinc-800 rounded-xl space-y-2">
              <p className="font-mono tabular-nums text-3xl font-semibold text-red-500">
                485&deg;C
              </p>
              <h3 className="font-display text-lg font-semibold text-white">
                Seasoned Oak Hearth
              </h3>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Infrared surface calibration before every service ensures uniform
                leopard charring without scorching.
              </p>
            </div>

            <div className="p-8 border border-zinc-800 rounded-xl space-y-2">
              <p className="font-mono tabular-nums text-3xl font-semibold text-red-500">
                Zero
              </p>
              <h3 className="font-display text-lg font-semibold text-white">
                Mechanical Sheeters or Freezers
              </h3>
              <p className="text-sm text-zinc-400 leading-relaxed">
                We never freeze dough or roll crusts mechanically; every rim is
                formed manually to protect fermentation air pockets.
              </p>
            </div>

            <div className="p-8 border border-zinc-800 rounded-xl space-y-2">
              <p className="font-mono tabular-nums text-3xl font-semibold text-red-500">
                &lt; 30 min
              </p>
              <h3 className="font-display text-lg font-semibold text-white">
                Thermal Box Dispatch
              </h3>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Vented breathable corrugated boxes keep wood-fired crusts crisp
                during express local delivery.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
