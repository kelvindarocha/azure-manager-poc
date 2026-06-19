import axios from 'axios';
import type {
  VirtualMachine, VMLog, DashboardStats, CreateVMPayload,
  Environment, CreateEnvironmentPayload,
} from '../types';

const TOKEN_KEY = 'az_manager_token';
const AUTH_KEY  = 'az_manager_auth';

const http = axios.create({ baseURL: '/api' });

http.interceptors.request.use(config => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

http.interceptors.response.use(
  r => r,
  err => {
    if (err.response?.status === 401) {
      localStorage.removeItem(AUTH_KEY);
      localStorage.removeItem(TOKEN_KEY);
      window.location.href = '/login';
    }
    return Promise.reject(err);
  },
);

export const api = {
  // Stats
  getStats: (environmentId: string) =>
    http.get<DashboardStats>('/vms/stats', { params: { environmentId } }).then(r => r.data),

  // VMs
  listVMs: (environmentId: string) =>
    http.get<VirtualMachine[]>('/vms', { params: { environmentId } }).then(r => r.data),
  getVM: (id: string) =>
    http.get<VirtualMachine>(`/vms/${id}`).then(r => r.data),
  createVM: (data: CreateVMPayload) =>
    http.post<VirtualMachine>('/vms', data).then(r => r.data),
  deleteVM: (id: string) =>
    http.delete(`/vms/${id}`).then(r => r.data),

  // VM actions
  startVM:   (id: string) => http.post(`/vms/${id}/start`).then(r => r.data),
  stopVM:    (id: string) => http.post(`/vms/${id}/stop`).then(r => r.data),
  restartVM: (id: string) => http.post(`/vms/${id}/restart`).then(r => r.data),

  // Pricing
  getVMPricing: (location: string, vmSize: string, osType: string) =>
    http.get<{ pricePerHour: number | null; pricePerMonth: number | null; currency: string }>(
      '/vms/pricing', { params: { location, vmSize, osType } }
    ).then(r => r.data),

  // Initialize shared infrastructure
  initializeInfrastructure: (environmentId: string, location: string) =>
    http.post<{ message: string; resourceGroup: string; vnet: string; subnet: string; nsg: string }>(
      '/vms/initialize', { environmentId, location }
    ).then(r => r.data),

  // Sync from Azure
  syncVMs: (environmentId: string) =>
    http.get<{ synced: number; updated: number; removed: number; message: string }>('/vms/sync', { params: { environmentId } }).then(r => r.data),

  // VM metrics
  getVMMetrics: (id: string) =>
    http.get<{ cpu: number | null; memoryBytes: number | null; diskFreePercent: number | null; dataFrom: string | null; amaAvailable: boolean; guestMetricsError: string | null }>(`/vms/${id}/metrics`).then(r => r.data),

  // Install Azure Monitor Agent
  installAMA: (id: string) =>
    http.post<{ message: string }>(`/vms/${id}/install-ama`).then(r => r.data),

  // Fix Data Collection Rule
  fixDCR: (id: string) =>
    http.post<{ message: string }>(`/vms/${id}/fix-dcr`).then(r => r.data),

  // VM logs
  getVMLogs: (id: string) =>
    http.get<VMLog[]>(`/vms/${id}/logs`).then(r => r.data),

  // Environments
  listEnvironments: () =>
    http.get<Environment[]>('/environments').then(r => r.data),
  createEnvironment: (data: CreateEnvironmentPayload) =>
    http.post<Environment>('/environments', data).then(r => r.data),
  updateEnvironment: (id: string, data: { tenant_id?: string; client_id?: string; client_secret?: string }) =>
    http.patch<Environment>(`/environments/${id}`, data).then(r => r.data),
  deleteEnvironment: (id: string) =>
    http.delete(`/environments/${id}`).then(r => r.data),
};
