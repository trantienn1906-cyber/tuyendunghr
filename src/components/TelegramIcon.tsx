export function TelegramIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="11" fill="#229ED9" />
      <path
        d="M16.92 7.56c.14-.55-.35-.98-.88-.78L6.06 10.6c-.56.21-.53 1.02.04 1.2l2.53.8 1.02 3.24c.14.44.7.56 1.01.22l1.46-1.56 2.86 2.1c.43.31 1.05.08 1.16-.44l1.78-8.6Z"
        fill="#FFFFFF"
      />
      <path
        d="M9.65 12.66 15.1 9.2c.13-.08.26.1.15.2l-4.5 4.2-.22 1.98-.88-2.92Z"
        fill="#C9E6F7"
      />
    </svg>
  );
}
