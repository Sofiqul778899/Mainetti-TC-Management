import { Router, Request, Response, NextFunction } from 'express';
import sql from 'mssql';
import { ensureSqlServerSchema, getDbHealth, getSqlPool, isTransientSqlError } from '../db.ts';
import { buildColumnMigrationSql } from '../sqlSchemaBuilder.ts';
import {
  chunkArray,
  makeUniqueTruncatedId,
  preparePisForSqlPersistence,
} from '../piPersistenceHelper.ts';
import type { PIData, PIProductItem, FieldChangeRecord } from '../../src/types/tc.ts';
import {
  ALLOWED_TABLE_LAYOUT_KEYS,
  DEFAULT_TABLE_COLUMN_ORDERS,
  GlobalTableLayouts,
  TableLayoutKey,
  normalizeAllTableLayouts,
  normalizeTableLayout,
} from '../../src/utils/tableColumnLayouts.ts';
import {
  getAuthStatus,
  setupInitialAdmin,
  authenticateUser,
  createSessionToken,
  verifySessionToken,
  revokeSessionToken,
  listAuthUsers,
  getAuthUserById,
  createAuthUser,
  updateAuthUserPermissions,
  changeUserPassword,
  deleteAuthUser,
  SessionTokenPayload,
} from '../auth.ts';
import { createSampleDeliveryRouter } from './sampleDelivery.ts';

const router = Router();

interface AuthenticatedRequest extends Request {
  authUser?: SessionTokenPayload;
}

function extractBearerToken(req: Request): string {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return '';
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ ok: false, error: 'Authentication required. Please sign in.' });
    return;
  }
  req.authUser = payload;
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (req.authUser?.role !== 'Admin') {
    res.status(403).json({ ok: false, error: 'Administrator privileges required.' });
    return;
  }
  next();
}

async function getVerifiedSqlPool(): Promise<sql.ConnectionPool | null> {
  const pool = await getSqlPool(false);
  if (!pool) return null;
  try {
    await pool.request().query('SELECT 1 AS ok');
    return pool;
  } catch (err) {
    if (isTransientSqlError(err)) {
      return await getSqlPool(true);
    }
    return await getSqlPool(true);
  }
}

let massBalanceColumnsVerified = false;

async function ensureMassBalanceColumns(pool: sql.ConnectionPool, force = false): Promise<void> {
  if (massBalanceColumnsVerified && !force) return;
  const tableCheck = await pool
    .request()
    .query(
      "SELECT OBJECT_ID(N'dbo.mass_balance_purchases', N'U') AS p_id, OBJECT_ID(N'dbo.mass_balance_ledger', N'U') AS l_id"
    );
  if (!tableCheck.recordset[0]?.p_id || !tableCheck.recordset[0]?.l_id) {
    await ensureSqlServerSchema(pool, true);
  } else {
    const statements = [
      buildColumnMigrationSql({
        table: 'dbo.mass_balance_purchases',
        column: 'supplier_name',
        definition: 'NVARCHAR(255) NULL',
      }),
      buildColumnMigrationSql({
        table: 'dbo.mass_balance_purchases',
        column: 'shipment_date',
        definition: 'NVARCHAR(32) NULL',
      }),
      buildColumnMigrationSql({
        table: 'dbo.mass_balance_ledger',
        column: 'sold_standard',
        definition: 'NVARCHAR(16) NULL',
      }),
    ];
    for (const stmt of statements) {
      await pool.request().query(stmt);
    }
  }
  massBalanceColumnsVerified = true;
}

function isMissingColumnError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const num = Number((err as any).number);
  const msg = String((err as any).message || '').toLowerCase();
  return num === 207 || msg.includes('invalid column name');
}

function toStr(val: unknown, maxLen = 500): string {
  if (val === null || val === undefined) return '';
  return String(val).slice(0, maxLen);
}

function toOptStr(val: unknown, maxLen = 500): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  return s ? s.slice(0, maxLen) : null;
}

function toNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function toOptInt(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Math.trunc(Number(val));
  return Number.isFinite(n) ? n : null;
}

