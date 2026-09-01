import * as React from 'react';
import { cn } from '@/lib/utils';

// Port of 21st.dev @efferd/play-store-button. Same two deviations as
// app-store-button.tsx: renders an <a> rather than nesting a <button> inside
// one, and resolves shadcn's primary/radius tokens through the --f-* vars that
// <Footer> defines.
type PlayStoreButtonProps = Omit<React.ComponentProps<'a'>, 'children'>;

export function PlayStoreButton({ className, ...props }: PlayStoreButtonProps) {
  return (
    <a
      className={cn(
        'inline-flex items-center justify-center whitespace-nowrap rounded-[0.5rem] text-sm font-medium transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--f-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--f-bg)]',
        'bg-[var(--f-primary)] text-[var(--f-primary-fg)] hover:bg-[var(--f-primary)]/90',
        'h-11 gap-2 px-4 py-2',
        className,
      )}
      {...props}
    >
      <PlayStoreIcon className="size-5" aria-hidden="true" />
      <span className="text-left flex flex-col items-start justify-center pr-2">
        <span className="text-[10px] leading-none font-light tracking-tighter">GET IT ON</span>
        <span className="text-base font-bold leading-none">Google Play</span>
      </span>
    </a>
  );
}

function PlayStoreIcon({ fill = 'currentColor', ...props }: React.ComponentProps<'svg'>) {
  return (
    <svg viewBox="0 0 24 24" fill={fill} {...props}>
      <path d="m21.762,9.942L4.67.378c-.721-.466-1.635-.504-2.393-.099-.768.411-1.246,1.208-1.246,2.08v19.282c0,.872.477,1.668,1.246,2.079.755.404,1.668.37,2.393-.098l17.092-9.564c.756-.423,1.207-1.192,1.207-2.058s-.451-1.635-1.207-2.058Zm-5.746-1.413l-2.36,2.36L5.302,2.534l10.714,5.995ZM2.604,21.906V2.094l9.941,9.906L2.604,21.906Zm2.698-.439l8.355-8.355,2.36,2.36-10.714,5.995Zm15.692-8.78l-3.552,1.987-2.674-2.674,2.674-2.674,3.552,1.987c.363.203.402.548.402.686s-.039.483-.402.686Z" />
    </svg>
  );
}
