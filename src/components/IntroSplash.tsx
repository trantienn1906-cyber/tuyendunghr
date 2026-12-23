import { useEffect, useState } from 'react';
import { INTRO_MASCOT_IMG } from '../types';

interface IntroSplashProps {
  onFinish: () => void;
}

const TITLE_WORDS = ['GOLDEN', 'ARMOR'];

export function IntroSplash({ onFinish }: IntroSplashProps) {
  const [phase, setPhase] = useState<'golden' | 'cnd' | 'exit'>('golden');

  useEffect(() => {
    const t1 = window.setTimeout(() => setPhase('cnd'), 4000);
    const t2 = window.setTimeout(() => setPhase('exit'), 7600);
    const t3 = window.setTimeout(() => onFinish(), 8150);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [onFinish]);

  const handleSkip = () => {
    setPhase('exit');
    window.setTimeout(() => onFinish(), 220);
  };

  let charCounter = 0;

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden transition-opacity duration-500 ${
        phase === 'exit' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Background Layers */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ${
          phase === 'golden' ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background:
            'radial-gradient(circle at 50% 42%, #3b2a08 0%, #141008 42%, #020617 100%)',
        }}
      />
      <div
        className={`absolute inset-0 transition-opacity duration-700 ${
          phase !== 'golden' ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background:
            'radial-gradient(circle at 50% 35%, #0ea5e9 0%, #0369a1 38%, #0c4a6e 72%, #082f49 100%)',
        }}
      />

      {/* Skip control */}
      <button
        type="button"
        onClick={handleSkip}
        className="btn-bounce absolute right-5 top-5 z-20 rounded-full border border-white/30 bg-white/10 px-4 py-1.5 text-xs font-semibold text-white backdrop-blur-sm hover:bg-white/20 cursor-pointer"
      >
        Bỏ qua
      </button>

      {/* Phase 1: GOLDEN ARMOR dropping, bouncing & glowing for 4s */}
      {phase === 'golden' && (
        <div className="relative z-10 flex flex-col items-center px-6 text-center">
          <div className="flex flex-wrap items-center justify-center gap-x-5 sm:gap-x-8 gap-y-2">
            {TITLE_WORDS.map((word) => (
              <div key={word} className="flex items-center">
                {word.split('').map((ch, idx) => {
                  const delay = charCounter * 0.14;
                  charCounter += 1;
                  return (
                    <span
                      key={`${word}-${idx}`}
                      className="golden-letter font-extrabold tracking-wider select-none"
                      style={{
                        fontSize: 'clamp(2.5rem, 8.5vw, 6rem)',
                        lineHeight: 1.08,
                        animationDelay: `${delay}s, ${delay + 0.78}s`,
                      }}
                    >
                      {ch}
                    </span>
                  );
                })}
              </div>
            ))}
          </div>

          <div
            className="mt-6 h-1 w-48 rounded-full bg-gradient-to-r from-transparent via-amber-400 to-transparent opacity-80"
          />
          <p className="mt-4 text-xs sm:text-sm font-medium tracking-[0.22em] text-amber-200/85 uppercase">
            HR - CND Recruitment
          </p>
        </div>
      )}

      {/* Phase 2: Ocean Blue + CND Mascot + 3D Glowing Text */}
      {phase !== 'golden' && (
        <div className="relative z-10 flex flex-col items-center px-6 text-center">
          <div className="relative animate-mascot-in">
            <div className="h-44 w-44 sm:h-56 sm:w-56 overflow-hidden rounded-full border-4 border-sky-200/80 shadow-[0_0_60px_rgba(56,189,248,0.65)] bg-sky-900">
              <img
                src={INTRO_MASCOT_IMG}
                alt="Nhân vật đại diện CND"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          </div>

          <p className="mt-8 text-base sm:text-xl font-semibold tracking-wide text-sky-100 text-balance">
            CHÀO MỪNG ĐẾN VỚI ĐẠI GIA ĐÌNH
          </p>
          <p
            className="cnd-3d-glow mt-2 font-extrabold tracking-[0.12em] select-none"
            style={{
              fontSize: 'clamp(3.2rem, 11vw, 6.8rem)',
              lineHeight: 1.02,
            }}
          >
            CND
          </p>
        </div>
      )}
    </div>
  );
}
