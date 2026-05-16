import { Outlet } from 'react-router-dom';
import { OperationalShell } from './OperationalShell';

export function AppLayout() {
  return (
    <OperationalShell>
      <Outlet />
    </OperationalShell>
  );
}