function parseJsonArray<T>(raw: unknown): T[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function bindPiInputs(req: sql.Request, suffix: string, pi: PIData, id: string, piNumber: string): void {
  req.input(`id${suffix}`, sql.NVarChar(100), id);
  req.input(`pi_number${suffix}`, sql.NVarChar(100), piNumber);
  req.input(`customer${suffix}`, sql.NVarChar(255), toStr(pi.customer, 255));
  req.input(`buyer${suffix}`, sql.NVarChar(255), toStr(pi.buyer, 255));
  req.input(`order_date${suffix}`, sql.NVarChar(32), toStr(pi.orderDate, 32));
  req.input(`pi_age_days${suffix}`, sql.Int, Math.trunc(toNum(pi.piAgeDays, 0)));
  req.input(`tc_status${suffix}`, sql.NVarChar(64), toStr(pi.tcStatus || 'Not Requested', 64));
  req.input(`tc_cost${suffix}`, sql.Decimal(18, 2), toNum(pi.tcCost, 0));
  req.input(`payment_status${suffix}`, sql.NVarChar(32), toStr(pi.paymentStatus || 'Pending', 32));
  req.input(`expected_tc_date${suffix}`, sql.NVarChar(32), toStr(pi.expectedTcDate, 32));
  req.input(`delivery_status${suffix}`, sql.NVarChar(64), toStr(pi.deliveryStatus || 'Pending Dispatch', 64));
  req.input(`invoice_number${suffix}`, sql.NVarChar(128), toOptStr(pi.invoiceNumber, 128));
  req.input(`invoice_date${suffix}`, sql.NVarChar(32), toOptStr(pi.invoiceDate, 32));
  req.input(`model${suffix}`, sql.NVarChar(255), toOptStr(pi.model, 255));
  req.input(`standard${suffix}`, sql.NVarChar(64), toStr(pi.standard || 'GRS', 64));
  req.input(`cert_body${suffix}`, sql.NVarChar(128), toStr(pi.certBody || 'Control Union', 128));
  req.input(`quantity_pcs${suffix}`, sql.Decimal(18, 2), toNum(pi.quantityPcs, 0));
  req.input(`order_quantity${suffix}`, sql.Decimal(18, 2), toNum(pi.orderQuantity ?? pi.quantityPcs, 0));
  req.input(`delivery_quantity${suffix}`, sql.Decimal(18, 2), toNum(pi.deliveryQuantity, 0));
  req.input(`balance_quantity${suffix}`, sql.Decimal(18, 2), toNum(pi.balanceQuantity, 0));
  req.input(`product_description${suffix}`, sql.NVarChar(500), toStr(pi.productDescription, 500));
  req.input(`factory_unit${suffix}`, sql.NVarChar(128), toStr(pi.factoryUnit, 128));
  req.input(`po_reference${suffix}`, sql.NVarChar(255), toStr(pi.poReference, 255));
  req.input(`season${suffix}`, sql.NVarChar(64), toStr(pi.season, 64));
  req.input(`contact_person${suffix}`, sql.NVarChar(255), toOptStr(pi.contactPerson, 255));
  req.input(`order_status${suffix}`, sql.NVarChar(64), toOptStr(pi.orderStatus, 64));
  req.input(`attention_reason${suffix}`, sql.NVarChar(500), toOptStr(pi.attentionReason, 500));
  req.input(`notes${suffix}`, sql.NVarChar(sql.MAX), pi.notes ? String(pi.notes) : null);

  req.input(`last_challan_number${suffix}`, sql.NVarChar(128), toOptStr(pi.lastChallanNumber, 128));
  req.input(`last_delivery_date${suffix}`, sql.NVarChar(32), toOptStr(pi.lastDeliveryDate, 32));
  req.input(
    `all_challan_numbers_json${suffix}`,
    sql.NVarChar(sql.MAX),
    Array.isArray(pi.allChallanNumbers) ? JSON.stringify(pi.allChallanNumbers) : null
  );
  req.input(`delivery_count${suffix}`, sql.Int, toOptInt(pi.deliveryCount));
  req.input(`customer_address${suffix}`, sql.NVarChar(500), toOptStr(pi.customerAddress, 500));
  req.input(`delivery_address${suffix}`, sql.NVarChar(500), toOptStr(pi.deliveryAddress, 500));
  req.input(`deliver_to_company${suffix}`, sql.NVarChar(255), toOptStr(pi.deliverToCompany, 255));
  req.input(`delivery_van_no${suffix}`, sql.NVarChar(64), toOptStr(pi.deliveryVanNo, 64));

  req.input(`tc_request_date${suffix}`, sql.NVarChar(32), toOptStr(pi.tcRequestDate, 32));
  req.input(`received_commercial_doc_date${suffix}`, sql.NVarChar(32), toOptStr(pi.receivedCommercialDocDate, 32));
  req.input(`draft_tc_date${suffix}`, sql.NVarChar(32), toOptStr(pi.draftTcDate, 32));
  req.input(`draft_confirmation_date${suffix}`, sql.NVarChar(32), toOptStr(pi.draftConfirmationDate, 32));
  req.input(`revision_qty${suffix}`, sql.Int, toOptInt(pi.revisionQty) ?? 0);
  req.input(`final_tc_apply_date${suffix}`, sql.NVarChar(32), toOptStr(pi.finalTcApplyDate, 32));
  req.input(`final_tc_received_date${suffix}`, sql.NVarChar(32), toOptStr(pi.finalTcReceivedDate, 32));
  req.input(`tc_number${suffix}`, sql.NVarChar(128), toOptStr(pi.tcNumber, 128));

  req.input(`last_updated_date${suffix}`, sql.NVarChar(64), toOptStr(pi.lastUpdatedDate, 64));
  req.input(`updated_by${suffix}`, sql.NVarChar(128), toOptStr(pi.updatedBy, 128));
}

const PI_INSERT_COLUMNS = `
  id, pi_number, customer, buyer, order_date, pi_age_days, tc_status, tc_cost,
  payment_status, expected_tc_date, delivery_status, invoice_number, invoice_date,
  model, standard, cert_body, quantity_pcs, order_quantity, delivery_quantity,
  balance_quantity, product_description, factory_unit, po_reference, season,
  contact_person, order_status, attention_reason, notes,
  last_challan_number, last_delivery_date, all_challan_numbers_json, delivery_count,
  customer_address, delivery_address, deliver_to_company, delivery_van_no,
  tc_request_date, received_commercial_doc_date, draft_tc_date, draft_confirmation_date,
  revision_qty, final_tc_apply_date, final_tc_received_date, tc_number,
  last_updated_date, updated_by
`;

function buildPiValueTuple(suffix: string): string {
  return `(
    @id${suffix}, @pi_number${suffix}, @customer${suffix}, @buyer${suffix}, @order_date${suffix}, @pi_age_days${suffix}, @tc_status${suffix}, @tc_cost${suffix},
    @payment_status${suffix}, @expected_tc_date${suffix}, @delivery_status${suffix}, @invoice_number${suffix}, @invoice_date${suffix},
    @model${suffix}, @standard${suffix}, @cert_body${suffix}, @quantity_pcs${suffix}, @order_quantity${suffix}, @delivery_quantity${suffix},
    @balance_quantity${suffix}, @product_description${suffix}, @factory_unit${suffix}, @po_reference${suffix}, @season${suffix},
    @contact_person${suffix}, @order_status${suffix}, @attention_reason${suffix}, @notes${suffix},
    @last_challan_number${suffix}, @last_delivery_date${suffix}, @all_challan_numbers_json${suffix}, @delivery_count${suffix},
    @customer_address${suffix}, @delivery_address${suffix}, @deliver_to_company${suffix}, @delivery_van_no${suffix},
    @tc_request_date${suffix}, @received_commercial_doc_date${suffix}, @draft_tc_date${suffix}, @draft_confirmation_date${suffix},
    @revision_qty${suffix}, @final_tc_apply_date${suffix}, @final_tc_received_date${suffix}, @tc_number${suffix},
    @last_updated_date${suffix}, @updated_by${suffix}
  )`;
}

async function upsertSinglePiTx(tx: sql.Transaction, pi: PIData): Promise<void> {
  const id = toStr(pi.id, 100).trim();
  const piNumber = toStr(pi.piNumber, 100).trim();
  if (!id || !piNumber) {
    throw new Error('Each PI record must include a valid id and piNumber.');
  }

  // Safely resolve existing row without MERGE multi-row ambiguity
  const matchByPi = await new sql.Request(tx)
    .input('pi_number', sql.NVarChar(100), piNumber)
    .query('SELECT id FROM dbo.proforma_invoices WHERE pi_number = @pi_number');

  let persistedPiId: string | null = matchByPi.recordset[0]?.id || null;
  if (!persistedPiId) {
    const matchById = await new sql.Request(tx)
      .input('id', sql.NVarChar(100), id)
      .query('SELECT id FROM dbo.proforma_invoices WHERE id = @id');
    persistedPiId = matchById.recordset[0]?.id || null;
  }

  if (persistedPiId) {
    const updateReq = new sql.Request(tx);
    bindPiInputs(updateReq, '', pi, persistedPiId, piNumber);
    await updateReq.query(`
      UPDATE dbo.proforma_invoices SET
        pi_number = @pi_number,
        customer = @customer,
        buyer = @buyer,
        order_date = @order_date,
        pi_age_days = @pi_age_days,
        tc_status = @tc_status,
        tc_cost = @tc_cost,
        payment_status = @payment_status,
        expected_tc_date = @expected_tc_date,
        delivery_status = @delivery_status,
        invoice_number = @invoice_number,
        invoice_date = @invoice_date,
        model = @model,
        standard = @standard,
        cert_body = @cert_body,
        quantity_pcs = @quantity_pcs,
        order_quantity = @order_quantity,
        delivery_quantity = @delivery_quantity,
        balance_quantity = @balance_quantity,
        product_description = @product_description,
        factory_unit = @factory_unit,
        po_reference = @po_reference,
        season = @season,
        contact_person = @contact_person,
        order_status = @order_status,
        attention_reason = @attention_reason,
        notes = @notes,
        last_challan_number = @last_challan_number,
        last_delivery_date = @last_delivery_date,
        all_challan_numbers_json = @all_challan_numbers_json,
        delivery_count = @delivery_count,
        customer_address = @customer_address,
        delivery_address = @delivery_address,
        deliver_to_company = @deliver_to_company,
        delivery_van_no = @delivery_van_no,
        tc_request_date = @tc_request_date,
        received_commercial_doc_date = @received_commercial_doc_date,
        draft_tc_date = @draft_tc_date,
        draft_confirmation_date = @draft_confirmation_date,
        revision_qty = @revision_qty,
        final_tc_apply_date = @final_tc_apply_date,
        final_tc_received_date = @final_tc_received_date,
        tc_number = @tc_number,
        last_updated_date = @last_updated_date,
        updated_by = @updated_by,
        updated_at = SYSUTCDATETIME()
      WHERE id = @id
    `);
  } else {
    persistedPiId = id;
    const insertReq = new sql.Request(tx);
    bindPiInputs(insertReq, '', pi, persistedPiId, piNumber);
    await insertReq.query(`
      INSERT INTO dbo.proforma_invoices (${PI_INSERT_COLUMNS})
      VALUES ${buildPiValueTuple('')}
    `);
  }

  // Replace product items for this PI with strictly unique IDs
  await new sql.Request(tx)
    .input('pi_id', sql.NVarChar(100), persistedPiId)
    .query('DELETE FROM dbo.pi_product_items WHERE pi_id = @pi_id');

  if (Array.isArray(pi.productItems) && pi.productItems.length > 0) {
    const usedItemIds = new Set<string>();
    const normalizedItems = pi.productItems
      .filter((item) => item && typeof item === 'object')
      .map((item, idx) => ({
        item,
        itemId: makeUniqueTruncatedId(
          String(item.id || '').trim(),
          `${persistedPiId}_item_${idx + 1}`,
          120,
          usedItemIds
        ),
        slNo: toOptInt(item.slNo) ?? idx + 1,
      }));

    for (const batch of chunkArray(normalizedItems, 100)) {
      const itemReq = new sql.Request(tx);
      const tuples: string[] = [];
      batch.forEach(({ item, itemId, slNo }, bIdx) => {
        const s = `_${bIdx}`;
        itemReq.input(`id${s}`, sql.NVarChar(120), itemId);
        itemReq.input(`pi_id${s}`, sql.NVarChar(100), persistedPiId!);
        itemReq.input(`sl_no${s}`, sql.Int, slNo);
        itemReq.input(`style_no${s}`, sql.NVarChar(255), toStr(item.styleNo, 255));
        itemReq.input(`model_product${s}`, sql.NVarChar(255), toStr(item.modelProduct, 255));
        itemReq.input(`width${s}`, sql.NVarChar(64), toOptStr(item.width, 64));
        itemReq.input(`length${s}`, sql.NVarChar(64), toOptStr(item.length, 64));
        itemReq.input(`gusset${s}`, sql.NVarChar(64), toOptStr(item.gusset, 64));
        itemReq.input(`flap${s}`, sql.NVarChar(64), toOptStr(item.flap, 64));
        itemReq.input(`order_qty${s}`, sql.Decimal(18, 2), toNum(item.orderQty, 0));
        itemReq.input(`delivery_qty${s}`, sql.Decimal(18, 2), toNum(item.deliveryQty, 0));
        itemReq.input(`pkt_box${s}`, sql.NVarChar(64), toOptStr(item.pktBox, 64));
        itemReq.input(`balance_qty${s}`, sql.NVarChar(64), toOptStr(item.balanceQty, 64));
        itemReq.input(`pi_number${s}`, sql.NVarChar(100), toOptStr(item.piNumber || piNumber, 100));
        tuples.push(
          `(@id${s}, @pi_id${s}, @sl_no${s}, @style_no${s}, @model_product${s}, @width${s}, @length${s}, @gusset${s}, @flap${s}, @order_qty${s}, @delivery_qty${s}, @pkt_box${s}, @balance_qty${s}, @pi_number${s})`
        );
      });

      await itemReq.query(`
        INSERT INTO dbo.pi_product_items (
          id, pi_id, sl_no, style_no, model_product, width, length, gusset, flap,
          order_qty, delivery_qty, pkt_box, balance_qty, pi_number
        ) VALUES ${tuples.join(', ')}
      `);
    }
  }

  // Replace change history for this PI
  await new sql.Request(tx)
    .input('pi_id', sql.NVarChar(100), persistedPiId)
    .query('DELETE FROM dbo.pi_change_history WHERE pi_id = @pi_id');

  if (Array.isArray(pi.changeHistory) && pi.changeHistory.length > 0) {
    const validHistory = pi.changeHistory.filter((h) => h && typeof h === 'object');
    for (const batch of chunkArray(validHistory, 250)) {
      const hReq = new sql.Request(tx);
      const tuples: string[] = [];
      batch.forEach((h, bIdx) => {
        const s = `_${bIdx}`;
        hReq.input(`pi_id${s}`, sql.NVarChar(100), persistedPiId!);
        hReq.input(`timestamp${s}`, sql.NVarChar(64), toStr(h.timestamp, 64));
        hReq.input(`field_label${s}`, sql.NVarChar(128), toStr(h.fieldLabel, 128));
        hReq.input(
          `old_value${s}`,
          sql.NVarChar(sql.MAX),
          h.oldValue !== undefined && h.oldValue !== null ? String(h.oldValue) : null
        );
        hReq.input(
          `new_value${s}`,
          sql.NVarChar(sql.MAX),
          h.newValue !== undefined && h.newValue !== null ? String(h.newValue) : null
        );
        tuples.push(`(@pi_id${s}, @timestamp${s}, @field_label${s}, @old_value${s}, @new_value${s})`);
      });

      await hReq.query(`
        INSERT INTO dbo.pi_change_history (pi_id, [timestamp], field_label, old_value, new_value)
        VALUES ${tuples.join(', ')}
      `);
    }
  }
}

router.get('/health', async (_req: Request, res: Response) => {
  const health = await getDbHealth(false);
  res.json({ ok: true, ...health });
});

// ============================================================================
// Authentication & User Management Routes
// ============================================================================

router.get('/auth/status', async (_req: Request, res: Response) => {
  try {
    const pool = await getVerifiedSqlPool();
    const status = await getAuthStatus(pool);
    res.json({ ok: true, ...status });
  } catch (err) {
    console.error('GET /api/auth/status error:', err);
    res.status(500).json({ ok: false, error: 'Failed to inspect authentication status.' });
  }
});

router.post('/auth/setup-admin', async (req: Request, res: Response) => {
  try {
    const pool = await getVerifiedSqlPool();
    const { username, displayName, password } = req.body || {};
    const result = await setupInitialAdmin(pool, { username, displayName, password });
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    const token = createSessionToken(result.user);
    res.status(201).json({ ok: true, token, user: result.user });
  } catch (err) {
    console.error('POST /api/auth/setup-admin error:', err);
    res.status(500).json({ ok: false, error: 'Failed to initialize administrator account.' });
  }
});

router.post('/auth/login', async (req: Request, res: Response) => {
  try {
    const pool = await getVerifiedSqlPool();
    const { username, password } = req.body || {};
    const result = await authenticateUser(pool, { username, password });
    if (!result.ok) {
      res.status(401).json({ ok: false, error: result.error });
      return;
    }
    const token = createSessionToken(result.user);
    res.json({ ok: true, token, user: result.user });
  } catch (err) {
    console.error('POST /api/auth/login error:', err);
    res.status(500).json({ ok: false, error: 'Authentication failed.' });
  }
});

router.post('/auth/logout', (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  if (token) {
    revokeSessionToken(token);
  }
  res.json({ ok: true });
});

router.get('/auth/me', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const pool = await getVerifiedSqlPool();
    const freshUser = await getAuthUserById(pool, req.authUser!.sub);
    if (!freshUser) {
      res.status(401).json({ ok: false, error: 'User account is no longer active.' });
      return;
    }
    res.json({ ok: true, user: freshUser });
  } catch (err) {
    console.error('GET /api/auth/me error:', err);
    res.status(500).json({ ok: false, error: 'Failed to verify session.' });
  }
});

