import { DeenLibrary } from '@/components/deen-library';

type TasbihPageProps = {
  searchParams: { dhikr?: string | string[] };
};

export default function TasbihPage({ searchParams }: TasbihPageProps) {
  const dhikrId = typeof searchParams.dhikr === 'string' ? searchParams.dhikr : null;
  return <DeenLibrary contentType="dhikr" mode="tasbih" initialDhikrId={dhikrId} />;
}
