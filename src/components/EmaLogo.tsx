import React from 'react';
import { useAuth } from '../context/AuthContext';

interface EmaLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const EmaLogo: React.FC<EmaLogoProps> = ({ size = 'md', className = '' }) => {
  const { appSettings } = useAuth();
  const iconBox = size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
  const textSize = size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';
  const brandPrimary = appSettings.primaryColor || '#059669';
  const brandName = appSettings.appName || 'EMA';
  const brandAm = appSettings.appNameAm || 'እማ';

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none ${className}`}>
      {appSettings.logoUrl ? (
        <img
          src={appSettings.logoUrl}
          alt={brandName}
          referrerPolicy="no-referrer"
          className={`${iconBox} rounded-xl object-cover border border-slate-200 shrink-0`}
        />
      ) : (
        <svg
          viewBox="0 0 64 64"
          fill="none"
          className={`${iconBox} shrink-0`}
          aria-hidden="true"
        >
          <rect width="64" height="64" rx="16" fill="#0F172A" />
          <rect x="4" y="4" width="56" height="56" rx="13" fill={brandPrimary} />
          <path
            d="M21 22C21 18.134 24.134 15 28 15H36C39.866 15 43 18.134 43 22V24.5H39V22C39 20.343 37.657 19 36 19H28C26.343 19 25 20.343 25 22V24.5H21V22Z"
            fill="#ECFDF5"
          />
          <rect x="15.5" y="23.5" width="33" height="26" rx="6" fill="#FFFFFF" />
          <path
            d="M22 33H30.5M22 37H28.5M22 41H30.5M22 33V41"
            stroke="#0F172A"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M35 41V33L38.5 37.8L42 33V41"
            stroke={brandPrimary}
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
      <span className={`font-display font-extrabold tracking-tight text-slate-900 ${textSize}`}>
        {brandName}{' '}
        {brandAm && (
          <span className="font-bold" style={{ color: brandPrimary }}>
            {brandAm}
          </span>
        )}
      </span>
    </span>
  );
};
