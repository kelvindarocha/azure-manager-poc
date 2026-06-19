import { ClientSecretCredential, DefaultAzureCredential } from '@azure/identity';
import { ComputeManagementClient } from '@azure/arm-compute';
import { NetworkManagementClient } from '@azure/arm-network';
import { ResourceManagementClient } from '@azure/arm-resources';
import { MetricsQueryClient } from '@azure/monitor-query';
import { MonitorClient } from '@azure/arm-monitor';
import { pool } from '../db';
import { decrypt } from '../utils/crypto';
import type { VirtualMachine, VMStatus, VMMetrics, VMMetricsDebug } from '../types';

// ─── Shared resource names ────────────────────────────────────────────────────

const RG_NAME     = 'rg-azure-manager-poc';
const VNET_NAME   = 'vnet-azure-manager-poc';
const SUBNET_NAME = 'snet-azure-manager-poc';
const NSG_NAME    = 'nsg-azure-manager-poc';

// ─── Credential factory ───────────────────────────────────────────────────────

async function getEnvironment(environmentId: string) {
  const { rows } = await pool.query(
    `SELECT subscription_id, tenant_id, client_id, client_secret, location, status
     FROM environments WHERE id = $1`,
    [environmentId],
  );
  if (!rows.length) throw new Error(`Environment ${environmentId} not found`);
  const row = rows[0];
  // Decrypt client_secret if it was stored encrypted
  if (row.client_secret) {
    try {
      row.client_secret = decrypt(row.client_secret);
    } catch (err) {
      console.error('[crypto] Failed to decrypt client_secret for environment', environmentId, err);
    }
  }
  return row;
}

function buildCredential(env: { tenant_id: string | null; client_id: string | null; client_secret: string | null }) {
  if (env.tenant_id && env.client_id && env.client_secret) {
    return new ClientSecretCredential(env.tenant_id, env.client_id, env.client_secret);
  }
  return new DefaultAzureCredential();
}

async function getClients(environmentId: string) {
  const env = await getEnvironment(environmentId);
  const credential = buildCredential(env);
  const subscriptionId: string = env.subscription_id;
  return {
    compute:   new ComputeManagementClient(credential, subscriptionId),
    network:   new NetworkManagementClient(credential, subscriptionId),
    resources: new ResourceManagementClient(credential, subscriptionId),
    subscriptionId,
    env,
  };
}

// ─── Auth error helper ────────────────────────────────────────────────────────

function friendlyAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('ChainedTokenCredential') || raw.includes('CredentialUnavailableError')) {
    return 'Autenticação Azure falhou. Configure o Service Principal no ambiente (Tenant ID, Client ID, Client Secret) ou defina AZURE_TENANT_ID / AZURE_CLIENT_ID / AZURE_CLIENT_SECRET no servidor.';
  }
  return raw;
}

// ─── Status mapping ───────────────────────────────────────────────────────────

function mapAzureStatus(provisioningState?: string, powerState?: string): VMStatus {
  const ps = (provisioningState || '').toLowerCase();
  const pw = (powerState || '').toLowerCase();

  if (ps === 'creating' || ps === 'updating') return 'creating';
  if (ps === 'deleting')                       return 'deleting';
  if (ps === 'failed')                         return 'error';

  if (pw.includes('running'))      return 'running';
  if (pw.includes('starting'))     return 'starting';
  if (pw.includes('stopping') || pw.includes('deallocating')) return 'stopping';
  if (pw.includes('stopped'))      return 'stopped';
  if (pw.includes('deallocated'))  return 'deallocated';

  return 'stopped';
}

// ─── DB helpers ───────────────────────────────────────────────────────────────

async function vmLog(vmId: string, message: string, level: 'info' | 'warn' | 'error' = 'info') {
  try {
    await pool.query(
      'INSERT INTO vm_logs (vm_id, message, level) VALUES ($1, $2, $3)',
      [vmId, message, level],
    );
  } catch { /* non-critical */ }
}