router.post('/auth/change-password', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const pool = await getVerifiedSqlPool();
    const { currentPassword, newPassword } = req.body || {};
    const result = await changeUserPassword(pool, {
      userId: req.authUser!.sub,
      username: req.authUser!.username,
      currentPassword,
      newPassword,
    });
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('POST /api/auth/change-password error:', err);
    res.status(500).json({ ok: false, error: 'Failed to update password.' });
  }
});

router.get('/auth/users', requireAuth, requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const pool = await getVerifiedSqlPool();
    const users = await listAuthUsers(pool);
    res.json({ ok: true, users });
  } catch (err) {
    console.error('GET /api/auth/users error:', err);
    res.status(500).json({ ok: false, error: 'Failed to fetch user accounts.' });
  }
});

router.post('/auth/users', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const pool = await getVerifiedSqlPool();
    const { username, displayName, role, password, permissions } = req.body || {};
    const result = await createAuthUser(pool, { username, displayName, role, password, permissions });
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.status(201).json({ ok: true, user: result.user });
  } catch (err) {
    console.error('POST /api/auth/users error:', err);
    res.status(500).json({ ok: false, error: 'Failed to create user account.' });
  }
});

router.put('/auth/users/:id/permissions', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const pool = await getVerifiedSqlPool();
    const result = await updateAuthUserPermissions(pool, req.params.id, req.body?.permissions);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, user: result.user });
  } catch (err) {
    console.error('PUT /api/auth/users/:id/permissions error:', err);
    res.status(500).json({ ok: false, error: 'Failed to update user permissions.' });
  }
});

