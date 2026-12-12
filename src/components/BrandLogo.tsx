'use client';

import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md';
}

export default function BrandLogo({ size = 'md' }: BrandLogoProps) {
  const dims = size === 'sm' ? 'w-9 h-9' : 'w-10 h-10';
  return (
    <div
      className={`${dims} rounded-xl overflow-hidden bg-stone-900 dark:bg-stone-950 ring-1 ring-stone-200/90 dark:ring-stone-700/80 shadow-sm shrink-0`}
    >
      <video
        src="/logo.mp4"
        autoPlay
        loop
        muted
        playsInline
        aria-label="Anki NLM logo"
        className="w-full h-full object-cover"
      />
    </div>
  );
}