async function setVMStatus(vmId: string, status: VMStatus, extra: { public_ip?: string; private_ip?: string; azure_vm_id?: string } = {}) {
  const sets: string[] = ['status = $1', 'updated_at = NOW()'];
  const vals: unknown[] = [status];
  let idx = 2;

  if (extra.public_ip    !== undefined) { sets.push(`public_ip = $${idx++}`);   vals.push(extra.public_ip); }
  if (extra.private_ip   !== undefined) { sets.push(`private_ip = $${idx++}`);  vals.push(extra.private_ip); }
  if (extra.azure_vm_id  !== undefined) { sets.push(`azure_vm_id = $${idx++}`); vals.push(extra.azure_vm_id); }

  vals.push(vmId);
  await pool.query(`UPDATE virtual_machines SET ${sets.join(', ')} WHERE id = $${idx}`, vals);
}

// ─── Infrastructure helpers ───────────────────────────────────────────────────

async function ensureResourceGroup(resources: ResourceManagementClient, location: string) {
  const exists = await resources.resourceGroups.checkExistence(RG_NAME);
  if (!exists) {
    await resources.resourceGroups.createOrUpdate(RG_NAME, { location });
  }
}

async function ensureNSG(network: NetworkManagementClient, location: string) {
  try {
    return await network.networkSecurityGroups.get(RG_NAME, NSG_NAME);
  } catch {
    const adminCidr = process.env.ADMIN_CIDR || '*';
    if (adminCidr === '*') {
      console.warn('[security] ADMIN_CIDR not set — NSG SSH/RDP rules allow all internet addresses. Set ADMIN_CIDR to restrict access.');
    }

    return network.networkSecurityGroups.beginCreateOrUpdateAndWait(RG_NAME, NSG_NAME, {
      location,
      securityRules: [
        {
          name: 'Allow-SSH',
          priority: 1000,
          protocol: 'Tcp',
          access: 'Allow',
          direction: 'Inbound',
          sourceAddressPrefix: adminCidr,
          sourcePortRange: '*',
          destinationAddressPrefix: '*',
          destinationPortRange: '22',
        },
        {
          name: 'Allow-RDP',
          priority: 1010,
          protocol: 'Tcp',
          access: 'Allow',
          direction: 'Inbound',
          sourceAddressPrefix: adminCidr,
          sourcePortRange: '*',
          destinationAddressPrefix: '*',
          destinationPortRange: '3389',
        },
        {
          name: 'Allow-HTTP',
          priority: 1020,
          protocol: 'Tcp',
          access: 'Allow',
          direction: 'Inbound',
          sourceAddressPrefix: '*',
          sourcePortRange: '*',
          destinationAddressPrefix: '*',
          destinationPortRange: '80',
        },
        {
          name: 'Allow-HTTPS',
          priority: 1030,
          protocol: 'Tcp',
          access: 'Allow',
          direction: 'Inbound',
          sourceAddressPrefix: '*',
          sourcePortRange: '*',
          destinationAddressPrefix: '*',
          destinationPortRange: '443',
        },
      ],
    });
  }
}

async function ensureVNet(network: NetworkManagementClient, location: string, nsgId: string) {
  try {
    return await network.virtualNetworks.get(RG_NAME, VNET_NAME);
  } catch {
    return network.virtualNetworks.beginCreateOrUpdateAndWait(RG_NAME, VNET_NAME, {
      location,
      addressSpace: { addressPrefixes: ['10.0.0.0/16'] },
      subnets: [{
        name: SUBNET_NAME,
        addressPrefix: '10.0.0.0/24',
        networkSecurityGroup: { id: nsgId },
      }],
    });
  }
}

async function ensureSubnet(network: NetworkManagementClient, nsgId: string) {
  try {
    return await network.subnets.get(RG_NAME, VNET_NAME, SUBNET_NAME);
  } catch {
    return network.subnets.beginCreateOrUpdateAndWait(RG_NAME, VNET_NAME, SUBNET_NAME, {
      addressPrefix: '10.0.0.0/24',
      networkSecurityGroup: { id: nsgId },
    });
  }
}