router.delete('/auth/users/:id', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const pool = await getVerifiedSqlPool();
    const result = await deleteAuthUser(pool, req.params.id, req.authUser!.sub);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/auth/users/:id error:', err);
    res.status(500).json({ ok: false, error: 'Failed to delete user account.' });
  }
});

router.post('/db/init', requireAuth, async (_req: Request, res: Response) => {
  const health = await getDbHealth(true);
  if (!health.connected) {
    res.status(503).json({ ok: false, ...health });
    return;
  }
  res.json({ ok: true, ...health });
});

router.get('/pis', requireAuth, async (_req: Request, res: Response) => {
  const pool = await getVerifiedSqlPool();
  if (!pool) {
    res.status(503).json({ ok: false, error: 'SQL Server Express is not connected' });
    return;
  }

  const runPiSelect = () =>
    Promise.all([
      pool.request().query(`
        SELECT
          id, pi_number, customer, buyer, order_date, pi_age_days, tc_status, tc_cost,
          payment_status, expected_tc_date, delivery_status, invoice_number, invoice_date,
          model, standard, cert_body, quantity_pcs, order_quantity, delivery_quantity,
          balance_quantity, product_description, factory_unit, po_reference, season,
          contact_person, order_status, attention_reason, notes,
          last_challan_number, last_delivery_date, all_challan_numbers_json, delivery_count,
          customer_address, delivery_address, deliver_to_company, delivery_van_no,
          tc_request_date, received_commercial_doc_date, draft_tc_date, draft_confirmation_date,
          revision_qty, final_tc_apply_date, final_tc_received_date, tc_number,
          last_updated_date, updated_by
        FROM dbo.proforma_invoices
        ORDER BY order_date DESC, pi_number DESC
      `),
      pool.request().query(`
        SELECT id, pi_id, sl_no, style_no, model_product, width, length, gusset, flap,
               order_qty, delivery_qty, pkt_box, balance_qty, pi_number
        FROM dbo.pi_product_items
        ORDER BY sl_no ASC
      `),
      pool.request().query(`
        SELECT pi_id, [timestamp], field_label, old_value, new_value
        FROM dbo.pi_change_history
        ORDER BY id ASC
      `),
      pool
        .request()
        .input('key', sql.NVarChar(128), 'active_file_info')
        .query('SELECT setting_value FROM dbo.app_settings WHERE setting_key = @key'),
    ]);

  try {
    let queryResults;
    try {
      queryResults = await runPiSelect();
    } catch (err) {
      if (isMissingColumnError(err)) {
        await ensureSqlServerSchema(pool, true);
        queryResults = await runPiSelect();
      } else {
        throw err;
      }
    }
    const [piRes, itemsRes, historyRes, fileInfoRes] = queryResults;

    const itemsMap = new Map<string, PIProductItem[]>();
    for (const row of itemsRes.recordset) {
      const list = itemsMap.get(row.pi_id) || [];
      list.push({
        id: row.id,
        slNo: row.sl_no ?? undefined,
        styleNo: row.style_no || '',
        modelProduct: row.model_product || '',
        width: row.width ?? undefined,
        length: row.length ?? undefined,
        gusset: row.gusset ?? undefined,
        flap: row.flap ?? undefined,
        orderQty: Number(row.order_qty || 0),
        deliveryQty: Number(row.delivery_qty || 0),
        pktBox: row.pkt_box ?? undefined,
        balanceQty: row.balance_qty ?? undefined,
        piNumber: row.pi_number ?? undefined,
      });
      itemsMap.set(row.pi_id, list);
    }

    const historyMap = new Map<string, FieldChangeRecord[]>();
    for (const row of historyRes.recordset) {
      const list = historyMap.get(row.pi_id) || [];
      list.push({
        timestamp: row.timestamp,
        fieldLabel: row.field_label,
        oldValue: row.old_value ?? '',
        newValue: row.new_value ?? '',
      });
      historyMap.set(row.pi_id, list);
    }

    const pis: PIData[] = piRes.recordset.map((row) => ({
      id: row.id,
      piNumber: row.pi_number,
      customer: row.customer,
      buyer: row.buyer,
      orderDate: row.order_date,
      piAgeDays: Number(row.pi_age_days || 0),
      tcStatus: row.tc_status,
      tcCost: Number(row.tc_cost || 0),
      paymentStatus: row.payment_status,
      expectedTcDate: row.expected_tc_date || '',
      deliveryStatus: row.delivery_status,
      invoiceNumber: row.invoice_number ?? '',
      invoiceDate: row.invoice_date ?? undefined,
      model: row.model ?? undefined,
      standard: row.standard || 'GRS',
      certBody: row.cert_body || 'Control Union',
      quantityPcs: Number(row.quantity_pcs || 0),
      orderQuantity: Number(row.order_quantity || 0),
      deliveryQuantity: Number(row.delivery_quantity || 0),
      balanceQuantity: Number(row.balance_quantity || 0),
      productDescription: row.product_description || '',
      factoryUnit: row.factory_unit || '',
      poReference: row.po_reference || '',
      season: row.season || '',
      contactPerson: row.contact_person ?? undefined,
      orderStatus: row.order_status ?? undefined,
      attentionReason: row.attention_reason ?? undefined,
      notes: row.notes ?? undefined,
      lastChallanNumber: row.last_challan_number ?? undefined,
      lastDeliveryDate: row.last_delivery_date ?? undefined,
      allChallanNumbers: parseJsonArray<string>(row.all_challan_numbers_json),
      deliveryCount: row.delivery_count ?? undefined,
      customerAddress: row.customer_address ?? undefined,
      deliveryAddress: row.delivery_address ?? undefined,
      deliverToCompany: row.deliver_to_company ?? undefined,
      deliveryVanNo: row.delivery_van_no ?? undefined,
      tcRequestDate: row.tc_request_date ?? undefined,
      receivedCommercialDocDate: row.received_commercial_doc_date ?? undefined,
      draftTcDate: row.draft_tc_date ?? undefined,
      draftConfirmationDate: row.draft_confirmation_date ?? undefined,
      revisionQty: row.revision_qty ?? undefined,
      finalTcApplyDate: row.final_tc_apply_date ?? undefined,
      finalTcReceivedDate: row.final_tc_received_date ?? undefined,
      tcNumber: row.tc_number ?? undefined,
      lastUpdatedDate: row.last_updated_date ?? undefined,
      updatedBy: row.updated_by ?? undefined,
      productItems: itemsMap.get(row.id) || [],
      changeHistory: historyMap.get(row.id) || [],
    }));

    let fileInfo = null;
    if (fileInfoRes.recordset[0]?.setting_value) {
      try {
        fileInfo = JSON.parse(fileInfoRes.recordset[0].setting_value);
      } catch {
        fileInfo = null;
      }
    }

    res.json({ ok: true, data: pis, fileInfo });
  } catch (err) {
    console.error('GET /api/pis error:', err);
    res.status(500).json({ ok: false, error: 'Failed to load PI records from SQL Server' });
  }
});

