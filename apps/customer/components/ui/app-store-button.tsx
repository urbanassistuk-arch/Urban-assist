import * as React from 'react';
import { cn } from '@/lib/utils';

// Port of 21st.dev @efferd/app-store-button.
//
// Two deliberate deviations from the upstream source:
//  1. It renders an <a>, not a shadcn <Button>. Upstream's demo wraps the
//     button in <a href>, which nests interactive elements -- invalid HTML and
//     a screen-reader trap. Taking the href here keeps one element.
//  2. shadcn's `bg-primary` / `text-primary-foreground` / `rounded-md` don't
//     exist in this repo's token set, so they resolve through the --f-* vars
//     that <Footer> defines (shadcn's stock neutral-dark values). Render this
//     inside an element that sets them.
type AppStoreButtonProps = Omit<React.ComponentProps<'a'>, 'children'>;

export function AppStoreButton({ className, ...props }: AppStoreButtonProps) {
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
      <AppleIcon className="size-5" aria-hidden="true" />
      <span className="text-left flex flex-col items-start justify-center pr-2">
        <span className="text-[10px] leading-none tracking-tighter">Download on the</span>
        <span className="text-base font-bold leading-none">App Store</span>
      </span>
    </a>
  );
}

// lucide-react 1.x dropped every brand glyph, so the mark is inlined the same
// way referral-client.tsx inlines its share icon.
function AppleIcon({ fill = 'currentColor', ...props }: React.ComponentProps<'svg'>) {
  return (
    <svg viewBox="0 0 24 24" fill={fill} {...props}>
      <path d="M18.546,12.763c0.024-1.87,1.004-3.597,2.597-4.576c-1.009-1.442-2.64-2.323-4.399-2.378    c-1.851-0.194-3.645,1.107-4.588,1.107c-0.961,0-2.413-1.088-3.977-1.056C6.122,5.927,4.25,7.068,3.249,8.867    c-2.131,3.69-0.542,9.114,1.5,12.097c1.022,1.461,2.215,3.092,3.778,3.035c1.529-0.063,2.1-0.975,3.945-0.975    c1.828,0,2.364,0.975,3.958,0.938c1.64-0.027,2.674-1.467,3.66-2.942c0.734-1.041,1.299-2.191,1.673-3.408    C19.815,16.788,18.548,14.879,18.546,12.763z" />
      <path d="M15.535,3.847C16.429,2.773,16.87,1.393,16.763,0c-1.366,0.144-2.629,0.797-3.535,1.829    c-0.895,1.019-1.349,2.351-1.261,3.705C13.352,5.548,14.667,4.926,15.535,3.847z" />
    </svg>
  );
}
