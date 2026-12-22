import { useState } from 'react';
import { Globe } from 'lucide-react';

const LOGO_SRC = '/assets/aistudio/New_Project__1__a335269c.png';

interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  subtitle?: string;
}

export function BrandMark({ size = 'md', showText = true, subtitle }: BrandMarkProps) {
  const [imgError, setImgError] = useState(false);

  const boxClass =
    size === 'lg'
      ? 'h-16 w-16 rounded-xl p-1.5'
      : size === 'sm'
      ? 'h-8 w-8 rounded-lg p-0.5'
      : 'h-10 w-10 rounded-lg p-1';

  return (
    <div className="flex items-center gap-3 min-w-0">
      <div
        className={`${boxClass} shrink-0 bg-white border border-neutral-200 dark:border-neutral-700 flex items-center justify-center overflow-hidden`}
      >
        {!imgError ? (
          <img
            src={LOGO_SRC}
            alt="PWX Global"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-contain"
          />
        ) : (
          <Globe className="h-5 w-5 text-[#166534]" aria-hidden="true" />
        )}
      </div>
      {showText && (
        <div className="min-w-0">
          <div className="font-display font-semibold text-neutral-950 dark:text-white tracking-tight truncate leading-tight">
            {size === 'lg' ? 'Stream Run Controller' : 'Stream Run Controller'}
          </div>
          {subtitle && (
            <div className="text-xs text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