router.put('/pis/replace-all', requireAuth, async (req: Request, res: Response) => {
  const pool = await getVerifiedSqlPool();
  if (!pool) {
    res.status(503).json({ ok: false, error: 'SQL Server Express is not connected' });
    return;
  }

  const { data, fileInfo } = req.body || {};
  if (!Array.isArray(data)) {
    res.status(400).json({ ok: false, error: 'Request body must include a data array' });
    return;
  }

  const prepared = preparePisForSqlPersistence(data as PIData[]);

  const executeReplaceTx = async () => {
    const tx = new sql.Transaction(pool);
    try {
      await tx.begin();

      // Clear child tables explicitly before parent to avoid large cascade lock overhead
      await new sql.Request(tx).query('DELETE FROM dbo.pi_product_items');
      await new sql.Request(tx).query('DELETE FROM dbo.pi_change_history');
      await new sql.Request(tx).query('DELETE FROM dbo.proforma_invoices');

      // Multi-row parameterized INSERTs (35 PIs * 46 params = 1,610 params < 2,100 limit)
      for (const batch of chunkArray(prepared.pis, 35)) {
        const piReq = new sql.Request(tx);
        const tuples: string[] = [];
        batch.forEach((pi, bIdx) => {
          const suffix = `_${bIdx}`;
          bindPiInputs(piReq, suffix, pi, pi.id, pi.piNumber);
          tuples.push(buildPiValueTuple(suffix));
        });
        await piReq.query(`
          INSERT INTO dbo.proforma_invoices (${PI_INSERT_COLUMNS})
          VALUES ${tuples.join(', ')}
        `);
      }

      // Multi-row parameterized INSERTs for product items (120 * 14 = 1,680 params)
      for (const batch of chunkArray(prepared.productItems, 120)) {
        const itemReq = new sql.Request(tx);
        const tuples: string[] = [];
        batch.forEach((item, bIdx) => {
          const s = `_${bIdx}`;
          itemReq.input(`id${s}`, sql.NVarChar(120), item.id);
          itemReq.input(`pi_id${s}`, sql.NVarChar(100), item.piId);
          itemReq.input(`sl_no${s}`, sql.Int, item.slNo);
          itemReq.input(`style_no${s}`, sql.NVarChar(255), toStr(item.styleNo, 255));
          itemReq.input(`model_product${s}`, sql.NVarChar(255), toStr(item.modelProduct, 255));
          itemReq.input(`width${s}`, sql.NVarChar(64), toOptStr(item.width, 64));
          itemReq.input(`length${s}`, sql.NVarChar(64), toOptStr(item.length, 64));
          itemReq.input(`gusset${s}`, sql.NVarChar(64), toOptStr(item.gusset, 64));
          itemReq.input(`flap${s}`, sql.NVarChar(64), toOptStr(item.flap, 64));
          itemReq.input(`order_qty${s}`, sql.Decimal(18, 2), toNum(item.orderQty, 0));
          itemReq.input(`delivery_qty${s}`, sql.Decimal(18, 2), toNum(item.deliveryQty, 0));
          itemReq.input(`pkt_box${s}`, sql.NVarChar(64), toOptStr(item.pktBox, 64));
          itemReq.input(`balance_qty${s}`, sql.NVarChar(64), toOptStr(item.balanceQty, 64));
          itemReq.input(`pi_number${s}`, sql.NVarChar(100), toOptStr(item.piNumber, 100));
          tuples.push(
            `(@id${s}, @pi_id${s}, @sl_no${s}, @style_no${s}, @model_product${s}, @width${s}, @length${s}, @gusset${s}, @flap${s}, @order_qty${s}, @delivery_qty${s}, @pkt_box${s}, @balance_qty${s}, @pi_number${s})`
          );
        });
        await itemReq.query(`
          INSERT INTO dbo.pi_product_items (
            id, pi_id, sl_no, style_no, model_product, width, length, gusset, flap,
            order_qty, delivery_qty, pkt_box, balance_qty, pi_number
          ) VALUES ${tuples.join(', ')}
        `);
      }

      // Multi-row parameterized INSERTs for change history (300 * 5 = 1,500 params)
      for (const batch of chunkArray(prepared.changeHistory, 300)) {
        const hReq = new sql.Request(tx);
        const tuples: string[] = [];
        batch.forEach((h, bIdx) => {
          const s = `_${bIdx}`;
          hReq.input(`pi_id${s}`, sql.NVarChar(100), h.piId);
          hReq.input(`timestamp${s}`, sql.NVarChar(64), toStr(h.timestamp, 64));
          hReq.input(`field_label${s}`, sql.NVarChar(128), toStr(h.fieldLabel, 128));
          hReq.input(
            `old_value${s}`,
            sql.NVarChar(sql.MAX),
            h.oldValue !== undefined && h.oldValue !== null ? String(h.oldValue) : null
          );
          hReq.input(
            `new_value${s}`,
            sql.NVarChar(sql.MAX),
            h.newValue !== undefined && h.newValue !== null ? String(h.newValue) : null
          );
          tuples.push(`(@pi_id${s}, @timestamp${s}, @field_label${s}, @old_value${s}, @new_value${s})`);
        });
        await hReq.query(`
          INSERT INTO dbo.pi_change_history (pi_id, [timestamp], field_label, old_value, new_value)
          VALUES ${tuples.join(', ')}
        `);
      }

      if (fileInfo) {
        await new sql.Request(tx)
          .input('key', sql.NVarChar(128), 'active_file_info')
          .input('val', sql.NVarChar(sql.MAX), JSON.stringify(fileInfo))
          .query(`
            MERGE dbo.app_settings AS target
            USING (SELECT @key AS setting_key) AS src
            ON (target.setting_key = src.setting_key)
            WHEN MATCHED THEN
              UPDATE SET setting_value = @val, updated_at = SYSUTCDATETIME()
            WHEN NOT MATCHED THEN
              INSERT (setting_key, setting_value) VALUES (@key, @val);
          `);
      }

      await tx.commit();
    } catch (err) {
      try {
        await tx.rollback();
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  };

  try {
    try {
      await executeReplaceTx();
    } catch (err) {
      if (isMissingColumnError(err)) {
        await ensureSqlServerSchema(pool, true);
        await executeReplaceTx();
      } else {
        throw err;
      }
    }
    res.json({
      ok: true,
      count: prepared.pis.length,
      deduplicatedCount: prepared.deduplicatedCount,
    });
  } catch (err) {
    console.error('PUT /api/pis/replace-all error:', err);
    const detail = err instanceof Error ? err.message : '';
    res.status(500).json({
      ok: false,
      error: detail
        ? `Failed to save PI dataset to SQL Server (${detail})`
        : 'Failed to save PI dataset to SQL Server',
    });
  }
});

router.put('/pis/:id', requireAuth, async (req: Request, res: Response) => {
  const pool = await getVerifiedSqlPool();
  if (!pool) {
    res.status(503).json({ ok: false, error: 'SQL Server Express is not connected' });
    return;
  }

  const pi = req.body as PIData;
  if (!pi || !pi.id || !pi.piNumber) {
    res.status(400).json({ ok: false, error: 'Valid PI payload is required' });
    return;
  }

  const executeSingleTx = async () => {
    const tx = new sql.Transaction(pool);
    try {
      await tx.begin();
      await upsertSinglePiTx(tx, { ...pi, id: req.params.id });
      await tx.commit();
    } catch (err) {
      try {
        await tx.rollback();
      } catch {
        // ignore
      }
      throw err;
    }
  };

  try {
    try {
      await executeSingleTx();
    } catch (err) {
      if (isMissingColumnError(err)) {
        await ensureSqlServerSchema(pool, true);
        await executeSingleTx();
      } else {
        throw err;
      }
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('PUT /api/pis/:id error:', err);
    res.status(500).json({ ok: false, error: 'Failed to update PI record in SQL Server' });
  }
});

router.patch('/pis/batch', requireAuth, async (req: Request, res: Response) => {
  const pool = await getVerifiedSqlPool();
  if (!pool) {
    res.status(503).json({ ok: false, error: 'SQL Server Express is not connected' });
    return;
  }

  const { items } = req.body || {};
  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ ok: false, error: 'Batch update requires a non-empty items array' });
    return;
  }

  const executeBatchTx = async () => {
    const tx = new sql.Transaction(pool);
    try {
      await tx.begin();
      for (const pi of items as PIData[]) {
        await upsertSinglePiTx(tx, pi);
      }
      await tx.commit();
    } catch (err) {
      try {
        await tx.rollback();
      } catch {
        // ignore
      }
      throw err;
    }
  };

  try {
    try {
      await executeBatchTx();
    } catch (err) {
      if (isMissingColumnError(err)) {
        await ensureSqlServerSchema(pool, true);
        await executeBatchTx();
      } else {
        throw err;
      }
    }
    res.json({ ok: true, count: items.length });
  } catch (err) {
    console.error('PATCH /api/pis/batch error:', err);
    res.status(500).json({ ok: false, error: 'Failed to batch update PI records in SQL Server' });
  }
});

