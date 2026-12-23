import type { ButtonHTMLAttributes } from 'react';

type Variant = 'brand' | 'primary' | 'ghost' | 'danger' | 'link';

const STYLES: Record<Variant, string> = {
  brand: 'bg-accent text-accent-ink hover:bg-accent-hover border border-transparent',
  primary: 'bg-ink text-on-ink hover:bg-ink/85 border border-transparent',
  ghost: 'bg-paper text-ink border border-line hover:border-line-strong hover:bg-kraft',
  danger: 'bg-paper text-danger border border-line hover:border-danger',
  link: 'bg-transparent text-accent-strong hover:underline border border-transparent px-1!',
};

export function buttonClass(variant: Variant = 'primary', size: 'sm' | 'md' = 'md'): string {
  const sz = size === 'sm' ? 'px-3 py-1.5 text-[13px] rounded-[10px]' : 'px-4 py-2.5 text-sm rounded-[12px]';
  return `press inline-flex items-center justify-center gap-2 font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${sz} ${STYLES[variant]}`;
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' }) {
  return <button {...props} className={`${buttonClass(variant, size)} ${className}`} />;
}
