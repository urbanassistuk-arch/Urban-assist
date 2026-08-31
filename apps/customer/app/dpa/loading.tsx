import { TextArticleSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 lg:px-6">
      <TextArticleSkeleton sections={5} />
    </div>
  );
}