router.delete('/pis', requireAuth, async (_req: Request, res: Response) => {
  const pool = await getVerifiedSqlPool();
  if (!pool) {
    res.status(503).json({ ok: false, error: 'SQL Server Express is not connected' });
    return;
  }

  const tx = new sql.Transaction(pool);
  try {
    await tx.begin();
    await new sql.Request(tx).query('DELETE FROM dbo.proforma_invoices');
    await new sql.Request(tx)
      .input('key', sql.NVarChar(128), 'active_file_info')
      .query('DELETE FROM dbo.app_settings WHERE setting_key = @key');
    await tx.commit();
    res.json({ ok: true });
  } catch (err) {
    try {
      await tx.rollback();
    } catch {
      // ignore
    }
    console.error('DELETE /api/pis error:', err);
    res.status(500).json({ ok: false, error: 'Failed to clear PI records in SQL Server' });
  }
});

router.get('/mass-balance', requireAuth, async (_req: Request, res: Response) => {
  const pool = await getVerifiedSqlPool();
  if (!pool) {
    res.status(503).json({ ok: false, error: 'SQL Server Express is not connected' });
    return;
  }

  const runSelect = async () => {
    await ensureMassBalanceColumns(pool);
    return Promise.all([
      pool.request().query(`
        SELECT tc_no, standard, total_inward, current_balance, lot_no, supplier_name, shipment_date
        FROM dbo.mass_balance_purchases
        ORDER BY tc_no ASC
      `),
      pool.request().query(`
        SELECT id, purchase_tc, standard, lot_no, opening_qty, output_qty, input_qty,
               loss_qty, remaining_stock, sold_qty, pending_sold_qty, sold_tc, sold_standard, buyer, [status]
        FROM dbo.mass_balance_ledger
        ORDER BY sort_order ASC, created_at ASC
      `),
      pool
        .request()
        .input('key', sql.NVarChar(128), 'mass_balance_loss_rate')
        .query('SELECT setting_value FROM dbo.app_settings WHERE setting_key = @key'),
    ]);
  };

  try {
    let results;
    try {
      results = await runSelect();
    } catch (err) {
      if (isMissingColumnError(err)) {
        await ensureSqlServerSchema(pool, true);
        await ensureMassBalanceColumns(pool, true);
        results = await runSelect();
      } else {
        throw err;
      }
    }

    const [purchasesRes, ledgerRes, lossRes] = results;

    const purchases = purchasesRes.recordset.map((r) => ({
      tcNo: r.tc_no,
      standard: r.standard,
      totalInward: Number(r.total_inward || 0),
      currentBalance: Number(r.current_balance || 0),
      lotNo: r.lot_no || '',
      supplierName: r.supplier_name ?? undefined,
      shipmentDate: r.shipment_date ?? undefined,
    }));

    const ledger = ledgerRes.recordset.map((r) => ({
      id: r.id,
      purchaseTc: r.purchase_tc,
      standard: r.standard,
      lotNo: r.lot_no || '',
      openingQty: Number(r.opening_qty || 0),
      outputQty: Number(r.output_qty || 0),
      inputQty: Number(r.input_qty || 0),
      lossQty: Number(r.loss_qty || 0),
      remainingStock: Number(r.remaining_stock || 0),
      soldQty: Number(r.sold_qty || 0),
      pendingSoldQty: Number(r.pending_sold_qty || 0),
      soldTc: r.sold_tc || '',
      soldStandard: r.sold_standard === 'GRS' || r.sold_standard === 'RCS' ? r.sold_standard : undefined,
      buyer: r.buyer ?? undefined,
      status: r.status,
    }));

    const lossRateRaw = lossRes.recordset[0]?.setting_value;
    const lossRate = lossRateRaw ? Number(lossRateRaw) : null;

    res.json({
      ok: true,
      purchases,
      ledger,
      lossRate: lossRate !== null && Number.isFinite(lossRate) ? lossRate : null,
    });
  } catch (err) {
    console.error('GET /api/mass-balance error:', err);
    res.status(500).json({ ok: false, error: 'Failed to load Mass Balance from SQL Server' });
  }
});

