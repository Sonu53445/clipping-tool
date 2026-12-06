import React, { useId } from 'react';

interface ShortifyLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  showBadge?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: { icon: 28, text: 'text-lg', badge: 'text-[9px] px-1.5 py-0.5' },
  md: { icon: 36, text: 'text-xl', badge: 'text-[10px] px-1.5 py-0.5' },
  lg: { icon: 48, text: 'text-2xl', badge: 'text-xs px-2 py-0.5' },
};

export const ShortifyLogo: React.FC<ShortifyLogoProps> = ({
  size = 'md',
  showWordmark = true,
  showBadge = true,
  className = '',
}) => {
  const rawId = useId().replace(/:/g, '');
  const bgId = `shortify-bg-${rawId}`;
  const rimId = `shortify-rim-${rawId}`;
  const auraId = `shortify-aura-${rawId}`;
  const topId = `shortify-top-${rawId}`;
  const botId = `shortify-bot-${rawId}`;
  const goldId = `shortify-gold-${rawId}`;

  const dims = SIZE_MAP[size];

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={dims.icon}
        height={dims.icon}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 drop-shadow-sm transition-transform duration-300 ease-out group-hover:scale-105"
        aria-label="Shortify logo"
      >
        <defs>
          <linearGradient id={bgId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E1930" />
            <stop offset="55%" stopColor="#13111C" />
            <stop offset="100%" stopColor="#2E1065" />
          </linearGradient>
          <linearGradient id={rimId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#C4B5FD" stopOpacity="0.7" />
            <stop offset="50%" stopColor="#7C3AED" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#FACC15" stopOpacity="0.45" />
          </linearGradient>
          <radialGradient id={auraId} cx="32" cy="32" r="24" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7C3AED" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#7C3AED" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={topId} x1="14" y1="13" x2="44" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#DDD6FE" />
            <stop offset="45%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#6D28D9" />
          </linearGradient>
          <linearGradient id={botId} x1="19" y1="30" x2="50" y2="51" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="68%" stopColor="#F5F3FF" />
            <stop offset="100%" stopColor="#DDD6FE" />
          </linearGradient>
          <linearGradient id={goldId} x1="27" y1="9" x2="54" y2="39" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="55%" stopColor="#FACC15" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>

        {/* Obsidian Studio Squircle */}
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="16"
          fill={`url(#${bgId})`}
          stroke={`url(#${rimId})`}
          strokeWidth="1.5"
        />
        <circle cx="32" cy="32" r="24" fill={`url(#${auraId})`} />

        {/* Subtle 9:16 Reframing Reticle Brackets */}
        <path
          d="M11.2 18V13Q11.2 11.2 13 11.2H18"
          stroke="#A78BFA"
          strokeOpacity="0.45"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M52.8 46V51Q52.8 52.8 51 52.8H46"
          stroke="#A78BFA"
          strokeOpacity="0.45"
          strokeWidth="1.6"
          strokeLinecap="round"
        />

        {/* Upper Kinetic S-Blade */}
        <path
          d="M42.2 13.5H25.4C17.8 13.5 14 17.4 14 23C14 28.4 17.5 31.8 24.3 33.7Q25.6 34.1 25.6 32.6V25.9Q25.6 24.8 24.4 24.5C22.5 23.9 21.8 23.1 21.8 21.9C21.8 20.4 23.4 19.8 26.4 19.8H40.3C42.5 19.8 44.1 18.5 44.7 16.6C45.2 14.8 44.1 13.5 42.2 13.5Z"
          fill={`url(#${topId})`}
        />

        {/* Lower Kinetic S-Blade */}
        <path
          d="M21.8 50.5H38.6C46.2 50.5 50 46.6 50 41C50 35.6 46.5 32.2 39.7 30.3Q38.4 29.9 38.4 31.4V38.1Q38.4 39.2 39.6 39.5C41.5 40.1 42.2 40.9 42.2 42.1C42.2 43.6 40.6 44.2 37.6 44.2H23.7C21.5 44.2 19.9 45.5 19.3 47.4C18.8 49.2 19.9 50.5 21.8 50.5Z"
          fill={`url(#${botId})`}
        />

        {/* Central Viral Play Keystone */}
        <path
          d="M27.5 26.2Q27.5 24.9 28.7 25.7L36.1 31Q37.3 32 36.1 33L28.7 38.3Q27.5 39.1 27.5 37.8L28.7 32Z"
          fill={`url(#${goldId})`}
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          className="transition-transform duration-300 ease-out group-hover:translate-x-[1.5px]"
        />

        {/* 4-Point AI Sparkle */}
        <path
          d="M49.8 9.2L51 12.7L54.5 13.9L51 15.1L49.8 18.6L48.6 15.1L45.1 13.9L48.6 12.7Z"
          fill={`url(#${goldId})`}
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          className="transition-transform duration-300 ease-out group-hover:scale-110 group-hover:rotate-12"
        />
      </svg>

      {showWordmark && (
        <div className="flex items-center">
          <span className={`${dims.text} font-bold tracking-tight text-zinc-900 leading-none`}>
            Short
            <span className="bg-gradient-to-r from-violet-600 to-purple-600 bg-clip-text text-transparent">
              ify
            </span>
          </span>
          {showBadge && (
            <span
              className={`hidden sm:inline-block ml-2 font-semibold text-purple-700 bg-purple-50 border border-purple-200/70 rounded-md leading-tight ${dims.badge}`}
            >
              Hybrid AI
            </span>
          )}
        </div>
      )}
    </div>
  );
};
