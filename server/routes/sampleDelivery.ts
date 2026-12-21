import crypto from 'node:crypto';
import { Router, Request, Response, NextFunction } from 'express';
import sql from 'mssql';
import { getAuthUserById, SessionTokenPayload } from '../auth.ts';
import type {
  SampleCustomer,
  SampleInvoice,
  SampleInvoiceItem,
  SampleInvoiceStatus,
} from '../../src/types/sampleDelivery.ts';
import { validateSampleCustomerInput } from '../../src/utils/sampleCustomers.ts';
import {
  DEFAULT_START_INVOICE_NO,
  computeInvoiceItemTotal,
  computeInvoiceStatus,
  extractInvoiceSequence,
  suggestNextInvoiceNo,
  validateSampleInvoiceInput,
} from '../../src/utils/sampleInvoices.ts';
import { canUserAccessTab, canUserWriteTab } from '../../src/utils/userPermissions.ts';

interface AuthenticatedRequest extends Request {
  authUser?: SessionTokenPayload;
}

interface SampleRouterDeps {
  getVerifiedSqlPool: () => Promise<sql.ConnectionPool | null>;
  requireAuth: (req: AuthenticatedRequest, res: Response, next: NextFunction) => void;
}

function mapCustomerRow(row: Record<string, unknown>): SampleCustomer {
  return {
    id: String(row.id || ''),
    company: String(row.company || ''),
    contactPerson: String(row.contact_person || ''),
    designation: String(row.designation || ''),
    address: String(row.address || ''),
    country: String(row.country || ''),
    email: String(row.email || ''),
    phone: String(row.phone || ''),
    mobile: String(row.mobile || ''),
    createdBy: row.created_by ? String(row.created_by) : null,
    createdAt: row.created_at ? new Date(String(row.created_at)).toISOString() : null,
    updatedAt: row.updated_at ? new Date(String(row.updated_at)).toISOString() : null,
  };
}

function formatSqlDate(raw: unknown): string {
  if (!raw) return '';
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  const s = String(raw).trim();
  const match = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : s;
}

function mapInvoiceItemRow(row: Record<string, unknown>): SampleInvoiceItem {
  const qty = Number(row.qty || 0);
  const unitPrice = Number(row.unit_price || 0);
  return {
    id: String(row.id || ''),
    lineNo: Number(row.line_no || 1),
    description: String(row.description || ''),
    qty,
    unit: String(row.unit || 'PCS'),
    boxes: Math.trunc(Number(row.boxes || 0)),
    kg: Number(row.kg || 0),
    unitPrice,
    lineTotal: Number(row.line_total ?? computeInvoiceItemTotal(qty, unitPrice)),
  };
}

function mapInvoiceRow(
  row: Record<string, unknown>,
  items: SampleInvoiceItem[]
): SampleInvoice {
  const expectedDeliveryDate = formatSqlDate(row.expected_delivery_date);
  const actualDeliveryDate = formatSqlDate(row.actual_delivery_date);
  const awbNumber = String(row.awb_number || '');
  const courierName = String(row.courier_name || '');
  const status: SampleInvoiceStatus = computeInvoiceStatus({
    courierName,
    awbNumber,
    expectedDeliveryDate,
    actualDeliveryDate,
  });

  return {
    id: String(row.id || ''),
    invoiceNo: String(row.invoice_no || ''),
    invoiceSeq:
      row.invoice_seq !== null && row.invoice_seq !== undefined
        ? Number(row.invoice_seq)
        : extractInvoiceSequence(String(row.invoice_no || '')),
    invoiceDate: formatSqlDate(row.invoice_date),
    customerId: String(row.customer_id || ''),
    customerCompany: String(row.customer_company || ''),
    customerContact: String(row.customer_contact || ''),
    customerAddress: String(row.customer_address || ''),
    customerCountry: String(row.customer_country || ''),
    courierName,
    awbNumber,
    expectedDeliveryDate,
    actualDeliveryDate,
    currency: String(row.currency || 'USD').toUpperCase(),
    totalQty: Number(row.total_qty || 0),
    totalBoxes: Math.trunc(Number(row.total_boxes || 0)),
    totalKg: Number(row.total_kg || 0),
    grandTotal: Number(row.grand_total || 0),
    status,
    remarks: String(row.remarks || ''),
    items,
    createdBy: row.created_by ? String(row.created_by) : null,
    createdAt: row.created_at ? new Date(String(row.created_at)).toISOString() : null,
    updatedAt: row.updated_at ? new Date(String(row.updated_at)).toISOString() : null,
  };
}

async function isTableReady(pool: sql.ConnectionPool, tableName: string): Promise<boolean> {
  const res = await pool
    .request()
    .input('tbl', sql.NVarChar(128), tableName)
    .query("SELECT OBJECT_ID(@tbl, N'U') AS tbl_id");
  return Boolean(res.recordset[0]?.tbl_id);
}

async function isInvoiceSchemaReady(pool: sql.ConnectionPool): Promise<boolean> {
  const res = await pool.request().query(`
    SELECT
      OBJECT_ID(N'dbo.Sample_Customers', N'U') AS c_id,
      OBJECT_ID(N'dbo.Sample_Invoices', N'U') AS i_id,
      OBJECT_ID(N'dbo.Sample_InvoiceItems', N'U') AS it_id,
      OBJECT_ID(N'dbo.Sample_Settings', N'U') AS s_id
  `);
  const row = res.recordset[0];
  return Boolean(row?.c_id && row?.i_id && row?.it_id && row?.s_id);
}

async function isUniqueViolationError(err: unknown): Promise<boolean> {
  if (!err || typeof err !== 'object') return false;
  const num = Number((err as { number?: number }).number);
  return num === 2627 || num === 2601;
}

