import { Request, Response } from 'express';
import { pool } from '../db';
import { azureVMService } from '../services/azureVMService';
import type { CreateVMDto, VirtualMachine, DashboardStats } from '../types';

const SELECT_FIELDS = `
  id, environment_id, azure_vm_id, name, resource_group, location,
  vm_size, os_type, os_image, public_ip, private_ip, admin_username,
  status, ama_installed, created_at, updated_at
`;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validId(id: string, res: Response): boolean {
  if (UUID_RE.test(id)) return true;
  res.status(400).json({ error: 'Invalid id format' });
  return false;
}

export async function getDashboardStats(req: Request, res: Response) {
  const { environmentId } = req.query as { environmentId?: string };
  if (!environmentId) return res.status(400).json({ error: 'environmentId required' });

  try {
    const { rows } = await pool.query<DashboardStats>(`
      SELECT
        COUNT(*)::int                                              AS total,
        COUNT(*) FILTER (WHERE status = 'running')::int           AS running,
        COUNT(*) FILTER (WHERE status IN ('stopped','deallocated'))::int AS stopped,
        COUNT(*) FILTER (WHERE status = 'deallocated')::int       AS deallocated,
        COUNT(*) FILTER (WHERE status = 'error')::int             AS error
      FROM virtual_machines
      WHERE environment_id = $1
    `, [environmentId]);
    res.json(rows[0]);
  } catch (err) {
    console.error('[vm] getDashboardStats:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function listVMs(req: Request, res: Response) {
  const { environmentId } = req.query as { environmentId?: string };
  if (!environmentId) return res.status(400).json({ error: 'environmentId required' });

  try {
    const { rows } = await pool.query<VirtualMachine>(
      `SELECT ${SELECT_FIELDS} FROM virtual_machines WHERE environment_id = $1 ORDER BY created_at DESC`,
      [environmentId],
    );
    res.json(rows);
  } catch (err) {
    console.error('[vm] listVMs:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function getVM(req: Request, res: Response) {
  if (!validId(req.params.id, res)) return;
  try {
    const { rows } = await pool.query<VirtualMachine>(
      `SELECT ${SELECT_FIELDS} FROM virtual_machines WHERE id = $1`,
      [req.params.id],
    );
    if (!rows.length) return res.status(404).json({ error: 'VM not found' });
    res.json(rows[0]);
  } catch (err) {
    console.error('[vm] getVM:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

const SHARED_RG = 'rg-azure-manager-poc';

export async function initializeInfrastructure(req: Request, res: Response) {
  const { environmentId, location } = req.body as { environmentId?: string; location?: string };
  if (!environmentId || !location) {
    return res.status(400).json({ error: 'environmentId and location are required' });
  }
  try {
    const result = await azureVMService.initializeInfrastructure(environmentId, location);
    res.json({ message: 'Infraestrutura inicializada com sucesso', ...result });
  } catch (err) {
    console.error('[vm] initializeInfrastructure:', err);
    res.status(500).json({ error: 'Erro ao inicializar infraestrutura' });
  }
}

const VM_NAME_RE = /^[a-zA-Z0-9-]{1,64}$/;
const USERNAME_RE = /^[a-zA-Z][a-zA-Z0-9_-]{0,31}$/;

export async function createVM(req: Request, res: Response) {
  const dto: CreateVMDto = req.body;

  if (!dto.environment_id || !dto.name || !dto.location || !dto.vm_size || !dto.os_type || !dto.os_image || !dto.admin_username || !dto.admin_password) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  if (!VM_NAME_RE.test(dto.name)) {
    return res.status(400).json({ error: 'name must be 1-64 alphanumeric/hyphen characters' });
  }

  if (!USERNAME_RE.test(dto.admin_username)) {
    return res.status(400).json({ error: 'admin_username must start with a letter, 1-32 chars, alphanumeric/underscore/hyphen' });
  }

  if (dto.admin_password.length < 12) {
    return res.status(400).json({ error: 'admin_password must be at least 12 characters' });
  }

  try {
    const { rows } = await pool.query<VirtualMachine>(
      `INSERT INTO virtual_machines
        (environment_id, name, resource_group, location, vm_size, os_type, os_image, admin_username, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'creating')
       RETURNING ${SELECT_FIELDS}`,
      [dto.environment_id, dto.name, SHARED_RG, dto.location, dto.vm_size, dto.os_type, dto.os_image, dto.admin_username],
    );

    const vm = rows[0];

    azureVMService.createVM({
      vmId: vm.id,
      environmentId: dto.environment_id,
      name: dto.name,
      resourceGroup: SHARED_RG,
      location: dto.location,
      vmSize: dto.vm_size,
      osType: dto.os_type as 'Linux' | 'Windows',
      osImage: dto.os_image,
      adminUsername: dto.admin_username,
      adminPassword: dto.admin_password,
    }).catch(err => console.error('[vm] background createVM error:', err));

    res.status(201).json(vm);
  } catch (err) {
    console.error('[vm] createVM:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function deleteVM(req: Request, res: Response) {
  if (!validId(req.params.id, res)) return;
  try {
    const { rows } = await pool.query<VirtualMachine>(
      `SELECT * FROM virtual_machines WHERE id = $1`,
      [req.params.id],
    );
    if (!rows.length) return res.status(404).json({ error: 'VM not found' });

    const vm = rows[0];

    azureVMService.deleteVM(vm.environment_id, vm.resource_group, vm.name, vm.id)
      .catch(err => console.error('[vm] background deleteVM error:', err));

    res.json({ message: 'Deletion started', id: vm.id });
  } catch (err) {
    console.error('[vm] deleteVM:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function startVM(req: Request, res: Response) {
  if (!validId(req.params.id, res)) return;
  try {
    const { rows } = await pool.query<VirtualMachine>(
      `SELECT * FROM virtual_machines WHERE id = $1`,
      [req.params.id],
    );
    if (!rows.length) return res.status(404).json({ error: 'VM not found' });
    const vm = rows[0];

    azureVMService.startVM(vm.environment_id, vm.resource_group, vm.name, vm.id)
      .catch(err => console.error('[vm] background startVM error:', err));

    res.json({ message: 'Start initiated' });
  } catch (err) {
    console.error('[vm] startVM:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function stopVM(req: Request, res: Response) {
  if (!validId(req.params.id, res)) return;
  try {
    const { rows } = await pool.query<VirtualMachine>(
      `SELECT * FROM virtual_machines WHERE id = $1`,
      [req.params.id],
    );
    if (!rows.length) return res.status(404).json({ error: 'VM not found' });
    const vm = rows[0];

    azureVMService.stopVM(vm.environment_id, vm.resource_group, vm.name, vm.id)
      .catch(err => console.error('[vm] background stopVM error:', err));

    res.json({ message: 'Stop initiated' });
  } catch (err) {
    console.error('[vm] stopVM:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function restartVM(req: Request, res: Response) {
  if (!validId(req.params.id, res)) return;
  try {
    const { rows } = await pool.query<VirtualMachine>(
      `SELECT * FROM virtual_machines WHERE id = $1`,
      [req.params.id],
    );
    if (!rows.length) return res.status(404).json({ error: 'VM not found' });
    const vm = rows[0];

    azureVMService.restartVM(vm.environment_id, vm.resource_group, vm.name, vm.id)
      .catch(err => console.error('[vm] background restartVM error:', err));

    res.json({ message: 'Restart initiated' });
  } catch (err) {
    console.error('[vm] restartVM:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function syncVMs(req: Request, res: Response) {
  const { environmentId } = req.query as { environmentId?: string };
  if (!environmentId) return res.status(400).json({ error: 'environmentId required' });

  try {
    const result = await azureVMService.syncFromAzure(environmentId);
    const parts = [
      `${result.updated} atualizada(s)`,
      result.synced  > 0 ? `${result.synced} nova(s) importada(s)` : null,
      result.removed > 0 ? `${result.removed} removida(s) do Azure Manager` : null,
    ].filter(Boolean);
    res.json({ ...result, message: `Sync concluído: ${parts.join(', ')}` });
  } catch (err) {
    console.error('[vm] syncVMs:', err);
    res.status(500).json({ error: 'Erro ao sincronizar com Azure' });
  }
}

// Simple in-process cache: "vmSize|location|osType" → { result, expiresAt }
const pricingCache = new Map<string, { data: unknown; expiresAt: number }>();

// Allowlist patterns for Azure parameters
const VM_SIZE_RE  = /^[a-zA-Z0-9_]{1,64}$/;
const LOCATION_RE = /^[a-z0-9-]{1,50}$/;

export async function getVMPricing(req: Request, res: Response) {
  const { location, vmSize, osType } = req.query as { location?: string; vmSize?: string; osType?: string };

  if (!location || !vmSize || !osType) {
    return res.status(400).json({ error: 'location, vmSize, osType are required' });
  }

  if (!VM_SIZE_RE.test(vmSize)) {
    return res.status(400).json({ error: 'Invalid vmSize format' });
  }
  if (!LOCATION_RE.test(location)) {
    return res.status(400).json({ error: 'Invalid location format' });
  }
  if (osType !== 'Linux' && osType !== 'Windows') {
    return res.status(400).json({ error: 'osType must be Linux or Windows' });
  }

  const cacheKey = `${vmSize}|${location}|${osType}`;
  const cached = pricingCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return res.json(cached.data);
  }

  try {
    const filter = `armSkuName eq '${vmSize}' and armRegionName eq '${location}' and priceType eq 'Consumption'`;
    const url = `https://prices.azure.com/api/retail/prices?api-version=2023-01-01-preview&$filter=${encodeURIComponent(filter)}`;

    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`Azure Pricing API returned ${response.status}`);

    const raw = (await response.json()) as { Items?: Array<{ retailPrice: number; currencyCode: string; productName: string; skuName: string }> };
    const items = raw.Items ?? [];
    const isWindows = osType === 'Windows';

    const filtered = items.filter(item => {
      const sku = item.skuName ?? '';
      if (sku.includes('Spot') || sku.includes('Low Priority')) return false;
      const product = item.productName ?? '';
      return isWindows ? product.includes('Windows') : !product.includes('Windows');
    });

    if (!filtered.length) {
      const data = { pricePerHour: null, pricePerMonth: null, currency: 'USD' };
      pricingCache.set(cacheKey, { data, expiresAt: Date.now() + 5 * 60_000 });
      return res.json(data);
    }

    const item = filtered[0];
    const pricePerHour = item.retailPrice;
    const data = {
      pricePerHour: parseFloat(pricePerHour.toFixed(4)),
      pricePerMonth: parseFloat((pricePerHour * 730).toFixed(2)),
      currency: item.currencyCode ?? 'USD',
    };

    pricingCache.set(cacheKey, { data, expiresAt: Date.now() + 60 * 60_000 });
    res.json(data);
  } catch (err) {
    console.error('[pricing] Error:', err);
    res.status(500).json({ error: 'Failed to fetch pricing from Azure' });
  }
}

export async function getVMMetrics(req: Request, res: Response) {
  if (!validId(req.params.id, res)) return;
  try {
    const { rows } = await pool.query<{ environment_id: string; azure_vm_id: string | null; os_type: string }>(
      `SELECT environment_id, azure_vm_id, os_type FROM virtual_machines WHERE id = $1`,
      [req.params.id],
    );
    if (!rows.length) return res.status(404).json({ error: 'VM not found' });

    const { environment_id, azure_vm_id, os_type } = rows[0];
    if (!azure_vm_id) return res.status(400).json({ error: 'VM not yet provisioned in Azure' });

    const metrics = await azureVMService.getVMMetrics(environment_id, azure_vm_id, os_type);
    res.json(metrics);
  } catch (err) {
    console.error('[vm] getVMMetrics:', err);
    res.status(500).json({ error: 'Erro ao buscar métricas' });
  }
}

export async function debugVMMetrics(req: Request, res: Response) {
  if (!validId(req.params.id, res)) return;
  try {
    const { rows } = await pool.query<{ environment_id: string; azure_vm_id: string | null; os_type: string }>(
      `SELECT environment_id, azure_vm_id, os_type FROM virtual_machines WHERE id = $1`,
      [req.params.id],
    );
    if (!rows.length) return res.status(404).json({ error: 'VM not found' });
    const { environment_id, azure_vm_id, os_type } = rows[0];
    if (!azure_vm_id) return res.status(400).json({ error: 'VM not provisioned in Azure' });

    const debug = await azureVMService.debugVMMetrics(environment_id, azure_vm_id, os_type);
    res.json(debug);
  } catch (err) {
    console.error('[vm] debugVMMetrics:', err);
    res.status(500).json({ error: 'Erro ao buscar dados de debug' });
  }
}

export async function fixDCR(req: Request, res: Response) {
  if (!validId(req.params.id, res)) return;
  try {
    const { rows } = await pool.query<VirtualMachine>(
      `SELECT * FROM virtual_machines WHERE id = $1`, [req.params.id],
    );
    if (!rows.length) return res.status(404).json({ error: 'VM not found' });
    const vm = rows[0];
    if (!vm.azure_vm_id) return res.status(400).json({ error: 'VM not provisioned in Azure' });

    azureVMService.fixDCR({
      environmentId: vm.environment_id,
      vmId:          vm.id,
      azureVmId:     vm.azure_vm_id,
      vmName:        vm.name,
      resourceGroup: vm.resource_group,
      location:      vm.location,
      osType:        vm.os_type,
    }).catch(err => console.error('[vm] background fixDCR error:', err));

    res.json({ message: 'Atualização do DCR iniciada. Acompanhe pelos logs da VM.' });
  } catch (err) {
    console.error('[vm] fixDCR:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function installAMA(req: Request, res: Response) {
  if (!validId(req.params.id, res)) return;
  try {
    const { rows } = await pool.query<VirtualMachine>(
      `SELECT * FROM virtual_machines WHERE id = $1`,
      [req.params.id],
    );
    if (!rows.length) return res.status(404).json({ error: 'VM not found' });

    const vm = rows[0];
    if (!vm.azure_vm_id) return res.status(400).json({ error: 'VM not yet provisioned in Azure' });
    if (vm.status !== 'running') return res.status(400).json({ error: 'VM must be running to install AMA' });

    azureVMService.installMonitoringAgent({
      environmentId: vm.environment_id,
      vmId:          vm.id,
      azureVmId:     vm.azure_vm_id,
      vmName:        vm.name,
      resourceGroup: vm.resource_group,
      location:      vm.location,
      osType:        vm.os_type,
    }).catch(err => console.error('[vm] background installAMA error:', err));

    res.json({ message: 'Instalação do Azure Monitor Agent iniciada. Acompanhe pelos logs da VM.' });
  } catch (err) {
    console.error('[vm] installAMA:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function getVMLogs(req: Request, res: Response) {
  if (!validId(req.params.id, res)) return;
  try {
    const { rows } = await pool.query(
      `SELECT id, message, level, created_at
       FROM vm_logs WHERE vm_id = $1
       ORDER BY created_at ASC LIMIT 500`,
      [req.params.id],
    );
    res.json(rows);
  } catch (err) {
    console.error('[vm] getVMLogs:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}
