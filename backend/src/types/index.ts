export type VMStatus =
  | 'running'
  | 'stopped'
  | 'deallocated'
  | 'creating'
  | 'deleting'
  | 'starting'
  | 'stopping'
  | 'error';

export interface VirtualMachine {
  id: string;
  environment_id: string;
  azure_vm_id: string | null;
  name: string;
  resource_group: string;
  location: string;
  vm_size: string;
  os_type: string;
  os_image: string | null;
  public_ip: string | null;
  private_ip: string | null;
  admin_username: string | null;
  status: VMStatus;
  ama_installed: boolean;
  created_at: string;
  updated_at: string;
}

export interface VMLog {
  id: string;
  vm_id: string;
  message: string;
  level: 'info' | 'warn' | 'error';
  created_at: string;
}

export interface CreateVMDto {
  environment_id: string;
  name: string;
  location: string;
  vm_size: string;
  os_type: 'Linux' | 'Windows';
  os_image: string;
  admin_username: string;
  admin_password: string;
}

export interface DashboardStats {
  total: number;
  running: number;
  stopped: number;
  deallocated: number;
  error: number;
}

export interface Environment {
  id: string;
  display_name: string;
  subscription_id: string;
  tenant_id: string | null;
  client_id: string | null;
  client_secret?: string | null;
  location: string;
  status: 'connected' | 'error' | 'unknown';
  created_at: string;
  updated_at: string;
}

export interface CreateEnvironmentDto {
  display_name: string;
  subscription_id: string;
  location?: string;
  tenant_id?: string;
  client_id?: string;
  client_secret?: string;
}

export interface UpdateEnvironmentDto {
  tenant_id?: string;
  client_id?: string;
  client_secret?: string;
}

export interface VMMetrics {
  cpu: number | null;
  memoryBytes: number | null;
  diskFreePercent: number | null;
  dataFrom: string | null;
  amaAvailable: boolean;
  guestMetricsError: string | null;
}

export interface VMMetricsDebug {
  namespaces: string[];
  guestNamespace: string;
  guestMetrics: string[];
  error: string | null;
}