export function createSampleDeliveryRouter({
  getVerifiedSqlPool,
  requireAuth,
}: SampleRouterDeps): Router {
  const router = Router();

  const requireAnyRead = (tabs: string[]) => {
    return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        const pool = await getVerifiedSqlPool();
        const user = await getAuthUserById(pool, req.authUser?.sub || '');
        if (!user) {
          res.status(401).json({ ok: false, error: 'User account is no longer active.' });
          return;
        }
        if (!tabs.some((tab) => canUserAccessTab(user, tab))) {
          res.status(403).json({ ok: false, error: 'Access denied for this Sample Delivery resource.' });
          return;
        }
        next();
      } catch (err) {
        console.error('Sample Delivery read auth error:', err);
        res.status(500).json({ ok: false, error: 'Authorization check failed.' });
      }
    };
  };

  const requireAnyWrite = (tabs: string[]) => {
    return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        const pool = await getVerifiedSqlPool();
        const user = await getAuthUserById(pool, req.authUser?.sub || '');
        if (!user) {
          res.status(401).json({ ok: false, error: 'User account is no longer active.' });
          return;
        }
        if (!tabs.some((tab) => canUserWriteTab(user, tab))) {
          res.status(403).json({ ok: false, error: 'Write permission required for this Sample Delivery action.' });
          return;
        }
        next();
      } catch (err) {
        console.error('Sample Delivery write auth error:', err);
        res.status(500).json({ ok: false, error: 'Authorization check failed.' });
      }
    };
  };

  // ==========================================================================
  // Customers
  // ==========================================================================

  router.get(
    '/customers',
    requireAuth,
    requireAnyRead(['Sample Customers', 'Sample Invoice', 'Sample Register', 'Sample Invoice Print']),
    async (_req: AuthenticatedRequest, res: Response) => {
      try {
        const pool = await getVerifiedSqlPool();
        if (!pool) {
          res.json({ ok: true, sqlConnected: false, schemaReady: false, customers: [] });
          return;
        }

        const ready = await isTableReady(pool, 'dbo.Sample_Customers');
        if (!ready) {
          res.json({
            ok: true,
            sqlConnected: true,
            schemaReady: false,
            customers: [],
            message:
              'SQL Server is connected, but dbo.Sample_Customers has not been created yet. Run server/sql/sample_delivery_schema.sql in SSMS.',
          });
          return;
        }

        const result = await pool.request().query(`
          SELECT id, company, contact_person, designation, address, country, email, phone, mobile,
                 created_by, created_at, updated_at
          FROM dbo.Sample_Customers
          ORDER BY company ASC
        `);

        res.json({
          ok: true,
          sqlConnected: true,
          schemaReady: true,
          customers: result.recordset.map((r) => mapCustomerRow(r as Record<string, unknown>)),
        });
      } catch (err) {
        console.error('GET /api/sample/customers error:', err);
        res.status(500).json({ ok: false, error: 'Failed to load sample customers.' });
      }
    }
  );

  router.post(
    '/customers',
    requireAuth,
    requireAnyWrite(['Sample Customers']),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const check = validateSampleCustomerInput(req.body);
        if (!check.ok) {
          res.status(400).json({ ok: false, error: check.error, fieldErrors: check.fieldErrors });
          return;
        }

        const pool = await getVerifiedSqlPool();
        if (!pool) {
          res.status(503).json({
            ok: false,
            sqlConnected: false,
            error: 'SQL Server is not connected. Saved locally in browser storage only.',
          });
          return;
        }

        const ready = await isTableReady(pool, 'dbo.Sample_Customers');
        if (!ready) {
          res.status(503).json({
            ok: false,
            sqlConnected: true,
            schemaReady: false,
            error: 'Run server/sql/sample_delivery_schema.sql in SQL Server first to create dbo.Sample_Customers.',
          });
          return;
        }

        const id = `sc_${crypto.randomUUID()}`;
        const v = check.value;
        const actor = req.authUser?.displayName || req.authUser?.username || 'System';

        const inserted = await pool
          .request()
          .input('id', sql.NVarChar(64), id)
          .input('company', sql.NVarChar(200), v.company)
          .input('contact_person', sql.NVarChar(150), v.contactPerson)
          .input('designation', sql.NVarChar(150), v.designation)
          .input('address', sql.NVarChar(600), v.address)
          .input('country', sql.NVarChar(100), v.country)
          .input('email', sql.NVarChar(200), v.email)
          .input('phone', sql.NVarChar(60), v.phone)
          .input('mobile', sql.NVarChar(60), v.mobile)
          .input('created_by', sql.NVarChar(128), actor)
          .query(`
            INSERT INTO dbo.Sample_Customers (
              id, company, contact_person, designation, address, country, email, phone, mobile, created_by
            )
            OUTPUT inserted.id, inserted.company, inserted.contact_person, inserted.designation,
                   inserted.address, inserted.country, inserted.email, inserted.phone, inserted.mobile,
                   inserted.created_by, inserted.created_at, inserted.updated_at
            VALUES (
              @id, @company, @contact_person, @designation, @address, @country, @email, @phone, @mobile, @created_by
            )
          `);

        res.status(201).json({
          ok: true,
          sqlConnected: true,
          schemaReady: true,
          customer: mapCustomerRow(inserted.recordset[0] as Record<string, unknown>),
        });
      } catch (err) {
        console.error('POST /api/sample/customers error:', err);
        res.status(500).json({ ok: false, error: 'Failed to create sample customer.' });
      }
    }
  );

  router.post(
    '/customers/import',
    requireAuth,
    requireAnyWrite(['Sample Customers']),
    async (req: AuthenticatedRequest, res: Response) => {
      let tx: sql.Transaction | null = null;
      try {
        const rawList = req.body?.customers;
        const mode: 'skip' | 'update' = req.body?.mode === 'update' ? 'update' : 'skip';

        if (!Array.isArray(rawList) || rawList.length === 0) {
          res.status(400).json({ ok: false, error: 'Provide at least one customer row to import.' });
          return;
        }
        if (rawList.length > 500) {
          res.status(400).json({ ok: false, error: 'Maximum 500 customer rows allowed per import batch.' });
          return;
        }

        const validatedRows = [];
        const seenCompanies = new Set<string>();
        for (let i = 0; i < rawList.length; i++) {
          const check = validateSampleCustomerInput(rawList[i]);
          if (!check.ok) {
            res.status(400).json({
              ok: false,
              error: `Row ${i + 1}: ${check.error}`,
            });
            return;
          }
          const key = check.value.company.toLowerCase();
          if (seenCompanies.has(key)) continue;
          seenCompanies.add(key);
          validatedRows.push(check.value);
        }

        const pool = await getVerifiedSqlPool();
        if (!pool) {
          res.status(503).json({
            ok: false,
            sqlConnected: false,
            error: 'SQL Server is not connected. Imported locally in browser storage only.',
          });
          return;
        }

        const ready = await isTableReady(pool, 'dbo.Sample_Customers');
        if (!ready) {
          res.status(503).json({
            ok: false,
            sqlConnected: true,
            schemaReady: false,
            error: 'Run server/sql/sample_delivery_schema.sql in SQL Server first to create dbo.Sample_Customers.',
          });
          return;
        }

        tx = new sql.Transaction(pool);
        await tx.begin();

        const existingRes = await new sql.Request(tx).query(`
          SELECT id, company
          FROM dbo.Sample_Customers
        `);
        const existingIdByCompany = new Map<string, string>();
        for (const r of existingRes.recordset as Array<{ id?: unknown; company?: unknown }>) {
          const key = String(r.company || '').trim().toLowerCase();
          const id = String(r.id || '').trim();
          if (key && id && !existingIdByCompany.has(key)) {
            existingIdByCompany.set(key, id);
          }
        }

        const actor = req.authUser?.displayName || req.authUser?.username || 'System';
        let createdCount = 0;
        let updatedCount = 0;
        let skippedCount = 0;

        for (const v of validatedRows) {
          const key = v.company.toLowerCase();
          const existingId = existingIdByCompany.get(key);

          if (existingId) {
            if (mode === 'update') {
              await new sql.Request(tx)
                .input('id', sql.NVarChar(64), existingId)
                .input('company', sql.NVarChar(200), v.company)
                .input('contact_person', sql.NVarChar(150), v.contactPerson)
                .input('designation', sql.NVarChar(150), v.designation)
                .input('address', sql.NVarChar(600), v.address)
                .input('country', sql.NVarChar(100), v.country)
                .input('email', sql.NVarChar(200), v.email)
                .input('phone', sql.NVarChar(60), v.phone)
                .input('mobile', sql.NVarChar(60), v.mobile)
                .query(`
                  UPDATE dbo.Sample_Customers
                  SET company = @company,
                      contact_person = @contact_person,
                      designation = @designation,
                      address = @address,
                      country = @country,
                      email = @email,
                      phone = @phone,
                      mobile = @mobile,
                      updated_at = SYSUTCDATETIME()
                  WHERE id = @id
                `);
              updatedCount++;
            } else {
              skippedCount++;
            }
            continue;
          }

          const newId = `sc_${crypto.randomUUID()}`;
          await new sql.Request(tx)
            .input('id', sql.NVarChar(64), newId)
            .input('company', sql.NVarChar(200), v.company)
            .input('contact_person', sql.NVarChar(150), v.contactPerson)
            .input('designation', sql.NVarChar(150), v.designation)
            .input('address', sql.NVarChar(600), v.address)
            .input('country', sql.NVarChar(100), v.country)
            .input('email', sql.NVarChar(200), v.email)
            .input('phone', sql.NVarChar(60), v.phone)
            .input('mobile', sql.NVarChar(60), v.mobile)
            .input('created_by', sql.NVarChar(128), actor)
            .query(`
              INSERT INTO dbo.Sample_Customers (
                id, company, contact_person, designation, address, country, email, phone, mobile, created_by
              )
              VALUES (
                @id, @company, @contact_person, @designation, @address, @country, @email, @phone, @mobile, @created_by
              )
            `);
          existingIdByCompany.set(key, newId);
          createdCount++;
        }

        await tx.commit();
        tx = null;

        const refreshed = await pool.request().query(`
          SELECT id, company, contact_person, designation, address, country, email, phone, mobile,
                 created_by, created_at, updated_at
          FROM dbo.Sample_Customers
          ORDER BY company ASC
        `);

        res.status(200).json({
          ok: true,
          sqlConnected: true,
          schemaReady: true,
          createdCount,
          updatedCount,
          skippedCount,
          customers: refreshed.recordset.map((r) => mapCustomerRow(r as Record<string, unknown>)),
        });
      } catch (err) {
        if (tx) {
          try {
            await tx.rollback();
          } catch {
            // ignore rollback error
          }
        }
        console.error('POST /api/sample/customers/import error:', err);
        res.status(500).json({ ok: false, error: 'Failed to import sample customers.' });
      }
    }
  );

  router.put(
    '/customers/:id',
    requireAuth,
    requireAnyWrite(['Sample Customers']),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const targetId = String(req.params.id || '').trim();
        if (!targetId) {
          res.status(400).json({ ok: false, error: 'Customer ID is required.' });
          return;
        }

        const check = validateSampleCustomerInput(req.body);
        if (!check.ok) {
          res.status(400).json({ ok: false, error: check.error, fieldErrors: check.fieldErrors });
          return;
        }

        const pool = await getVerifiedSqlPool();
        if (!pool) {
          res.status(503).json({ ok: false, sqlConnected: false, error: 'SQL Server is not connected.' });
          return;
        }

        const ready = await isTableReady(pool, 'dbo.Sample_Customers');
        if (!ready) {
          res.status(503).json({
            ok: false,
            sqlConnected: true,
            schemaReady: false,
            error: 'Run server/sql/sample_delivery_schema.sql in SQL Server first to create dbo.Sample_Customers.',
          });
          return;
        }

        const v = check.value;
        const updated = await pool
          .request()
          .input('id', sql.NVarChar(64), targetId)
          .input('company', sql.NVarChar(200), v.company)
          .input('contact_person', sql.NVarChar(150), v.contactPerson)
          .input('designation', sql.NVarChar(150), v.designation)
          .input('address', sql.NVarChar(600), v.address)
          .input('country', sql.NVarChar(100), v.country)
          .input('email', sql.NVarChar(200), v.email)
          .input('phone', sql.NVarChar(60), v.phone)
          .input('mobile', sql.NVarChar(60), v.mobile)
          .query(`
            UPDATE dbo.Sample_Customers
            SET company = @company,
                contact_person = @contact_person,
                designation = @designation,
                address = @address,
                country = @country,
                email = @email,
                phone = @phone,
                mobile = @mobile,
                updated_at = SYSUTCDATETIME()
            OUTPUT inserted.id, inserted.company, inserted.contact_person, inserted.designation,
                   inserted.address, inserted.country, inserted.email, inserted.phone, inserted.mobile,
                   inserted.created_by, inserted.created_at, inserted.updated_at
            WHERE id = @id
          `);

        if (!updated.recordset[0]) {
          res.status(404).json({ ok: false, error: 'Customer not found.' });
          return;
        }

        res.json({
          ok: true,
          sqlConnected: true,
          schemaReady: true,
          customer: mapCustomerRow(updated.recordset[0] as Record<string, unknown>),
        });
      } catch (err) {
        console.error('PUT /api/sample/customers/:id error:', err);
        res.status(500).json({ ok: false, error: 'Failed to update sample customer.' });
      }
    }
  );

  router.delete(
    '/customers/:id',
    requireAuth,
    requireAnyWrite(['Sample Customers']),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const targetId = String(req.params.id || '').trim();
        if (!targetId) {
          res.status(400).json({ ok: false, error: 'Customer ID is required.' });
          return;
        }

        const pool = await getVerifiedSqlPool();
        if (!pool) {
          res.status(503).json({ ok: false, sqlConnected: false, error: 'SQL Server is not connected.' });
          return;
        }

        const ready = await isTableReady(pool, 'dbo.Sample_Customers');
        if (!ready) {
          res.status(503).json({
            ok: false,
            sqlConnected: true,
            schemaReady: false,
            error: 'Run server/sql/sample_delivery_schema.sql in SQL Server first to create dbo.Sample_Customers.',
          });
          return;
        }

        const hasInvoices = await isTableReady(pool, 'dbo.Sample_Invoices');
        if (hasInvoices) {
          const refCheck = await pool
            .request()
            .input('customer_id', sql.NVarChar(64), targetId)
            .query('SELECT COUNT(*) AS cnt FROM dbo.Sample_Invoices WHERE customer_id = @customer_id');
          if (Number(refCheck.recordset[0]?.cnt || 0) > 0) {
            res.status(409).json({
              ok: false,
              error: 'Cannot delete this customer because existing sample invoices reference it.',
            });
            return;
          }
        }

        const del = await pool
          .request()
          .input('id', sql.NVarChar(64), targetId)
          .query('DELETE FROM dbo.Sample_Customers WHERE id = @id');

        if ((del.rowsAffected[0] || 0) === 0) {
          res.status(404).json({ ok: false, error: 'Customer not found.' });
          return;
        }

        res.json({ ok: true });
      } catch (err) {
        console.error('DELETE /api/sample/customers/:id error:', err);
        res.status(500).json({ ok: false, error: 'Failed to delete sample customer.' });
      }
    }
  );

  // ==========================================================================
  // Sample Invoices & Register
  // ==========================================================================

  router.get(
    '/next-invoice-no',
    requireAuth,
    requireAnyRead(['Sample Invoice', 'Sample Register', 'Sample Invoice Print']),
    async (_req: AuthenticatedRequest, res: Response) => {
      try {
        const pool = await getVerifiedSqlPool();
        if (!pool) {
          res.json({
            ok: true,
            sqlConnected: false,
            schemaReady: false,
            nextInvoiceNo: String(DEFAULT_START_INVOICE_NO),
          });
          return;
        }

        const ready = await isInvoiceSchemaReady(pool);
        if (!ready) {
          res.json({
            ok: true,
            sqlConnected: true,
            schemaReady: false,
            nextInvoiceNo: String(DEFAULT_START_INVOICE_NO),
          });
          return;
        }

        const [settingRes, seqRes] = await Promise.all([
          pool
            .request()
            .input('k', sql.NVarChar(100), 'next_invoice_no')
            .query('SELECT setting_value FROM dbo.Sample_Settings WHERE setting_key = @k'),
          pool.request().query('SELECT invoice_no, invoice_seq FROM dbo.Sample_Invoices'),
        ]);

        const configuredRaw = Number(settingRes.recordset[0]?.setting_value);
        const configured = Number.isSafeInteger(configuredRaw) ? configuredRaw : DEFAULT_START_INVOICE_NO;
        const rows = seqRes.recordset.map((r) => ({
          invoiceNo: String(r.invoice_no || ''),
          invoiceSeq: r.invoice_seq !== null && r.invoice_seq !== undefined ? Number(r.invoice_seq) : null,
        }));

        res.json({
          ok: true,
          sqlConnected: true,
          schemaReady: true,
          nextInvoiceNo: suggestNextInvoiceNo(rows, configured),
        });
      } catch (err) {
        console.error('GET /api/sample/next-invoice-no error:', err);
        res.status(500).json({ ok: false, error: 'Failed to read next invoice number.' });
      }
    }
  );

  router.get(
    '/invoices',
    requireAuth,
    requireAnyRead(['Sample Invoice', 'Sample Invoice Print', 'Sample Register']),
    async (_req: AuthenticatedRequest, res: Response) => {
      try {
        const pool = await getVerifiedSqlPool();
        if (!pool) {
          res.json({
            ok: true,
            sqlConnected: false,
            schemaReady: false,
            invoices: [],
            nextInvoiceNo: String(DEFAULT_START_INVOICE_NO),
          });
          return;
        }

        const ready = await isInvoiceSchemaReady(pool);
        if (!ready) {
          res.json({
            ok: true,
            sqlConnected: true,
            schemaReady: false,
            invoices: [],
            nextInvoiceNo: String(DEFAULT_START_INVOICE_NO),
            message:
              'SQL Server is connected, but Sample Delivery invoice tables have not been created yet. Run server/sql/sample_delivery_schema.sql in SSMS.',
          });
          return;
        }

        const [invRes, itemsRes, settingRes] = await Promise.all([
          pool.request().query(`
            SELECT id, invoice_no, invoice_seq, invoice_date, customer_id, customer_company,
                   customer_contact, customer_address, customer_country, courier_name, awb_number,
                   expected_delivery_date, actual_delivery_date, currency, total_qty, total_boxes,
                   total_kg, grand_total, status, remarks, created_by, created_at, updated_at
            FROM dbo.Sample_Invoices
            ORDER BY invoice_date DESC, created_at DESC
          `),
          pool.request().query(`
            SELECT id, invoice_id, line_no, description, qty, unit, boxes, kg, unit_price, line_total
            FROM dbo.Sample_InvoiceItems
            ORDER BY line_no ASC
          `),
          pool
            .request()
            .input('k', sql.NVarChar(100), 'next_invoice_no')
            .query('SELECT setting_value FROM dbo.Sample_Settings WHERE setting_key = @k'),
        ]);

        const itemsMap = new Map<string, SampleInvoiceItem[]>();
        for (const r of itemsRes.recordset) {
          const invId = String(r.invoice_id || '');
          const list = itemsMap.get(invId) || [];
          list.push(mapInvoiceItemRow(r as Record<string, unknown>));
          itemsMap.set(invId, list);
        }

        const invoices = invRes.recordset.map((r) => {
          const invId = String(r.id || '');
          return mapInvoiceRow(r as Record<string, unknown>, itemsMap.get(invId) || []);
        });

        const configuredRaw = Number(settingRes.recordset[0]?.setting_value);
        const configured = Number.isSafeInteger(configuredRaw) ? configuredRaw : DEFAULT_START_INVOICE_NO;

        res.json({
          ok: true,
          sqlConnected: true,
          schemaReady: true,
          invoices,
          nextInvoiceNo: suggestNextInvoiceNo(invoices, configured),
        });
      } catch (err) {
        console.error('GET /api/sample/invoices error:', err);
        res.status(500).json({ ok: false, error: 'Failed to load sample invoices.' });
      }
    }
  );

  router.post(
    '/invoices',
    requireAuth,
    requireAnyWrite(['Sample Invoice', 'Sample Register']),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        // Client-supplied invoiceNo is intentionally ignored; the server always allocates a unique sequential number.
        const check = validateSampleInvoiceInput(req.body, { allowAutoInvoiceNo: true });
        if (!check.ok) {
          res.status(400).json({ ok: false, error: check.error, fieldErrors: check.fieldErrors });
          return;
        }

        const pool = await getVerifiedSqlPool();
        if (!pool) {
          res.status(503).json({
            ok: false,
            sqlConnected: false,
            error: 'SQL Server is not connected.',
          });
          return;
        }

        const ready = await isInvoiceSchemaReady(pool);
        if (!ready) {
          res.status(503).json({
            ok: false,
            sqlConnected: true,
            schemaReady: false,
            error: 'Run server/sql/sample_delivery_schema.sql in SQL Server first.',
          });
          return;
        }

        const v = check.value;
        const { totals, status } = check;
        const invoiceId = `si_${crypto.randomUUID()}`;
        const actor = req.authUser?.displayName || req.authUser?.username || 'System';

        const tx = new sql.Transaction(pool);
        await tx.begin();
        let allocatedInvoiceNo = '';
        let allocatedSeq = DEFAULT_START_INVOICE_NO;
        try {
          const custCheck = await new sql.Request(tx)
            .input('cid', sql.NVarChar(64), v.customerId)
            .query('SELECT id FROM dbo.Sample_Customers WHERE id = @cid');
          if (!custCheck.recordset[0]) {
            await tx.rollback();
            res.status(400).json({
              ok: false,
              error: 'Selected customer was not found in SQL Server. Refresh Customers and try again.',
            });
            return;
          }

          // Serialize concurrent invoice numbering with range/update locks inside the transaction.
          const curSetting = await new sql.Request(tx)
            .input('k', sql.NVarChar(100), 'next_invoice_no')
            .query(
              'SELECT setting_value FROM dbo.Sample_Settings WITH (UPDLOCK, HOLDLOCK) WHERE setting_key = @k'
            );
          const configuredRaw = Number(curSetting.recordset[0]?.setting_value);
          const configured =
            Number.isSafeInteger(configuredRaw) && configuredRaw >= DEFAULT_START_INVOICE_NO
              ? configuredRaw
              : DEFAULT_START_INVOICE_NO;

          const maxSeqRes = await new sql.Request(tx).query(`
            SELECT
              ISNULL(MAX(CASE WHEN invoice_seq IS NOT NULL THEN invoice_seq ELSE 0 END), 0) AS max_col_seq,
              ISNULL(MAX(ISNULL(TRY_CAST(invoice_no AS INT), 0)), 0) AS max_str_seq
            FROM dbo.Sample_Invoices WITH (UPDLOCK, HOLDLOCK)
          `);
          const maxColSeq = Number(maxSeqRes.recordset[0]?.max_col_seq) || 0;
          const maxStrSeq = Number(maxSeqRes.recordset[0]?.max_str_seq) || 0;

          allocatedSeq = Math.max(DEFAULT_START_INVOICE_NO, configured, maxColSeq + 1, maxStrSeq + 1);
          allocatedInvoiceNo = String(allocatedSeq);

          // Safety guard against any non-standard existing string collision.
          let guard = 0;
          while (guard < 100) {
            const existsRes = await new sql.Request(tx)
              .input('candidate', sql.NVarChar(64), allocatedInvoiceNo)
              .query(
                'SELECT id FROM dbo.Sample_Invoices WITH (UPDLOCK, HOLDLOCK) WHERE invoice_no = @candidate'
              );
            if (!existsRes.recordset[0]) break;
            allocatedSeq += 1;
            allocatedInvoiceNo = String(allocatedSeq);
            guard += 1;
          }

          const insertedHeader = await new sql.Request(tx)
            .input('id', sql.NVarChar(64), invoiceId)
            .input('invoice_no', sql.NVarChar(64), allocatedInvoiceNo)
            .input('invoice_seq', sql.Int, allocatedSeq)
            .input('invoice_date', sql.Date, v.invoiceDate)
            .input('customer_id', sql.NVarChar(64), v.customerId)
            .input('customer_company', sql.NVarChar(200), v.customerCompany)
            .input('customer_contact', sql.NVarChar(150), v.customerContact)
            .input('customer_address', sql.NVarChar(600), v.customerAddress)
            .input('customer_country', sql.NVarChar(100), v.customerCountry)
            .input('courier_name', sql.NVarChar(150), v.courierName)
            .input('awb_number', sql.NVarChar(100), v.awbNumber)
            .input('expected_delivery_date', sql.Date, v.expectedDeliveryDate || null)
            .input('actual_delivery_date', sql.Date, v.actualDeliveryDate || null)
            .input('currency', sql.NVarChar(10), v.currency)
            .input('total_qty', sql.Decimal(18, 3), totals.totalQty)
            .input('total_boxes', sql.Int, totals.totalBoxes)
            .input('total_kg', sql.Decimal(18, 3), totals.totalKg)
            .input('grand_total', sql.Decimal(18, 2), totals.grandTotal)
            .input('status', sql.NVarChar(40), status)
            .input('remarks', sql.NVarChar(1000), v.remarks)
            .input('created_by', sql.NVarChar(128), actor)
            .query(`
              INSERT INTO dbo.Sample_Invoices (
                id, invoice_no, invoice_seq, invoice_date, customer_id, customer_company,
                customer_contact, customer_address, customer_country, courier_name, awb_number,
                expected_delivery_date, actual_delivery_date, currency, total_qty, total_boxes,
                total_kg, grand_total, status, remarks, created_by
              )
              OUTPUT inserted.*
              VALUES (
                @id, @invoice_no, @invoice_seq, @invoice_date, @customer_id, @customer_company,
                @customer_contact, @customer_address, @customer_country, @courier_name, @awb_number,
                @expected_delivery_date, @actual_delivery_date, @currency, @total_qty, @total_boxes,
                @total_kg, @grand_total, @status, @remarks, @created_by
              )
            `);

          const savedItems: SampleInvoiceItem[] = [];
          for (const item of check.items) {
            const itemId = `sii_${crypto.randomUUID()}`;
            await new sql.Request(tx)
              .input('id', sql.NVarChar(64), itemId)
              .input('invoice_id', sql.NVarChar(64), invoiceId)
              .input('line_no', sql.Int, item.lineNo)
              .input('description', sql.NVarChar(400), item.description)
              .input('qty', sql.Decimal(18, 3), item.qty)
              .input('unit', sql.NVarChar(40), item.unit)
              .input('boxes', sql.Int, item.boxes)
              .input('kg', sql.Decimal(18, 3), item.kg)
              .input('unit_price', sql.Decimal(18, 4), item.unitPrice)
              .input('line_total', sql.Decimal(18, 2), item.lineTotal)
              .query(`
                INSERT INTO dbo.Sample_InvoiceItems (
                  id, invoice_id, line_no, description, qty, unit, boxes, kg, unit_price, line_total
                ) VALUES (
                  @id, @invoice_id, @line_no, @description, @qty, @unit, @boxes, @kg, @unit_price, @line_total
                )
              `);
            savedItems.push({ ...item, id: itemId });
          }

          const nextVal = allocatedSeq + 1;
          if (curSetting.recordset[0]) {
            await new sql.Request(tx)
              .input('k', sql.NVarChar(100), 'next_invoice_no')
              .input('v', sql.NVarChar(500), String(nextVal))
              .query(
                'UPDATE dbo.Sample_Settings SET setting_value = @v, updated_at = SYSUTCDATETIME() WHERE setting_key = @k'
              );
          } else {
            await new sql.Request(tx)
              .input('k', sql.NVarChar(100), 'next_invoice_no')
              .input('v', sql.NVarChar(500), String(nextVal))
              .query('INSERT INTO dbo.Sample_Settings (setting_key, setting_value) VALUES (@k, @v)');
          }

          await tx.commit();

          res.status(201).json({
            ok: true,
            sqlConnected: true,
            schemaReady: true,
            invoice: mapInvoiceRow(insertedHeader.recordset[0] as Record<string, unknown>, savedItems),
            nextInvoiceNo: String(nextVal),
          });
        } catch (innerErr) {
          try {
            await tx.rollback();
          } catch {
            // ignore rollback error
          }
          if (await isUniqueViolationError(innerErr)) {
            res.status(409).json({
              ok: false,
              error: 'Another invoice was saved at the same moment. Please try saving again.',
            });
            return;
          }
          throw innerErr;
        }
      } catch (err) {
        console.error('POST /api/sample/invoices error:', err);
        res.status(500).json({ ok: false, error: 'Failed to save sample invoice.' });
      }
    }
  );

  router.put(
    '/invoices/:id',
    requireAuth,
    requireAnyWrite(['Sample Invoice', 'Sample Register']),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const targetId = String(req.params.id || '').trim();
        if (!targetId) {
          res.status(400).json({ ok: false, error: 'Invoice ID is required.' });
          return;
        }

        // Invoice No is immutable after creation; ignore any client-supplied invoiceNo on update.
        const check = validateSampleInvoiceInput(req.body, { allowAutoInvoiceNo: true });
        if (!check.ok) {
          res.status(400).json({ ok: false, error: check.error, fieldErrors: check.fieldErrors });
          return;
        }

        const pool = await getVerifiedSqlPool();
        if (!pool) {
          res.status(503).json({ ok: false, sqlConnected: false, error: 'SQL Server is not connected.' });
          return;
        }

        const ready = await isInvoiceSchemaReady(pool);
        if (!ready) {
          res.status(503).json({
            ok: false,
            sqlConnected: true,
            schemaReady: false,
            error: 'Run server/sql/sample_delivery_schema.sql in SQL Server first.',
          });
          return;
        }

        const v = check.value;
        const { totals, status } = check;

        const tx = new sql.Transaction(pool);
        await tx.begin();
        try {
          const updatedHeader = await new sql.Request(tx)
            .input('id', sql.NVarChar(64), targetId)
            .input('invoice_date', sql.Date, v.invoiceDate)
            .input('customer_id', sql.NVarChar(64), v.customerId)
            .input('customer_company', sql.NVarChar(200), v.customerCompany)
            .input('customer_contact', sql.NVarChar(150), v.customerContact)
            .input('customer_address', sql.NVarChar(600), v.customerAddress)
            .input('customer_country', sql.NVarChar(100), v.customerCountry)
            .input('courier_name', sql.NVarChar(150), v.courierName)
            .input('awb_number', sql.NVarChar(100), v.awbNumber)
            .input('expected_delivery_date', sql.Date, v.expectedDeliveryDate || null)
            .input('actual_delivery_date', sql.Date, v.actualDeliveryDate || null)
            .input('currency', sql.NVarChar(10), v.currency)
            .input('total_qty', sql.Decimal(18, 3), totals.totalQty)
            .input('total_boxes', sql.Int, totals.totalBoxes)
            .input('total_kg', sql.Decimal(18, 3), totals.totalKg)
            .input('grand_total', sql.Decimal(18, 2), totals.grandTotal)
            .input('status', sql.NVarChar(40), status)
            .input('remarks', sql.NVarChar(1000), v.remarks)
            .query(`
              UPDATE dbo.Sample_Invoices
              SET invoice_date = @invoice_date,
                  customer_id = @customer_id,
                  customer_company = @customer_company,
                  customer_contact = @customer_contact,
                  customer_address = @customer_address,
                  customer_country = @customer_country,
                  courier_name = @courier_name,
                  awb_number = @awb_number,
                  expected_delivery_date = @expected_delivery_date,
                  actual_delivery_date = @actual_delivery_date,
                  currency = @currency,
                  total_qty = @total_qty,
                  total_boxes = @total_boxes,
                  total_kg = @total_kg,
                  grand_total = @grand_total,
                  status = @status,
                  remarks = @remarks,
                  updated_at = SYSUTCDATETIME()
              OUTPUT inserted.*
              WHERE id = @id
            `);

          if (!updatedHeader.recordset[0]) {
            await tx.rollback();
            res.status(404).json({ ok: false, error: 'Sample invoice not found.' });
            return;
          }

          await new sql.Request(tx)
            .input('invoice_id', sql.NVarChar(64), targetId)
            .query('DELETE FROM dbo.Sample_InvoiceItems WHERE invoice_id = @invoice_id');

          const savedItems: SampleInvoiceItem[] = [];
          for (const item of check.items) {
            const itemId = `sii_${crypto.randomUUID()}`;
            await new sql.Request(tx)
              .input('id', sql.NVarChar(64), itemId)
              .input('invoice_id', sql.NVarChar(64), targetId)
              .input('line_no', sql.Int, item.lineNo)
              .input('description', sql.NVarChar(400), item.description)
              .input('qty', sql.Decimal(18, 3), item.qty)
              .input('unit', sql.NVarChar(40), item.unit)
              .input('boxes', sql.Int, item.boxes)
              .input('kg', sql.Decimal(18, 3), item.kg)
              .input('unit_price', sql.Decimal(18, 4), item.unitPrice)
              .input('line_total', sql.Decimal(18, 2), item.lineTotal)
              .query(`
                INSERT INTO dbo.Sample_InvoiceItems (
                  id, invoice_id, line_no, description, qty, unit, boxes, kg, unit_price, line_total
                ) VALUES (
                  @id, @invoice_id, @line_no, @description, @qty, @unit, @boxes, @kg, @unit_price, @line_total
                )
              `);
            savedItems.push({ ...item, id: itemId });
          }

          await tx.commit();

          res.json({
            ok: true,
            sqlConnected: true,
            schemaReady: true,
            invoice: mapInvoiceRow(updatedHeader.recordset[0] as Record<string, unknown>, savedItems),
          });
        } catch (innerErr) {
          try {
            await tx.rollback();
          } catch {
            // ignore rollback error
          }
          if (await isUniqueViolationError(innerErr)) {
            res.status(409).json({
              ok: false,
              error: 'Invoice number conflict. Please retry.',
            });
            return;
          }
          throw innerErr;
        }
      } catch (err) {
        console.error('PUT /api/sample/invoices/:id error:', err);
        res.status(500).json({ ok: false, error: 'Failed to update sample invoice.' });
      }
    }
  );

  router.patch(
    '/invoices/:id/dispatch',
    requireAuth,
    requireAnyWrite(['Sample Register', 'Sample Invoice']),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const targetId = String(req.params.id || '').trim();
        if (!targetId) {
          res.status(400).json({ ok: false, error: 'Invoice ID is required.' });
          return;
        }

        const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
        const courierName = typeof body.courierName === 'string' ? body.courierName.trim().slice(0, 150) : '';
        const awbNumber = typeof body.awbNumber === 'string' ? body.awbNumber.trim().slice(0, 100) : '';
        const expectedDeliveryDate =
          typeof body.expectedDeliveryDate === 'string' ? body.expectedDeliveryDate.trim().slice(0, 10) : '';
        const actualDeliveryDate =
          typeof body.actualDeliveryDate === 'string' ? body.actualDeliveryDate.trim().slice(0, 10) : '';

        const dateRe = /^\d{4}-\d{2}-\d{2}$/;
        if (expectedDeliveryDate && !dateRe.test(expectedDeliveryDate)) {
          res.status(400).json({ ok: false, error: 'Enter a valid expected delivery date.' });
          return;
        }
        if (actualDeliveryDate && !dateRe.test(actualDeliveryDate)) {
          res.status(400).json({ ok: false, error: 'Enter a valid actual delivery date.' });
          return;
        }

        const pool = await getVerifiedSqlPool();
        if (!pool) {
          res.status(503).json({ ok: false, sqlConnected: false, error: 'SQL Server is not connected.' });
          return;
        }

        const ready = await isInvoiceSchemaReady(pool);
        if (!ready) {
          res.status(503).json({
            ok: false,
            sqlConnected: true,
            schemaReady: false,
            error: 'Run server/sql/sample_delivery_schema.sql in SQL Server first.',
          });
          return;
        }

        const nextStatus = computeInvoiceStatus({
          courierName,
          awbNumber,
          expectedDeliveryDate,
          actualDeliveryDate,
        });

        const updatedHeader = await pool
          .request()
          .input('id', sql.NVarChar(64), targetId)
          .input('courier_name', sql.NVarChar(150), courierName)
          .input('awb_number', sql.NVarChar(100), awbNumber)
          .input('expected_delivery_date', sql.Date, expectedDeliveryDate || null)
          .input('actual_delivery_date', sql.Date, actualDeliveryDate || null)
          .input('status', sql.NVarChar(40), nextStatus)
          .query(`
            UPDATE dbo.Sample_Invoices
            SET courier_name = @courier_name,
                awb_number = @awb_number,
                expected_delivery_date = @expected_delivery_date,
                actual_delivery_date = @actual_delivery_date,
                status = @status,
                updated_at = SYSUTCDATETIME()
            OUTPUT inserted.*
            WHERE id = @id
          `);

        if (!updatedHeader.recordset[0]) {
          res.status(404).json({ ok: false, error: 'Sample invoice not found.' });
          return;
        }

        const itemsRes = await pool
          .request()
          .input('invoice_id', sql.NVarChar(64), targetId)
          .query(`
            SELECT id, invoice_id, line_no, description, qty, unit, boxes, kg, unit_price, line_total
            FROM dbo.Sample_InvoiceItems
            WHERE invoice_id = @invoice_id
            ORDER BY line_no ASC
          `);

        res.json({
          ok: true,
          sqlConnected: true,
          schemaReady: true,
          invoice: mapInvoiceRow(
            updatedHeader.recordset[0] as Record<string, unknown>,
            itemsRes.recordset.map((r) => mapInvoiceItemRow(r as Record<string, unknown>))
          ),
        });
      } catch (err) {
        console.error('PATCH /api/sample/invoices/:id/dispatch error:', err);
        res.status(500).json({ ok: false, error: 'Failed to update dispatch details.' });
      }
    }
  );

  router.delete(
    '/invoices/:id',
    requireAuth,
    requireAnyWrite(['Sample Invoice', 'Sample Register']),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const targetId = String(req.params.id || '').trim();
        if (!targetId) {
          res.status(400).json({ ok: false, error: 'Invoice ID is required.' });
          return;
        }

        const pool = await getVerifiedSqlPool();
        if (!pool) {
          res.status(503).json({ ok: false, sqlConnected: false, error: 'SQL Server is not connected.' });
          return;
        }

        const ready = await isInvoiceSchemaReady(pool);
        if (!ready) {
          res.status(503).json({
            ok: false,
            sqlConnected: true,
            schemaReady: false,
            error: 'Run server/sql/sample_delivery_schema.sql in SQL Server first.',
          });
          return;
        }

        const del = await pool
          .request()
          .input('id', sql.NVarChar(64), targetId)
          .query('DELETE FROM dbo.Sample_Invoices WHERE id = @id');

        if ((del.rowsAffected[0] || 0) === 0) {
          res.status(404).json({ ok: false, error: 'Sample invoice not found.' });
          return;
        }

        res.json({ ok: true });
      } catch (err) {
        console.error('DELETE /api/sample/invoices/:id error:', err);
        res.status(500).json({ ok: false, error: 'Failed to delete sample invoice.' });
      }
    }
  );

  return router;
}