async function getPublicIp(network: NetworkManagementClient, resourceGroup: string, ipName: string): Promise<string | null> {
  try {
    const ip = await network.publicIPAddresses.get(resourceGroup, ipName);
    return ip.ipAddress ?? null;
  } catch {
    return null;
  }
}

// ─── Main service ─────────────────────────────────────────────────────────────

export const azureVMService = {

  async initializeInfrastructure(environmentId: string, location: string): Promise<{
    resourceGroup: string; vnet: string; subnet: string; nsg: string;
  }> {
    const { network, resources } = await getClients(environmentId);

    await ensureResourceGroup(resources, location);
    const nsg  = await ensureNSG(network, location);
    await ensureVNet(network, location, nsg.id!);
    await ensureSubnet(network, nsg.id!);

    return { resourceGroup: RG_NAME, vnet: VNET_NAME, subnet: SUBNET_NAME, nsg: NSG_NAME };
  },

  async listVMs(environmentId: string): Promise<VirtualMachine[]> {
    const { rows } = await pool.query<VirtualMachine>(
      `SELECT * FROM virtual_machines WHERE environment_id = $1 ORDER BY created_at DESC`,
      [environmentId],
    );
    return rows;
  },

  async syncFromAzure(environmentId: string): Promise<{ synced: number; updated: number; removed: number }> {
    const { compute, network, env } = await getClients(environmentId);
    let synced = 0;
    let updated = 0;

    const foundAzureIds = new Set<string>();

    for await (const vm of compute.virtualMachines.listAll()) {
      if (!vm.name || !vm.id) continue;

      foundAzureIds.add(vm.id);

      const rgMatch = vm.id.match(/resourceGroups\/([^/]+)\//i);
      const resourceGroup = rgMatch?.[1] ?? 'unknown';

      let powerState = '';
      try {
        const iv = await compute.virtualMachines.instanceView(resourceGroup, vm.name);
        const pwEntry = (iv.statuses ?? []).find(s => s.code?.startsWith('PowerState/'));
        powerState = pwEntry?.code ?? '';
      } catch { /* ignore */ }

      const status = mapAzureStatus(vm.provisioningState, powerState);

      let publicIp: string | null = null;
      let privateIp: string | null = null;
      const nicRef = vm.networkProfile?.networkInterfaces?.[0];
      if (nicRef?.id) {
        const nicName = nicRef.id.split('/').pop()!;
        try {
          const nic = await network.networkInterfaces.get(resourceGroup, nicName);
          const ipConfig = nic.ipConfigurations?.[0];
          privateIp = ipConfig?.privateIPAddress ?? null;
          if (ipConfig?.publicIPAddress?.id) {
            const ipName = ipConfig.publicIPAddress.id.split('/').pop()!;
            publicIp = await getPublicIp(network, resourceGroup, ipName);
          }
        } catch { /* ignore */ }
      }

      const existing = await pool.query(
        `SELECT id FROM virtual_machines
         WHERE environment_id = $1 AND (azure_vm_id = $2 OR (name = $3 AND resource_group = $4))`,
        [environmentId, vm.id, vm.name, resourceGroup],
      );

      if (existing.rows.length) {
        await pool.query(
          `UPDATE virtual_machines SET status=$1, public_ip=$2, private_ip=$3, azure_vm_id=$4, updated_at=NOW() WHERE id=$5`,
          [status, publicIp, privateIp, vm.id, existing.rows[0].id],
        );
        updated++;
      } else {
        const osType = vm.storageProfile?.osDisk?.osType ?? 'Linux';
        await pool.query(
          `INSERT INTO virtual_machines
            (environment_id, azure_vm_id, name, resource_group, location, vm_size, os_type, public_ip, private_ip, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [
            environmentId, vm.id, vm.name, resourceGroup,
            vm.location ?? env.location ?? 'unknown',
            vm.hardwareProfile?.vmSize ?? 'unknown',
            osType, publicIp, privateIp, status,
          ],
        );
        synced++;
      }
    }

    let removed = 0;
    if (foundAzureIds.size > 0) {
      const { rows: dbVMs } = await pool.query<{ id: string; azure_vm_id: string }>(
        `SELECT id, azure_vm_id FROM virtual_machines WHERE environment_id = $1 AND azure_vm_id IS NOT NULL`,
        [environmentId],
      );
      for (const row of dbVMs) {
        if (!foundAzureIds.has(row.azure_vm_id)) {
          await pool.query('DELETE FROM virtual_machines WHERE id = $1', [row.id]);
          removed++;
        }
      }
    }

    return { synced, updated, removed };
  },

  async createVM(params: {
    vmId: string;
    environmentId: string;
    name: string;
    resourceGroup: string;
    location: string;
    vmSize: string;
    osType: 'Linux' | 'Windows';
    osImage: string;
    adminUsername: string;
    adminPassword: string;
  }) {
    const { vmId, environmentId, name, location, vmSize, osType, osImage, adminUsername, adminPassword } = params;
    const { compute, network } = await getClients(environmentId);

    const imageRef = parseOsImage(osImage);
    const pipName = `pip-${name}`;
    const nicName = `nic-${name}`;

    try {
      await vmLog(vmId, `Buscando infraestrutura base em "${RG_NAME}"…`);
      const nsg    = await network.networkSecurityGroups.get(RG_NAME, NSG_NAME);
      const subnet = await network.subnets.get(RG_NAME, VNET_NAME, SUBNET_NAME);

      await vmLog(vmId, `Criando IP público "${pipName}"…`);
      const pip = await network.publicIPAddresses.beginCreateOrUpdateAndWait(RG_NAME, pipName, {
        location,
        publicIPAllocationMethod: 'Static',
        sku: { name: 'Standard' },
      });

      await vmLog(vmId, `Criando NIC "${nicName}"…`);
      const nic = await network.networkInterfaces.beginCreateOrUpdateAndWait(RG_NAME, nicName, {
        location,
        networkSecurityGroup: { id: nsg.id },
        ipConfigurations: [{
          name: 'ipconfig1',
          subnet: { id: subnet.id },
          publicIPAddress: { id: pip.id },
        }],
      });

      await vmLog(vmId, `Criando VM "${name}" (${vmSize})…`);

      const osProfile: Record<string, unknown> = { computerName: name, adminUsername, adminPassword };
      if (osType === 'Linux') {
        osProfile.linuxConfiguration = { disablePasswordAuthentication: false };
      }

      const azureVM = await compute.virtualMachines.beginCreateOrUpdateAndWait(RG_NAME, name, {
        location,
        hardwareProfile: { vmSize },
        storageProfile: {
          imageReference: imageRef,
          osDisk: {
            name: `osdisk-${name}`,
            createOption: 'FromImage',
            managedDisk: { storageAccountType: 'Premium_LRS' },
          },
        },
        osProfile,
        networkProfile: { networkInterfaces: [{ id: nic.id, primary: true }] },
      });

      const publicIpAddr = await getPublicIp(network, RG_NAME, pipName);
      const privateIp    = nic.ipConfigurations?.[0]?.privateIPAddress ?? null;

      await setVMStatus(vmId, 'running', {
        azure_vm_id: azureVM.id ?? undefined,
        public_ip:   publicIpAddr ?? undefined,
        private_ip:  privateIp ?? undefined,
      });
      await vmLog(vmId, `VM "${name}" criada com sucesso! IP público: ${publicIpAddr ?? '—'}`);

    } catch (err) {
      await setVMStatus(vmId, 'error');
      await vmLog(vmId, `Erro na criação: ${friendlyAuthError(err)}`, 'error');
    }
  },

  async startVM(environmentId: string, resourceGroup: string, vmName: string, vmId: string) {
    const { compute } = await getClients(environmentId);
    await setVMStatus(vmId, 'starting');
    await vmLog(vmId, 'Iniciando VM…');
    try {
      await compute.virtualMachines.beginStartAndWait(resourceGroup, vmName);
      await setVMStatus(vmId, 'running');
      await vmLog(vmId, 'VM iniciada com sucesso');
    } catch (err) {
      await setVMStatus(vmId, 'error');
      await vmLog(vmId, `Erro ao iniciar: ${friendlyAuthError(err)}`, 'error');
    }
  },

  async stopVM(environmentId: string, resourceGroup: string, vmName: string, vmId: string) {
    const { compute } = await getClients(environmentId);
    await setVMStatus(vmId, 'stopping');
    await vmLog(vmId, 'Desalocando VM…');
    try {
      await compute.virtualMachines.beginDeallocateAndWait(resourceGroup, vmName);
      await setVMStatus(vmId, 'deallocated');
      await vmLog(vmId, 'VM desalocada com sucesso');
    } catch (err) {
      await setVMStatus(vmId, 'error');
      await vmLog(vmId, `Erro ao parar: ${friendlyAuthError(err)}`, 'error');
    }
  },

  async restartVM(environmentId: string, resourceGroup: string, vmName: string, vmId: string) {
    const { compute } = await getClients(environmentId);
    await setVMStatus(vmId, 'stopping');
    await vmLog(vmId, 'Reiniciando VM…');
    try {
      await compute.virtualMachines.beginRestartAndWait(resourceGroup, vmName);
      await setVMStatus(vmId, 'running');
      await vmLog(vmId, 'VM reiniciada com sucesso');
    } catch (err) {
      await setVMStatus(vmId, 'error');
      await vmLog(vmId, `Erro ao reiniciar: ${friendlyAuthError(err)}`, 'error');
    }
  },

  async getVMMetrics(environmentId: string, azureVmId: string, osType: string): Promise<VMMetrics> {
    const env = await getEnvironment(environmentId);
    const credential = buildCredential(env);
    const metricsClient = new MetricsQueryClient(credential);

    const endTime   = new Date();
    const startTime = new Date(endTime.getTime() - 60 * 60 * 1000);

    const platformResponse = await metricsClient.queryResource(
      azureVmId,
      ['Percentage CPU'],
      { timespan: { startTime, endTime }, granularity: 'PT5M', aggregations: ['Average'] },
    );

    function lastAvg(resp: typeof platformResponse, name: string): number | null {
      const m = resp.metrics.find(x => x.name === name);
      const data = m?.timeseries?.[0]?.data ?? [];
      for (let i = data.length - 1; i >= 0; i--) {
        if (data[i].average != null) return Math.round(data[i].average! * 10) / 10;
      }
      return null;
    }

    function lastTimestamp(resp: typeof platformResponse): string | null {
      const data = resp.metrics[0]?.timeseries?.[0]?.data ?? [];
      for (let i = data.length - 1; i >= 0; i--) {
        if (data[i].average != null) return data[i].timeStamp.toISOString();
      }
      return null;
    }

    const guestNamespace = osType === 'Windows'
      ? 'azure.vm.windows.guestmetrics'
      : 'azure.vm.linux.guestmetrics';

    let memoryBytes:       number | null = null;
    let diskFreePercent:   number | null = null;
    let amaAvailable      = false;
    let guestMetricsError: string | null = null;

    try {
      const guestResponse = await metricsClient.queryResource(
        azureVmId,
        ['mem/available_bytes', 'disk/free_percent'],
        {
          timespan: { startTime, endTime },
          granularity: 'PT5M',
          aggregations: ['Average'],
          metricNamespace: guestNamespace,
        },
      );
      memoryBytes     = lastAvg(guestResponse, 'mem/available_bytes');
      diskFreePercent = lastAvg(guestResponse, 'disk/free_percent');
      amaAvailable    = true;
    } catch (err) {
      guestMetricsError = err instanceof Error ? err.message : String(err);
    }

    return {
      cpu:            lastAvg(platformResponse, 'Percentage CPU'),
      memoryBytes,
      diskFreePercent,
      dataFrom:       lastTimestamp(platformResponse),
      amaAvailable,
      guestMetricsError,
    };
  },

  async debugVMMetrics(environmentId: string, azureVmId: string, osType: string): Promise<VMMetricsDebug> {
    const env = await getEnvironment(environmentId);
    const credential = buildCredential(env);
    const metricsClient = new MetricsQueryClient(credential);

    const guestNamespace = osType === 'Windows'
      ? 'azure.vm.windows.guestmetrics'
      : 'azure.vm.linux.guestmetrics';

    const namespaces: string[] = [];
    let error: string | null = null;

    try {
      for await (const ns of metricsClient.listMetricNamespaces(azureVmId)) {
        const name = ns.metricNamespaceName ?? ns.name;
        if (name) namespaces.push(name);
      }
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    }

    const guestMetrics: string[] = [];
    const guestNsFound = namespaces.some(n => n.toLowerCase() === guestNamespace.toLowerCase());

    if (guestNsFound) {
      try {
        for await (const def of metricsClient.listMetricDefinitions(azureVmId, { metricNamespace: guestNamespace })) {
          if (def.name) guestMetrics.push(def.name);
        }
      } catch (err) {
        error = err instanceof Error ? err.message : String(err);
      }
    }

    return { namespaces, guestNamespace, guestMetrics, error };
  },

  async installMonitoringAgent(params: {
    environmentId: string;
    vmId: string;
    azureVmId: string;
    vmName: string;
    resourceGroup: string;
    location: string;
    osType: string;
  }): Promise<void> {
    const { environmentId, vmId, azureVmId, vmName, resourceGroup, location, osType } = params;
    const { compute, subscriptionId } = await getClients(environmentId);
    const env = await getEnvironment(environmentId);
    const credential = buildCredential(env);
    const monitorClient = new MonitorClient(credential, subscriptionId);

    try {
      await vmLog(vmId, 'Habilitando identidade gerenciada na VM…');
      await compute.virtualMachines.beginUpdateAndWait(resourceGroup, vmName, {
        identity: { type: 'SystemAssigned' },
      });

      const isLinux  = osType !== 'Windows';
      const extType  = isLinux ? 'AzureMonitorLinuxAgent' : 'AzureMonitorWindowsAgent';
      await vmLog(vmId, `Instalando Azure Monitor Agent (${extType})…`);
      await compute.virtualMachineExtensions.beginCreateOrUpdateAndWait(resourceGroup, vmName, extType, {
        location,
        publisher:            'Microsoft.Azure.Monitor',
        typePropertiesType:   extType,
        typeHandlerVersion:   '1.29',
        autoUpgradeMinorVersion: true,
        enableAutomaticUpgrade:  true,
      });

      const dcrName = `dcr-${vmName}-guestmetrics`;
      await vmLog(vmId, 'Criando regra de coleta de dados (DCR)…');
      const counterSpecifiers = isLinux
        ? [
            '\\Memory\\AvailableBytes',
            '\\Memory\\% Used Memory',
            '\\LogicalDisk(_Total)\\% Free Space',
            '\\Processor Information(_Total)\\% Processor Time',
          ]
        : [
            '\\Memory\\Available Bytes',
            '\\LogicalDisk(_Total)\\% Free Space',
            '\\Processor Information(_Total)\\% Processor Time',
          ];

      const dcr = await monitorClient.dataCollectionRules.create(resourceGroup, dcrName, {
        body: {
          location,
          dataSources: {
            performanceCounters: [{
              name:                       'guestMetrics',
              streams:                    ['Microsoft-InsightsMetrics'],
              samplingFrequencyInSeconds: 60,
              counterSpecifiers,
            }],
          },
          destinations: {
            azureMonitorMetrics: { name: 'azureMonitorMetrics' },
          },
          dataFlows: [{ streams: ['Microsoft-InsightsMetrics'], destinations: ['azureMonitorMetrics'] }],
        },
      });

      await vmLog(vmId, 'Associando regra de coleta à VM…');
      await monitorClient.dataCollectionRuleAssociations.create(
        azureVmId,
        'AzureMonitorAgent-association',
        { body: { dataCollectionRuleId: dcr.id } },
      );

      await pool.query(`UPDATE virtual_machines SET ama_installed = TRUE WHERE id = $1`, [vmId]);
      await vmLog(vmId, 'Azure Monitor Agent instalado com sucesso! Métricas de memória e disco estarão disponíveis em 2-3 minutos.');
    } catch (err) {
      await vmLog(vmId, `Erro ao instalar AMA: ${friendlyAuthError(err)}`, 'error');
      throw err;
    }
  },

  async fixDCR(params: {
    environmentId: string;
    vmId: string;
    azureVmId: string;
    vmName: string;
    resourceGroup: string;
    location: string;
    osType: string;
  }): Promise<void> {
    const { environmentId, vmId, azureVmId, vmName, resourceGroup, location, osType } = params;
    const { subscriptionId } = await getClients(environmentId);
    const env = await getEnvironment(environmentId);
    const credential = buildCredential(env);
    const monitorClient = new MonitorClient(credential, subscriptionId);

    const isLinux = osType !== 'Windows';
    const dcrName = `dcr-${vmName}-guestmetrics`;
    const counterSpecifiers = isLinux
      ? [
          '\\Memory\\AvailableBytes',
          '\\Memory\\% Used Memory',
          '\\LogicalDisk(_Total)\\% Free Space',
          '\\Processor Information(_Total)\\% Processor Time',
        ]
      : [
          '\\Memory\\Available Bytes',
          '\\LogicalDisk(_Total)\\% Free Space',
          '\\Processor Information(_Total)\\% Processor Time',
        ];

    await vmLog(vmId, 'Atualizando regra de coleta de dados (DCR)…');
    const dcr = await monitorClient.dataCollectionRules.create(resourceGroup, dcrName, {
      body: {
        location,
        dataSources: {
          performanceCounters: [{
            name:                       'guestMetrics',
            streams:                    ['Microsoft-InsightsMetrics'],
            samplingFrequencyInSeconds: 60,
            counterSpecifiers,
          }],
        },
        destinations: { azureMonitorMetrics: { name: 'azureMonitorMetrics' } },
        dataFlows: [{ streams: ['Microsoft-InsightsMetrics'], destinations: ['azureMonitorMetrics'] }],
      },
    });

    await vmLog(vmId, 'Reassociando DCR à VM…');
    await monitorClient.dataCollectionRuleAssociations.create(
      azureVmId,
      'AzureMonitorAgent-association',
      { body: { dataCollectionRuleId: dcr.id } },
    );

    await vmLog(vmId, 'DCR atualizado. Métricas de memória devem aparecer em 2-3 minutos.');
  },

  async deleteVM(environmentId: string, resourceGroup: string, vmName: string, vmId: string) {
    const { compute, network } = await getClients(environmentId);
    await setVMStatus(vmId, 'deleting');
    await vmLog(vmId, 'Removendo VM…');
    try {
      await compute.virtualMachines.beginDeleteAndWait(resourceGroup, vmName);

      try {
        const diskName = `osdisk-${vmName}`;
        await compute.disks.beginDeleteAndWait(resourceGroup, diskName);
      } catch { /* disk may not exist or have different name */ }

      try {
        await network.networkInterfaces.beginDeleteAndWait(resourceGroup, `nic-${vmName}`);
        await network.publicIPAddresses.beginDeleteAndWait(resourceGroup, `pip-${vmName}`);
      } catch { /* best-effort cleanup */ }

      await pool.query('DELETE FROM virtual_machines WHERE id = $1', [vmId]);
    } catch (err) {
      await setVMStatus(vmId, 'error');
      await vmLog(vmId, `Erro ao remover: ${friendlyAuthError(err)}`, 'error');
    }
  },
};

// ─── OS image parser ──────────────────────────────────────────────────────────

function parseOsImage(osImage: string) {
  const parts = osImage.split(':');
  return {
    publisher: parts[0] || 'Canonical',
    offer:     parts[1] || '0001-com-ubuntu-server-jammy',
    sku:       parts[2] || '22_04-lts-gen2',
    version:   parts[3] || 'latest',
  };
}
