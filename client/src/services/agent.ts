import { apiJson } from '../lib/api';

export type AgentDashboardResponse = {
  stats: {
    pendingBids: number;
    totalDeals: number;
    dealsThisMonth: number;
    commissionThisMonth: number;
    commissionLastMonth: number;
    commissionGrowth: number;
  };
  recentActivity: Array<{
    id: string;
    status: string;
    rent: number;
    room: string;
    property: string;
    city: string | null;
    updatedAt: string;
  }>;
};

export async function fetchAgentDashboard(): Promise<AgentDashboardResponse> {
  return apiJson<AgentDashboardResponse>('/agent/dashboard');
}
