import { Navigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getPublicVacancy } from '../services/publicVacancies';

/**
 * Old `/vacancies/:vacancyAdId` URLs resolve to the room listing on `/browse/:roomId`.
 */
export function VacancyLegacyRedirect() {
  const { vacancyId } = useParams<{ vacancyId: string }>();

  const { data, isError, isLoading } = useQuery({
    queryKey: ['legacy-vacancy-redirect', vacancyId],
    queryFn: () => getPublicVacancy(vacancyId!),
    enabled: Boolean(vacancyId),
    retry: false,
  });

  if (!vacancyId) {
    return <Navigate to="/browse" replace />;
  }

  if (isLoading) {
    return <div className="py-24 text-center text-sm text-slate-500">Redirecting…</div>;
  }

  const roomId = data?.room?.id;
  if (!isError && roomId) {
    return <Navigate to={`/browse/${roomId}`} replace />;
  }

  return <Navigate to="/browse" replace />;
}
