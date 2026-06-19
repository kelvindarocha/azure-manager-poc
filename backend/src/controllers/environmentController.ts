import { Request, Response } from 'express';
import { pool } from '../db';
import { azureVMService } from '../services/azureVMService';
import { encrypt } from '../utils/crypto';
import type { CreateEnvironmentDto, UpdateEnvironmentDto, Environment } from '../types';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validId(id: string, res: Response): boolean {
  if (UUID_RE.test(id)) return true;
  res.status(400).json({ error: 'Invalid id format' });
  return false;
}

const SELECT_FIELDS = `
  id, display_name, subscription_id, tenant_id, client_id, location, status, created_at, updated_at
`;

export async function listEnvironments(_req: Request, res: Response) {
  try {
    const { rows } = await pool.query<Environment>(
      `SELECT ${SELECT_FIELDS} FROM environments ORDER BY created_at DESC`,
    );
    res.json(rows);
  } catch (err) {
    console.error('[env] listEnvironments:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function getEnvironment(req: Request, res: Response) {
  if (!validId(req.params.id, res)) return;
  try {
    const { rows } = await pool.query<Environment>(
      `SELECT ${SELECT_FIELDS} FROM environments WHERE id = $1`,
      [req.params.id],
    );
    if (!rows.length) return res.status(404).json({ error: 'Environment not found' });
    res.json(rows[0]);
  } catch (err) {
    console.error('[env] getEnvironment:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function createEnvironment(req: Request, res: Response) {
  try {
    const dto: CreateEnvironmentDto = req.body;

    if (!dto.display_name?.trim()) {
      return res.status(400).json({ error: 'display_name is required' });
    }
    const rawSub = dto.subscription_id?.trim().replace(/^\{|\}$/g, '').replace(/\s/g, '').replace(/[^\x20-\x7E]/g, '').toLowerCase();
    if (!rawSub) {
      return res.status(400).json({ error: 'subscription_id is required' });
    }
    if (!UUID_RE.test(rawSub)) {
      return res.status(400).json({ error: 'subscription_id must be a valid UUID (xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx)' });
    }
    dto.subscription_id = rawSub;

    const hasSP = dto.tenant_id?.trim() && dto.client_id?.trim() && dto.client_secret?.trim();
    const status = hasSP ? 'connected' : 'unknown';
    const location = dto.location?.trim() || 'eastus2';

    const encryptedSecret = dto.client_secret?.trim()
      ? encrypt(dto.client_secret.trim())
      : null;

    const { rows } = await pool.query<Environment>(
      `INSERT INTO environments (display_name, subscription_id, tenant_id, client_id, client_secret, location, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING ${SELECT_FIELDS}`,
      [
        dto.display_name.trim(),
        dto.subscription_id,
        dto.tenant_id?.trim() || null,
        dto.client_id?.trim() || null,
        encryptedSecret,
        location,
        status,
      ],
    );

    const env = rows[0];

    azureVMService.initializeInfrastructure(env.id, location)
      .then(resources => {
        console.log(`[env] Infrastructure ready for "${env.display_name}":`, resources);
      })
      .catch(err => {
        console.error(`[env] Infrastructure init failed for "${env.display_name}":`, err instanceof Error ? err.message : err);
      });

    res.status(201).json(env);
  } catch (err) {
    console.error('[env] createEnvironment:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function updateEnvironment(req: Request, res: Response) {
  if (!validId(req.params.id, res)) return;
  try {
    const dto: UpdateEnvironmentDto = req.body;
    const { id } = req.params;

    const tenantId  = dto.tenant_id?.trim()  || null;
    const clientId  = dto.client_id?.trim()  || null;
    const rawSecret = dto.client_secret?.trim() || null;

    const encryptedSecret = rawSecret ? encrypt(rawSecret) : null;
    const hasSP = tenantId && clientId && rawSecret;

    const { rows } = await pool.query<Environment>(
      `UPDATE environments
          SET tenant_id = $1, client_id = $2, client_secret = $3,
              status = $4, updated_at = NOW()
        WHERE id = $5
       RETURNING ${SELECT_FIELDS}`,
      [tenantId, clientId, encryptedSecret, hasSP ? 'connected' : 'unknown', id],
    );
    if (!rows.length) return res.status(404).json({ error: 'Environment not found' });
    res.json(rows[0]);
  } catch (err) {
    console.error('[env] updateEnvironment:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function deleteEnvironment(req: Request, res: Response) {
  if (!validId(req.params.id, res)) return;
  try {
    const { rowCount } = await pool.query(
      'DELETE FROM environments WHERE id = $1',
      [req.params.id],
    );
    if (!rowCount) return res.status(404).json({ error: 'Environment not found' });
    res.json({ message: 'Environment removed' });
  } catch (err) {
    console.error('[env] deleteEnvironment:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}
