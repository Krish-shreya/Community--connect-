import React, { useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
}

export const ResilientImage: React.FC<ResilientImageProps> = ({ src, alt, className = '' }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-100 p-6 text-center text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 ${className}`}
      >
        <ImageIcon className="h-6 w-6 opacity-70" />
        <p className="max-w-xs text-xs font-medium">{alt}</p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
