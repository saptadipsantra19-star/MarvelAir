import React from 'react';

export function BotanicalLeafMark({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M6.5 25.5C6.5 14.5 14.2 6.5 25.5 6.5C25.5 17.8 17.5 25.5 6.5 25.5Z"
        className="fill-[#23533A]/15 dark:fill-[#68B388]/20 stroke-[#23533A] dark:stroke-[#68B388]"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6.5 25.5C11.5 20.5 17.5 14.5 23 9"
        className="stroke-[#23533A] dark:stroke-[#68B388]"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M13 19C13.5 16.5 15 14.8 17.5 14.2"
        className="stroke-[#3E7C59] dark:stroke-[#85C7A0]"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function LeafBranchCorner({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 180 120"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    >
      <path
        d="M172 8C138 22 108 46 82 82C68 100 56 112 42 116"
        className="stroke-[#23533A]/18 dark:stroke-[#68B388]/18"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M148 20C134 10 116 14 108 26C122 30 138 28 148 20Z"
        className="fill-[#3E7C59]/10 dark:fill-[#68B388]/12 stroke-[#23533A]/20 dark:stroke-[#68B388]/20"
        strokeWidth="1.2"
      />
      <path
        d="M126 38C136 52 132 70 118 76C112 62 115 47 126 38Z"
        className="fill-[#23533A]/8 dark:fill-[#68B388]/10 stroke-[#23533A]/18 dark:stroke-[#68B388]/18"
        strokeWidth="1.2"
      />
      <path
        d="M104 58C88 48 70 54 64 68C79 72 94 68 104 58Z"
        className="fill-[#3E7C59]/10 dark:fill-[#68B388]/12 stroke-[#23533A]/18 dark:stroke-[#68B388]/18"
        strokeWidth="1.2"
      />
      <path
        d="M84 82C92 94 88 108 76 113C71 101 74 90 84 82Z"
        className="fill-[#23533A]/8 dark:fill-[#68B388]/10 stroke-[#23533A]/16 dark:stroke-[#68B388]/16"
        strokeWidth="1.2"
      />
    </svg>
  );
}

export function ResilientImage({
  src,
  alt,
  className = '',
  fallbackTitle,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}) {
  const [failed, setFailed] = React.useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#EAF2EC] to-[#F5F3EB] dark:from-[#1B2B22] dark:to-[#131C17] text-[#23533A] dark:text-[#7AC098] ${className}`}
        role="img"
        aria-label={alt}
      >
        <BotanicalLeafMark className="w-10 h-10 mb-2 opacity-75" />
        {fallbackTitle && <span className="text-xs font-medium opacity-80">{fallbackTitle}</span>}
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
}