router.put('/mass-balance', requireAuth, async (req: Request, res: Response) => {
  const pool = await getVerifiedSqlPool();
  if (!pool) {
    res.status(503).json({ ok: false, error: 'SQL Server Express is not connected' });
    return;
  }

  const { purchases, ledger, lossRate } = req.body || {};
  if (!Array.isArray(purchases) || !Array.isArray(ledger)) {
    res.status(400).json({ ok: false, error: 'purchases and ledger arrays are required' });
    return;
  }

  const executeSaveTx = async () => {
    await ensureMassBalanceColumns(pool);
    const tx = new sql.Transaction(pool);
    try {
      await tx.begin();

      await new sql.Request(tx).query('DELETE FROM dbo.mass_balance_purchases');
      await new sql.Request(tx).query('DELETE FROM dbo.mass_balance_ledger');

      for (const p of purchases) {
        const std = p.standard === 'GRS' ? 'GRS' : 'RCS';
        await new sql.Request(tx)
          .input('tc_no', sql.NVarChar(100), toStr(p.tcNo, 100))
          .input('standard', sql.NVarChar(16), std)
          .input('total_inward', sql.Decimal(18, 2), toNum(p.totalInward, 0))
          .input('current_balance', sql.Decimal(18, 2), toNum(p.currentBalance, 0))
          .input('lot_no', sql.NVarChar(255), toStr(p.lotNo, 255))
          .input('supplier_name', sql.NVarChar(255), toOptStr(p.supplierName, 255))
          .input('shipment_date', sql.NVarChar(32), toOptStr(p.shipmentDate, 32))
          .query(`
            INSERT INTO dbo.mass_balance_purchases (tc_no, standard, total_inward, current_balance, lot_no, supplier_name, shipment_date)
            VALUES (@tc_no, @standard, @total_inward, @current_balance, @lot_no, @supplier_name, @shipment_date)
          `);
      }

      for (let idx = 0; idx < ledger.length; idx++) {
        const row = ledger[idx];
        const std = row.standard === 'GRS' ? 'GRS' : 'RCS';
        const st = row.status === 'Certified' ? 'Certified' : 'Pending';
        await new sql.Request(tx)
          .input('id', sql.NVarChar(100), toStr(row.id, 100))
          .input('purchase_tc', sql.NVarChar(100), toStr(row.purchaseTc, 100))
          .input('standard', sql.NVarChar(16), std)
          .input('lot_no', sql.NVarChar(255), toStr(row.lotNo, 255))
          .input('opening_qty', sql.Decimal(18, 2), toNum(row.openingQty, 0))
          .input('output_qty', sql.Decimal(18, 2), toNum(row.outputQty, 0))
          .input('input_qty', sql.Decimal(18, 2), toNum(row.inputQty, 0))
          .input('loss_qty', sql.Decimal(18, 2), toNum(row.lossQty, 0))
          .input('remaining_stock', sql.Decimal(18, 2), toNum(row.remainingStock, 0))
          .input('sold_qty', sql.Decimal(18, 2), toNum(row.soldQty, 0))
          .input('pending_sold_qty', sql.Decimal(18, 2), toNum(row.pendingSoldQty, 0))
          .input('sold_tc', sql.NVarChar(100), toStr(row.soldTc, 100))
          .input('sold_standard', sql.NVarChar(16), row.soldStandard === 'GRS' || row.soldStandard === 'RCS' ? row.soldStandard : null)
          .input('buyer', sql.NVarChar(255), toOptStr(row.buyer, 255))
          .input('status', sql.NVarChar(32), st)
          .input('sort_order', sql.Int, idx)
          .query(`
            INSERT INTO dbo.mass_balance_ledger (
              id, purchase_tc, standard, lot_no, opening_qty, output_qty, input_qty,
              loss_qty, remaining_stock, sold_qty, pending_sold_qty, sold_tc, sold_standard, buyer, [status], sort_order
            ) VALUES (
              @id, @purchase_tc, @standard, @lot_no, @opening_qty, @output_qty, @input_qty,
              @loss_qty, @remaining_stock, @sold_qty, @pending_sold_qty, @sold_tc, @sold_standard, @buyer, @status, @sort_order
            )
          `);
      }

      if (lossRate !== undefined && Number.isFinite(Number(lossRate))) {
        await new sql.Request(tx)
          .input('key', sql.NVarChar(128), 'mass_balance_loss_rate')
          .input('val', sql.NVarChar(sql.MAX), String(Number(lossRate)))
          .query(`
            MERGE dbo.app_settings AS target
            USING (SELECT @key AS setting_key) AS src
            ON (target.setting_key = src.setting_key)
            WHEN MATCHED THEN
              UPDATE SET setting_value = @val, updated_at = SYSUTCDATETIME()
            WHEN NOT MATCHED THEN
              INSERT (setting_key, setting_value) VALUES (@key, @val);
          `);
      }

      await tx.commit();
    } catch (err) {
      try {
        await tx.rollback();
      } catch {
        // ignore
      }
      throw err;
    }
  };

  try {
    try {
      await executeSaveTx();
    } catch (err) {
      if (isMissingColumnError(err)) {
        await ensureSqlServerSchema(pool, true);
        await ensureMassBalanceColumns(pool, true);
        await executeSaveTx();
      } else {
        throw err;
      }
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('PUT /api/mass-balance error:', err);
    res.status(500).json({ ok: false, error: 'Failed to save Mass Balance to SQL Server' });
  }
});

router.get('/settings/:key', requireAuth, async (req: Request, res: Response) => {
  const pool = await getVerifiedSqlPool();
  if (!pool) {
    res.status(503).json({ ok: false, error: 'SQL Server Express is not connected' });
    return;
  }

  const key = toStr(req.params.key, 128).trim();
  if (!key) {
    res.status(400).json({ ok: false, error: 'Setting key is required' });
    return;
  }

  try {
    const result = await pool
      .request()
      .input('key', sql.NVarChar(128), key)
      .query('SELECT setting_value FROM dbo.app_settings WHERE setting_key = @key');
    const raw = result.recordset[0]?.setting_value;
    res.json({ ok: true, value: raw ? JSON.parse(raw) : null });
  } catch (err) {
    console.error('GET /api/settings/:key error:', err);
    res.status(500).json({ ok: false, error: 'Failed to read setting from SQL Server' });
  }
});

router.put('/settings/:key', requireAuth, async (req: Request, res: Response) => {
  const pool = await getVerifiedSqlPool();
  if (!pool) {
    res.status(503).json({ ok: false, error: 'SQL Server Express is not connected' });
    return;
  }

  const key = toStr(req.params.key, 128).trim();
  if (!key) {
    res.status(400).json({ ok: false, error: 'Setting key is required' });
    return;
  }

  try {
    const val = JSON.stringify(req.body?.value ?? null);
    await pool
      .request()
      .input('key', sql.NVarChar(128), key)
      .input('val', sql.NVarChar(sql.MAX), val)
      .query(`
        MERGE dbo.app_settings AS target
        USING (SELECT @key AS setting_key) AS src
        ON (target.setting_key = src.setting_key)
        WHEN MATCHED THEN
          UPDATE SET setting_value = @val, updated_at = SYSUTCDATETIME()
        WHEN NOT MATCHED THEN
          INSERT (setting_key, setting_value) VALUES (@key, @val);
      `);
    res.json({ ok: true });
  } catch (err) {
    console.error('PUT /api/settings/:key error:', err);
    res.status(500).json({ ok: false, error: 'Failed to save setting to SQL Server' });
  }
});

const TABLE_LAYOUTS_SETTING_KEY = 'table_column_layouts';
let memoryTableLayouts: GlobalTableLayouts = {};

async function readGlobalTableLayouts(pool: sql.ConnectionPool | null): Promise<GlobalTableLayouts> {
  if (!pool) {
    return normalizeAllTableLayouts(memoryTableLayouts);
  }
  try {
    const result = await pool
      .request()
      .input('key', sql.NVarChar(128), TABLE_LAYOUTS_SETTING_KEY)
      .query('SELECT setting_value FROM dbo.app_settings WHERE setting_key = @key');
    const raw = result.recordset[0]?.setting_value;
    if (raw) {
      const parsed = normalizeAllTableLayouts(JSON.parse(raw));
      memoryTableLayouts = parsed;
      return parsed;
    }
    return normalizeAllTableLayouts(memoryTableLayouts);
  } catch (err) {
    console.warn('readGlobalTableLayouts SQL read fallback to memory:', err);
    return normalizeAllTableLayouts(memoryTableLayouts);
  }
}

async function writeGlobalTableLayouts(
  pool: sql.ConnectionPool | null,
  layouts: GlobalTableLayouts
): Promise<GlobalTableLayouts> {
  const normalized = normalizeAllTableLayouts(layouts);
  memoryTableLayouts = normalized;
  if (pool) {
    const val = JSON.stringify(normalized);
    await pool
      .request()
      .input('key', sql.NVarChar(128), TABLE_LAYOUTS_SETTING_KEY)
      .input('val', sql.NVarChar(sql.MAX), val)
      .query(`
        MERGE dbo.app_settings AS target
        USING (SELECT @key AS setting_key) AS src
        ON (target.setting_key = src.setting_key)
        WHEN MATCHED THEN
          UPDATE SET setting_value = @val, updated_at = SYSUTCDATETIME()
        WHEN NOT MATCHED THEN
          INSERT (setting_key, setting_value) VALUES (@key, @val);
      `);
  }
  return normalized;
}

router.get('/table-layouts', requireAuth, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const pool = await getVerifiedSqlPool();
    const layouts = await readGlobalTableLayouts(pool);
    res.json({ ok: true, layouts });
  } catch (err) {
    console.error('GET /api/table-layouts error:', err);
    res.status(500).json({ ok: false, error: 'Failed to load table column layouts.' });
  }
});

