import { NotFound } from '@/components/NotFound';

// A page inside the app called notFound() (e.g. an upload batch that no longer exists): the card shows under the top bar,
// like error.tsx. Unknown addresses don't come here; they get src/app/not-found.tsx.
export default function AppNotFound() {
  return <NotFound className="mx-auto mt-6 max-w-[560px]" />;
}
