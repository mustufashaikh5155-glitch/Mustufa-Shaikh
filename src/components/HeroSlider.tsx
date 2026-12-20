import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { DEFAULT_HERO_SLIDES } from '../data/seedCatalog';
import type { HeroSlide, PageRoute } from '../types/restaurant';
import { SafeImage } from './SafeImage';

interface HeroSliderProps {
  slides?: HeroSlide[];
  hasCartItems: boolean;
  onNavigate: (route: PageRoute) => void;
}

export function HeroSlider({ slides, hasCartItems, onNavigate }: HeroSliderProps) {
  const activeSlides = slides && slides.length > 0 ? slides : DEFAULT_HERO_SLIDES;
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const totalSlides = activeSlides.length;
  const safeIndex = activeIndex % totalSlides;

  const goToNext = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % totalSlides);
  }, [totalSlides]);

  const goToPrev = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + totalSlides) % totalSlides);
  }, [totalSlides]);

  useEffect(() => {
    if (isPaused || totalSlides <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % totalSlides);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [isPaused, totalSlides]);

  const currentSlide = activeSlides[safeIndex];

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured promotions"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') goToPrev();
        if (e.key === 'ArrowRight') goToNext();
      }}
      className="relative w-full overflow-hidden bg-zinc-950 text-white border-b border-zinc-800"
    >
      {/* Dynamic crimson / obsidian brand backdrop */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 transition-colors duration-500 ${
          currentSlide.accentTone === 'crimson'
            ? 'bg-gradient-to-br from-[#8E1116] via-[#B91C1C] to-[#121214]'
            : 'bg-gradient-to-br from-[#141416] via-[#7F1D1D] to-[#0B0B0C]'
        }`}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(0,0,0,0.18)_0%,rgba(0,0,0,0.65)_100%)]"
      />

      <div className="relative max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-14 lg:py-16">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentSlide.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-1 lg:grid-cols-12 items-center gap-8 lg:gap-6 min-h-[430px] lg:min-h-[480px]"
          >
            {/* Left Side Photography (Desktop) */}
            <div className="hidden lg:block lg:col-span-3 xl:col-span-3">
              <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden shadow-2xl shadow-black/60 border border-white/15 bg-zinc-950 -rotate-2 transition-transform duration-300 hover:rotate-0">
                <SafeImage
                  src={currentSlide.leftImage}
                  alt={currentSlide.leftAlt}
                  className="w-full h-full object-cover object-center"
                />
              </div>
            </div>

            {/* Center Promotional Branding & Call to Action */}
            <div className="lg:col-span-6 text-center px-2 sm:px-8 lg:px-6 space-y-5 z-10">
              <p className="text-xs uppercase tracking-[0.22em] text-white/85 font-semibold font-sans">
                {currentSlide.kicker}
              </p>

              <h1 className="font-display text-4xl sm:text-5xl xl:text-[3.65rem] font-semibold tracking-tight text-white leading-[1.07] text-balance max-w-2xl mx-auto">
                {currentSlide.heading}
              </h1>

              <p className="text-sm sm:text-base lg:text-lg text-white/90 leading-relaxed max-w-xl mx-auto">
                {currentSlide.description}
              </p>

              <p className="text-xs sm:text-sm font-medium text-white/80 tracking-wide">
                {currentSlide.offerNote}
              </p>

              <div className="pt-2 flex flex-wrap items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate(hasCartItems ? 'order' : 'menu')}
                  className="inline-flex items-center gap-2 px-7 py-3.5 bg-white hover:bg-zinc-950 text-red-700 hover:text-white text-sm font-bold rounded-lg shadow-lg shadow-black/25 transition-colors min-h-[44px] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <span>Order Now</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('menu')}
                  className="inline-flex items-center gap-2 px-6 py-3.5 border border-white/45 hover:border-white bg-black/25 hover:bg-black/45 text-white text-sm font-semibold rounded-lg transition-colors min-h-[44px] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <span>Explore Menu</span>
                </button>
              </div>
            </div>

            {/* Right Side Photography (Desktop) */}
            <div className="hidden lg:block lg:col-span-3 xl:col-span-3">
              <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden shadow-2xl shadow-black/60 border border-white/15 bg-zinc-950 rotate-2 transition-transform duration-300 hover:rotate-0">
                <SafeImage
                  src={currentSlide.rightImage}
                  alt={currentSlide.rightAlt}
                  className="w-full h-full object-cover object-center"
                />
              </div>
            </div>

            {/* Mobile & Tablet Side-by-Side Unstretched Showcase */}
            <div className="lg:hidden grid grid-cols-2 gap-3 sm:gap-5 max-w-2xl mx-auto w-full pt-2">
              <div className="aspect-[4/3] w-full rounded-xl overflow-hidden border border-white/15 bg-zinc-950 shadow-xl">
                <SafeImage
                  src={currentSlide.leftImage}
                  alt={currentSlide.leftAlt}
                  className="w-full h-full object-cover object-center"
                />
              </div>
              <div className="aspect-[4/3] w-full rounded-xl overflow-hidden border border-white/15 bg-zinc-950 shadow-xl">
                <SafeImage
                  src={currentSlide.rightImage}
                  alt={currentSlide.rightAlt}
                  className="w-full h-full object-cover object-center"
                />
              </div>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Bottom Slide Controls & Navigation Arrows */}
        <div className="mt-8 pt-5 border-t border-white/15 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            {activeSlides.map((slide, index) => {
              const active = index === safeIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setActiveIndex(index)}
                  aria-label={`Go to slide ${index + 1}: ${slide.heading}`}
                  aria-current={active ? 'true' : undefined}
                  className="py-2 px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded"
                >
                  <span
                    className={`block h-1.5 rounded-full transition-all duration-200 ${
                      active ? 'w-10 bg-white' : 'w-4 bg-white/35 hover:bg-white/65'
                    }`}
                  />
                </button>
              );
            })}
            <span className="ml-2 font-mono tabular-nums text-xs text-white/75">
              0{safeIndex + 1} / 0{totalSlides}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goToPrev}
              aria-label="Previous promotional slide"
              className="w-11 h-11 inline-flex items-center justify-center rounded-lg border border-white/30 bg-black/30 hover:bg-white hover:text-zinc-950 text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goToNext}
              aria-label="Next promotional slide"
              className="w-11 h-11 inline-flex items-center justify-center rounded-lg border border-white/30 bg-black/30 hover:bg-white hover:text-zinc-950 text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