router.put('/table-layouts', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { tableKey, layout, layouts } = req.body || {};
    const pool = await getVerifiedSqlPool();
    const current = await readGlobalTableLayouts(pool);

    if (typeof tableKey === 'string') {
      if (!(ALLOWED_TABLE_LAYOUT_KEYS as readonly string[]).includes(tableKey)) {
        res.status(400).json({ ok: false, error: 'Invalid table key.' });
        return;
      }
      const key = tableKey as TableLayoutKey;
      const nextLayouts: GlobalTableLayouts = {
        ...current,
        [key]: normalizeTableLayout(layout, DEFAULT_TABLE_COLUMN_ORDERS[key]),
      };
      const saved = await writeGlobalTableLayouts(pool, nextLayouts);
      res.json({ ok: true, layouts: saved });
      return;
    }

    if (layouts && typeof layouts === 'object') {
      const saved = await writeGlobalTableLayouts(pool, normalizeAllTableLayouts(layouts));
      res.json({ ok: true, layouts: saved });
      return;
    }

    res.status(400).json({ ok: false, error: 'Provide either tableKey + layout or layouts object.' });
  } catch (err) {
    console.error('PUT /api/table-layouts error:', err);
    res.status(500).json({ ok: false, error: 'Failed to save table column layouts.' });
  }
});

router.delete('/table-layouts', requireAuth, requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const pool = await getVerifiedSqlPool();
    const saved = await writeGlobalTableLayouts(pool, {});
    res.json({ ok: true, layouts: saved });
  } catch (err) {
    console.error('DELETE /api/table-layouts error:', err);
    res.status(500).json({ ok: false, error: 'Failed to reset table column layouts.' });
  }
});

router.use('/sample', createSampleDeliveryRouter({ getVerifiedSqlPool, requireAuth }));

export default router;
