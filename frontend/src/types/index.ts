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

export interface DashboardStats {
  total: number;
  running: number;
  stopped: number;
  deallocated: number;
  error: number;
}

export interface CreateVMPayload {
  environment_id: string;
  name: string;
  location: string;
  vm_size: string;
  os_type: 'Linux' | 'Windows';
  os_image: string;
  admin_username: string;
  admin_password: string;
}

export interface Environment {
  id: string;
  display_name: string;
  subscription_id: string;
  tenant_id: string | null;
  client_id: string | null;
  location: string;
  status: 'connected' | 'error' | 'unknown';
  created_at: string;
  updated_at: string;
}

export interface CreateEnvironmentPayload {
  display_name: string;
  subscription_id: string;
  location?: string;
  tenant_id?: string;
  client_id?: string;
  client_secret?: string;
}

export const VM_STATUS_CONFIG: Record<VMStatus, {
  label: string;
  textColor: string;
  bgColor: string;
  dotColor: string;
  pulse: boolean;
}> = {
  running:     { label: 'Em execução',  textColor: 'text-emerald-400', bgColor: 'bg-emerald-400/10', dotColor: 'bg-emerald-400', pulse: false },
  stopped:     { label: 'Parado',       textColor: 'text-slate-400',   bgColor: 'bg-slate-400/10',   dotColor: 'bg-slate-400',   pulse: false },
  deallocated: { label: 'Desalocado',   textColor: 'text-slate-500',   bgColor: 'bg-slate-500/10',   dotColor: 'bg-slate-500',   pulse: false },
  creating:    { label: 'Criando…',     textColor: 'text-amber-400',   bgColor: 'bg-amber-400/10',   dotColor: 'bg-amber-400',   pulse: true  },
  deleting:    { label: 'Removendo…',   textColor: 'text-orange-400',  bgColor: 'bg-orange-400/10',  dotColor: 'bg-orange-400',  pulse: true  },
  starting:    { label: 'Iniciando…',   textColor: 'text-cyan-400',    bgColor: 'bg-cyan-400/10',    dotColor: 'bg-cyan-400',    pulse: true  },
  stopping:    { label: 'Parando…',     textColor: 'text-orange-300',  bgColor: 'bg-orange-300/10',  dotColor: 'bg-orange-300',  pulse: true  },
  error:       { label: 'Erro',         textColor: 'text-red-400',     bgColor: 'bg-red-400/10',     dotColor: 'bg-red-400',     pulse: false },
};

export const AZURE_REGIONS = [
  { value: 'eastus2',        label: 'East US 2 (Virginia)' },
  { value: 'eastus',         label: 'East US (Virginia)' },
  { value: 'brazilsouth',    label: 'Brazil South (São Paulo)' },
  { value: 'westus2',        label: 'West US 2 (Washington)' },
  { value: 'westus3',        label: 'West US 3 (Arizona)' },
  { value: 'centralus',      label: 'Central US (Iowa)' },
  { value: 'northeurope',    label: 'North Europe (Ireland)' },
  { value: 'westeurope',     label: 'West Europe (Netherlands)' },
  { value: 'uksouth',        label: 'UK South (London)' },
  { value: 'southeastasia',  label: 'Southeast Asia (Singapore)' },
  { value: 'australiaeast',  label: 'Australia East (NSW)' },
];

export const VM_SIZES = [
  { value: 'Standard_B2ms',  label: 'B2ms',  specs: '2 vCPU · 8 GB RAM' },
  { value: 'Standard_B4ms',  label: 'B4ms',  specs: '4 vCPU · 16 GB RAM' },
  { value: 'Standard_B8ms',  label: 'B8ms',  specs: '8 vCPU · 32 GB RAM' },
  { value: 'Standard_D2s_v3',label: 'D2s_v3', specs: '2 vCPU · 8 GB RAM' },
  { value: 'Standard_D4s_v3',label: 'D4s_v3', specs: '4 vCPU · 16 GB RAM' },
  { value: 'Standard_D8s_v3',label: 'D8s_v3', specs: '8 vCPU · 32 GB RAM' },
  { value: 'Standard_D2s_v4',label: 'D2s_v4', specs: '2 vCPU · 8 GB RAM' },
  { value: 'Standard_D4s_v4',label: 'D4s_v4', specs: '4 vCPU · 16 GB RAM' },
  { value: 'Standard_E2s_v3',label: 'E2s_v3', specs: '2 vCPU · 16 GB RAM' },
  { value: 'Standard_E4s_v3',label: 'E4s_v3', specs: '4 vCPU · 32 GB RAM' },
  { value: 'Standard_F2s',   label: 'F2s',   specs: '2 vCPU · 4 GB RAM · CPU-opt' },
  { value: 'Standard_F4s',   label: 'F4s',   specs: '4 vCPU · 8 GB RAM · CPU-opt' },
];

export const OS_IMAGES = [
  { value: 'Canonical:0001-com-ubuntu-server-jammy:22_04-lts-gen2:latest', label: 'Ubuntu Server 22.04 LTS', os_type: 'Linux'   as const },
  { value: 'Canonical:0001-com-ubuntu-server-focal:20_04-lts-gen2:latest', label: 'Ubuntu Server 20.04 LTS', os_type: 'Linux'   as const },
  { value: 'Debian:debian-11:11:latest',                                    label: 'Debian 11 (Bullseye)',   os_type: 'Linux'   as const },
  { value: 'MicrosoftWindowsServer:WindowsServer:2022-datacenter-g2:latest',label: 'Windows Server 2022',   os_type: 'Windows' as const },
  { value: 'MicrosoftWindowsServer:WindowsServer:2019-datacenter-gensecond:latest', label: 'Windows Server 2019', os_type: 'Windows' as const },
];

export function locationLabel(loc: string): string {
  return AZURE_REGIONS.find(r => r.value === loc)?.label ?? loc;
}

export function vmSizeLabel(size: string): string {
  const s = VM_SIZES.find(v => v.value === size);
  return s ? `${s.label} (${s.specs})` : size;
}
