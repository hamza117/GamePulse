import HomePage from '@/components/home/HomePage';
import { getHomeData } from '@/lib/homeData';

// Rebuild the homepage at most every 5 minutes; visitors get the cached page instantly
export const revalidate = 300;

export default async function Home() {
  const data = await getHomeData();
  return <HomePage data={data} />;
}
