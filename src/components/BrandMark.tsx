import React from 'react';

export const BrandMark: React.FC<{ className?: string }> = ({ className = 'h-7 w-7' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={className}
  >
    <rect width="32" height="32" rx="8" className="fill-teal-700 dark:fill-teal-600" />
    <path
      d="M7 15.5L16 8L25 15.5V24.5C25 25.0523 24.5523 25.5 24 25.5H8C7.44772 25.5 7 25.0523 7 24.5V15.5Z"
      className="stroke-white"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path
      d="M13 25.5V18.5C13 17.9477 13.4477 17.5 14 17.5H18C18.5523 17.5 19 17.9477 19 18.5V25.5"
      className="stroke-white"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <circle cx="16" cy="13" r="1.5" className="fill-teal-200" />
  </svg>
);
