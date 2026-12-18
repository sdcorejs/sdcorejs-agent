import { cacheLife } from 'next/cache';

export default async function Page() {
  'use cache';
  cacheLife({ revalidate: 1800, stale: 1800 });
  return <main><h1>Public updates</h1></main>;
}
