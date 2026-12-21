import { PageFade } from '@/components/motion/PageFade';

// Re-mounts on every navigation inside the app (not on filter changes, which only change the query string).
export default function Template({ children }: { children: React.ReactNode }) {
  return <PageFade>{children}</PageFade>;
}
