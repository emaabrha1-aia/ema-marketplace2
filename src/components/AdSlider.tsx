import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { AdvertisementSlide, Language } from '../types/marketplace';
import { DEFAULT_ADVERTISEMENTS } from '../data/ethiopia';
import { isSafeHttpOrHashUrl } from '../lib/contentModeration';

interface AdSliderProps {
  slides: AdvertisementSlide[];
  lang: Language;
  onActionLink: (linkUrl: string) => void;
}

export const AdSlider: React.FC<AdSliderProps> = ({ slides, lang, onActionLink }) => {
  // Always ensure up to 5 ordered enabled slides (filling with defaults if Firestore is empty)
  const displaySlides = useMemo(() => {
    const enabled = slides.filter((s) => s.isEnabled).sort((a, b) => a.slot - b.slot);
    if (enabled.length >= 5) return enabled.slice(0, 5);
    if (enabled.length > 0) return enabled;
    return DEFAULT_ADVERTISEMENTS.map((d) => ({ ...d, createdAt: null, updatedAt: null }));
  }, [slides]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [failedSlideImgs, setFailedSlideImgs] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (activeIndex >= displaySlides.length) {
      setActiveIndex(0);
    }
  }, [displaySlides.length, activeIndex]);

  // Auto-advance every 4 seconds (4000ms)
  useEffect(() => {
    if (paused || displaySlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % displaySlides.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [paused, displaySlides.length]);

  const goPrev = () => {
    setActiveIndex((prev) => (prev - 1 + displaySlides.length) % displaySlides.length);
  };

  const goNext = () => {
    setActiveIndex((prev) => (prev + 1) % displaySlides.length);
  };

  const handleSlideClick = (linkUrl: string) => {
    if (!linkUrl || !isSafeHttpOrHashUrl(linkUrl)) return;
    if (linkUrl.startsWith('#')) {
      onActionLink(linkUrl);
      return;
    }
    // Safe external link navigation inside same tab or anchor
    onActionLink(linkUrl);
  };

  return (
    <section
      aria-label={lang === 'am' ? 'ዋና ማስታወቂያዎች' : 'Featured Marketplace Promotions'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-950 shadow-sm"
    >
      {/* Smooth Horizontal Sliding Track */}
      <div
        className="flex transition-transform duration-700 ease-out"
        style={{ transform: `translateX(-${activeIndex * 100}%)` }}
      >
        {displaySlides.map((slide, idx) => {
          const title = lang === 'am' && slide.titleAm ? slide.titleAm : slide.titleEn;
          const subtitle = lang === 'am' && slide.subtitleAm ? slide.subtitleAm : slide.subtitleEn;
          const cta = lang === 'am' && slide.ctaLabelAm ? slide.ctaLabelAm : slide.ctaLabelEn;

          return (
            <div
              key={slide.id || idx}
              onClick={() => handleSlideClick(slide.linkUrl)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') handleSlideClick(slide.linkUrl);
              }}
              className="relative w-full shrink-0 h-[230px] sm:h-[290px] md:h-[340px] cursor-pointer group select-none"
            >
              {slide.imageUrl && !failedSlideImgs[slide.id || String(idx)] ? (
                <img
                  src={slide.imageUrl}
                  alt={title}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedSlideImgs((prev) => ({ ...prev, [slide.id || String(idx)]: true }))
                  }
                  className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-700"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-950" />
              )}
              <div className="absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-950/55 to-slate-950/15" />

              <div className="absolute inset-0 flex flex-col justify-end sm:justify-center p-6 sm:p-10 md:p-12 max-w-2xl">
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-300 tabular-nums">
                  {String(idx + 1).padStart(2, '0')} / {String(displaySlides.length).padStart(2, '0')}
                </p>
                <h2 className="mt-2 font-display text-xl sm:text-3xl md:text-4xl font-extrabold text-white leading-tight [text-wrap:balance]">
                  {title}
                </h2>
                {subtitle && (
                  <p className="mt-2 text-xs sm:text-sm text-slate-200 leading-relaxed line-clamp-2 max-w-lg">
                    {subtitle}
                  </p>
                )}
                {cta && (
                  <div className="mt-4">
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 group-hover:bg-emerald-500 text-white px-4 py-2 text-xs sm:text-sm font-bold shadow-sm transition-colors">
                      <span>{cta}</span>
                      <ArrowRight className="w-4 h-4" />
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Previous & Next Controls */}
      {displaySlides.length > 1 && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            aria-label={lang === 'am' ? 'ቀዳሚ ማስታወቂያ' : 'Previous slide'}
            className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-slate-950/60 hover:bg-slate-950/85 text-white flex items-center justify-center backdrop-blur-xs border border-white/15 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            aria-label={lang === 'am' ? 'ቀጣይ ማስታወቂያ' : 'Next slide'}
            className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-slate-950/60 hover:bg-slate-950/85 text-white flex items-center justify-center backdrop-blur-xs border border-white/15 transition-colors cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </>
      )}

      {/* Five Navigation Indicators */}
      <div
        className="absolute bottom-3.5 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-slate-950/45 backdrop-blur-xs px-3 py-1.5 rounded-full border border-white/15"
        role="tablist"
        aria-label="Advertisement slide indicators"
      >
        {displaySlides.map((slide, idx) => (
          <button
            key={slide.id || idx}
            type="button"
            role="tab"
            aria-selected={idx === activeIndex}
            aria-label={`Slide ${idx + 1}`}
            onClick={(e) => {
              e.stopPropagation();
              setActiveIndex(idx);
            }}
            className={`h-2 rounded-full transition-all cursor-pointer ${
              idx === activeIndex
                ? 'w-7 bg-emerald-400'
                : 'w-2 bg-white/50 hover:bg-white/80'
            }`}
          />
        ))}
      </div>
    </section>
  );
};
