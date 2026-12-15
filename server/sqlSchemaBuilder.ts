// Pure T-SQL schema and idempotent auto-migration builder for SQL Server Express.
// Ensures database, tables, columns, and indexes are automatically created or upgraded
// on startup without requiring the user to execute manual SQL queries.

export function isValidSqlIdentifier(name: string): boolean {
  return /^[A-Za-z0-9_.-]{1,128}$/.test(name.trim());
}

export function escapeSqlBracket(name: string): string {
  return `[${name.trim().replace(/]/g, ']]')}]`;
}

export function buildCreateDatabaseSql(databaseName: string): string {
  const trimmed = databaseName.trim();
  if (!isValidSqlIdentifier(trimmed)) {
    throw new Error(`Invalid SQL Server database name: "${databaseName}"`);
  }
  const safeLiteral = trimmed.replace(/'/g, "''");
  const safeBracket = escapeSqlBracket(trimmed);
  return `
    IF DB_ID(N'${safeLiteral}') IS NULL
    BEGIN
      CREATE DATABASE ${safeBracket};
    END
  `.trim();
}

interface ColumnMigration {
  table: string;
  column: string;
  definition: string;
}

const COLUMN_MIGRATIONS: ColumnMigration[] = [
  // dbo.proforma_invoices columns (for auto-upgrading existing tables)
  { table: 'dbo.proforma_invoices', column: 'pi_number', definition: "NVARCHAR(100) NOT NULL DEFAULT N''" },
  { table: 'dbo.proforma_invoices', column: 'customer', definition: "NVARCHAR(255) NOT NULL DEFAULT N''" },
  { table: 'dbo.proforma_invoices', column: 'buyer', definition: "NVARCHAR(255) NOT NULL DEFAULT N''" },
  { table: 'dbo.proforma_invoices', column: 'order_date', definition: "NVARCHAR(32) NOT NULL DEFAULT N''" },
  { table: 'dbo.proforma_invoices', column: 'pi_age_days', definition: 'INT NOT NULL DEFAULT 0' },
  { table: 'dbo.proforma_invoices', column: 'tc_status', definition: "NVARCHAR(64) NOT NULL DEFAULT N'Not Requested'" },
  { table: 'dbo.proforma_invoices', column: 'tc_cost', definition: 'DECIMAL(18, 2) NOT NULL DEFAULT 0' },
  { table: 'dbo.proforma_invoices', column: 'payment_status', definition: "NVARCHAR(32) NOT NULL DEFAULT N'Pending'" },
  { table: 'dbo.proforma_invoices', column: 'expected_tc_date', definition: "NVARCHAR(32) NOT NULL DEFAULT N''" },
  { table: 'dbo.proforma_invoices', column: 'delivery_status', definition: "NVARCHAR(64) NOT NULL DEFAULT N'Pending Dispatch'" },
  { table: 'dbo.proforma_invoices', column: 'invoice_number', definition: 'NVARCHAR(128) NULL' },
  { table: 'dbo.proforma_invoices', column: 'invoice_date', definition: 'NVARCHAR(32) NULL' },
  { table: 'dbo.proforma_invoices', column: 'model', definition: 'NVARCHAR(255) NULL' },
  { table: 'dbo.proforma_invoices', column: 'standard', definition: "NVARCHAR(64) NOT NULL DEFAULT N'GRS'" },
  { table: 'dbo.proforma_invoices', column: 'cert_body', definition: "NVARCHAR(128) NOT NULL DEFAULT N'Control Union'" },
  { table: 'dbo.proforma_invoices', column: 'quantity_pcs', definition: 'DECIMAL(18, 2) NOT NULL DEFAULT 0' },
  { table: 'dbo.proforma_invoices', column: 'order_quantity', definition: 'DECIMAL(18, 2) NOT NULL DEFAULT 0' },
  { table: 'dbo.proforma_invoices', column: 'delivery_quantity', definition: 'DECIMAL(18, 2) NOT NULL DEFAULT 0' },
  { table: 'dbo.proforma_invoices', column: 'balance_quantity', definition: 'DECIMAL(18, 2) NOT NULL DEFAULT 0' },
  { table: 'dbo.proforma_invoices', column: 'product_description', definition: "NVARCHAR(500) NOT NULL DEFAULT N''" },
  { table: 'dbo.proforma_invoices', column: 'factory_unit', definition: "NVARCHAR(128) NOT NULL DEFAULT N''" },
  { table: 'dbo.proforma_invoices', column: 'po_reference', definition: "NVARCHAR(255) NOT NULL DEFAULT N''" },
  { table: 'dbo.proforma_invoices', column: 'season', definition: "NVARCHAR(64) NOT NULL DEFAULT N''" },
  { table: 'dbo.proforma_invoices', column: 'contact_person', definition: 'NVARCHAR(255) NULL' },
  { table: 'dbo.proforma_invoices', column: 'order_status', definition: 'NVARCHAR(64) NULL' },
  { table: 'dbo.proforma_invoices', column: 'attention_reason', definition: 'NVARCHAR(500) NULL' },
  { table: 'dbo.proforma_invoices', column: 'notes', definition: 'NVARCHAR(MAX) NULL' },
  { table: 'dbo.proforma_invoices', column: 'last_challan_number', definition: 'NVARCHAR(128) NULL' },
  { table: 'dbo.proforma_invoices', column: 'last_delivery_date', definition: 'NVARCHAR(32) NULL' },
  { table: 'dbo.proforma_invoices', column: 'all_challan_numbers_json', definition: 'NVARCHAR(MAX) NULL' },
  { table: 'dbo.proforma_invoices', column: 'delivery_count', definition: 'INT NULL' },
  { table: 'dbo.proforma_invoices', column: 'customer_address', definition: 'NVARCHAR(500) NULL' },
  { table: 'dbo.proforma_invoices', column: 'delivery_address', definition: 'NVARCHAR(500) NULL' },
  { table: 'dbo.proforma_invoices', column: 'deliver_to_company', definition: 'NVARCHAR(255) NULL' },
  { table: 'dbo.proforma_invoices', column: 'delivery_van_no', definition: 'NVARCHAR(64) NULL' },
  { table: 'dbo.proforma_invoices', column: 'tc_request_date', definition: 'NVARCHAR(32) NULL' },
  { table: 'dbo.proforma_invoices', column: 'received_commercial_doc_date', definition: 'NVARCHAR(32) NULL' },
  { table: 'dbo.proforma_invoices', column: 'draft_tc_date', definition: 'NVARCHAR(32) NULL' },
  { table: 'dbo.proforma_invoices', column: 'draft_confirmation_date', definition: 'NVARCHAR(32) NULL' },
  { table: 'dbo.proforma_invoices', column: 'revision_qty', definition: 'INT NULL DEFAULT 0' },
  { table: 'dbo.proforma_invoices', column: 'final_tc_apply_date', definition: 'NVARCHAR(32) NULL' },
  { table: 'dbo.proforma_invoices', column: 'final_tc_received_date', definition: 'NVARCHAR(32) NULL' },
  { table: 'dbo.proforma_invoices', column: 'tc_number', definition: 'NVARCHAR(128) NULL' },
  { table: 'dbo.proforma_invoices', column: 'last_updated_date', definition: 'NVARCHAR(64) NULL' },
  { table: 'dbo.proforma_invoices', column: 'updated_by', definition: 'NVARCHAR(128) NULL' },
  { table: 'dbo.proforma_invoices', column: 'created_at', definition: 'DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()' },
  { table: 'dbo.proforma_invoices', column: 'updated_at', definition: 'DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()' },

  // dbo.pi_product_items columns
  { table: 'dbo.pi_product_items', column: 'sl_no', definition: 'INT NULL' },
  { table: 'dbo.pi_product_items', column: 'style_no', definition: "NVARCHAR(255) NOT NULL DEFAULT N''" },
  { table: 'dbo.pi_product_items', column: 'model_product', definition: "NVARCHAR(255) NOT NULL DEFAULT N''" },
  { table: 'dbo.pi_product_items', column: 'width', definition: 'NVARCHAR(64) NULL' },
  { table: 'dbo.pi_product_items', column: 'length', definition: 'NVARCHAR(64) NULL' },
  { table: 'dbo.pi_product_items', column: 'gusset', definition: 'NVARCHAR(64) NULL' },
  { table: 'dbo.pi_product_items', column: 'flap', definition: 'NVARCHAR(64) NULL' },
  { table: 'dbo.pi_product_items', column: 'order_qty', definition: 'DECIMAL(18, 2) NOT NULL DEFAULT 0' },
  { table: 'dbo.pi_product_items', column: 'delivery_qty', definition: 'DECIMAL(18, 2) NOT NULL DEFAULT 0' },
  { table: 'dbo.pi_product_items', column: 'pkt_box', definition: 'NVARCHAR(64) NULL' },
  { table: 'dbo.pi_product_items', column: 'balance_qty', definition: 'NVARCHAR(64) NULL' },
  { table: 'dbo.pi_product_items', column: 'pi_number', definition: 'NVARCHAR(100) NULL' },

  // dbo.mass_balance_purchases columns
  { table: 'dbo.mass_balance_purchases', column: 'standard', definition: "NVARCHAR(16) NOT NULL DEFAULT N'RCS'" },
  { table: 'dbo.mass_balance_purchases', column: 'total_inward', definition: 'DECIMAL(18, 2) NOT NULL DEFAULT 0' },
  { table: 'dbo.mass_balance_purchases', column: 'current_balance', definition: 'DECIMAL(18, 2) NOT NULL DEFAULT 0' },
  { table: 'dbo.mass_balance_purchases', column: 'lot_no', definition: "NVARCHAR(255) NOT NULL DEFAULT N''" },
  { table: 'dbo.mass_balance_purchases', column: 'supplier_name', definition: 'NVARCHAR(255) NULL' },
  { table: 'dbo.mass_balance_purchases', column: 'shipment_date', definition: 'NVARCHAR(32) NULL' },
  { table: 'dbo.mass_balance_purchases', column: 'updated_at', definition: 'DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()' },

  // dbo.mass_balance_ledger columns
  { table: 'dbo.mass_balance_ledger', column: 'purchase_tc', definition: "NVARCHAR(100) NOT NULL DEFAULT N''" },
  { table: 'dbo.mass_balance_ledger', column: 'standard', definition: "NVARCHAR(16) NOT NULL DEFAULT N'RCS'" },
  { table: 'dbo.mass_balance_ledger', column: 'lot_no', definition: "NVARCHAR(255) NOT NULL DEFAULT N''" },
  { table: 'dbo.mass_balance_ledger', column: 'opening_qty', definition: 'DECIMAL(18, 2) NOT NULL DEFAULT 0' },
  { table: 'dbo.mass_balance_ledger', column: 'output_qty', definition: 'DECIMAL(18, 2) NOT NULL DEFAULT 0' },
  { table: 'dbo.mass_balance_ledger', column: 'input_qty', definition: 'DECIMAL(18, 2) NOT NULL DEFAULT 0' },
  { table: 'dbo.mass_balance_ledger', column: 'loss_qty', definition: 'DECIMAL(18, 2) NOT NULL DEFAULT 0' },
  { table: 'dbo.mass_balance_ledger', column: 'remaining_stock', definition: 'DECIMAL(18, 2) NOT NULL DEFAULT 0' },
  { table: 'dbo.mass_balance_ledger', column: 'sold_qty', definition: 'DECIMAL(18, 2) NOT NULL DEFAULT 0' },
  { table: 'dbo.mass_balance_ledger', column: 'pending_sold_qty', definition: 'DECIMAL(18, 2) NOT NULL DEFAULT 0' },
  { table: 'dbo.mass_balance_ledger', column: 'sold_tc', definition: "NVARCHAR(100) NOT NULL DEFAULT N''" },
  { table: 'dbo.mass_balance_ledger', column: 'sold_standard', definition: 'NVARCHAR(16) NULL' },
  { table: 'dbo.mass_balance_ledger', column: 'buyer', definition: 'NVARCHAR(255) NULL' },
  { table: 'dbo.mass_balance_ledger', column: 'status', definition: "NVARCHAR(32) NOT NULL DEFAULT N'Pending'" },
  { table: 'dbo.mass_balance_ledger', column: 'sort_order', definition: 'INT NOT NULL DEFAULT 0' },
  { table: 'dbo.mass_balance_ledger', column: 'created_at', definition: 'DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()' },

  // dbo.app_settings columns
  { table: 'dbo.app_settings', column: 'setting_value', definition: "NVARCHAR(MAX) NOT NULL DEFAULT N''" },
  { table: 'dbo.app_settings', column: 'updated_at', definition: 'DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()' },

  // dbo.app_users columns
  { table: 'dbo.app_users', column: 'username', definition: "NVARCHAR(128) NOT NULL DEFAULT N''" },
  { table: 'dbo.app_users', column: 'display_name', definition: "NVARCHAR(128) NOT NULL DEFAULT N''" },
  { table: 'dbo.app_users', column: 'role', definition: "NVARCHAR(32) NOT NULL DEFAULT N'Operator'" },
  { table: 'dbo.app_users', column: 'password_hash', definition: "NVARCHAR(512) NOT NULL DEFAULT N''" },
  { table: 'dbo.app_users', column: 'is_active', definition: 'BIT NOT NULL DEFAULT 1' },
  { table: 'dbo.app_users', column: 'permissions_json', definition: 'NVARCHAR(MAX) NULL' },
  { table: 'dbo.app_users', column: 'last_login_at', definition: 'DATETIME2 NULL' },
  { table: 'dbo.app_users', column: 'created_at', definition: 'DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()' },
];

export function buildColumnMigrationSql(migration: ColumnMigration): string {
  return `IF COL_LENGTH(N'${migration.table}', N'${migration.column}') IS NULL
     ALTER TABLE ${migration.table} ADD [${migration.column}] ${migration.definition};`;
}

export function getSchemaDdlStatements(): string[] {
  const tableAndIndexStatements = [
    `IF OBJECT_ID(N'dbo.proforma_invoices', N'U') IS NULL
     BEGIN
       CREATE TABLE dbo.proforma_invoices (
         id                           NVARCHAR(100)  NOT NULL PRIMARY KEY,
         pi_number                    NVARCHAR(100)  NOT NULL,
         customer                     NVARCHAR(255)  NOT NULL,
         buyer                        NVARCHAR(255)  NOT NULL,
         order_date                   NVARCHAR(32)   NOT NULL,
         pi_age_days                  INT            NOT NULL DEFAULT 0,
         tc_status                    NVARCHAR(64)   NOT NULL DEFAULT N'Not Requested',
         tc_cost                      DECIMAL(18, 2) NOT NULL DEFAULT 0,
         payment_status               NVARCHAR(32)   NOT NULL DEFAULT N'Pending',
         expected_tc_date             NVARCHAR(32)   NOT NULL DEFAULT N'',
         delivery_status              NVARCHAR(64)   NOT NULL DEFAULT N'Pending Dispatch',
         invoice_number               NVARCHAR(128)  NULL,
         invoice_date                 NVARCHAR(32)   NULL,
         model                        NVARCHAR(255)  NULL,
         standard                     NVARCHAR(64)   NOT NULL DEFAULT N'GRS',
         cert_body                    NVARCHAR(128)  NOT NULL DEFAULT N'Control Union',
         quantity_pcs                 DECIMAL(18, 2) NOT NULL DEFAULT 0,
         order_quantity               DECIMAL(18, 2) NOT NULL DEFAULT 0,
         delivery_quantity            DECIMAL(18, 2) NOT NULL DEFAULT 0,
         balance_quantity             DECIMAL(18, 2) NOT NULL DEFAULT 0,
         product_description          NVARCHAR(500)  NOT NULL DEFAULT N'',
         factory_unit                 NVARCHAR(128)  NOT NULL DEFAULT N'',
         po_reference                 NVARCHAR(255)  NOT NULL DEFAULT N'',
         season                       NVARCHAR(64)   NOT NULL DEFAULT N'',
         contact_person               NVARCHAR(255)  NULL,
         order_status                 NVARCHAR(64)   NULL,
         attention_reason             NVARCHAR(500)  NULL,
         notes                        NVARCHAR(MAX)  NULL,
         last_challan_number          NVARCHAR(128)  NULL,
         last_delivery_date           NVARCHAR(32)   NULL,
         all_challan_numbers_json     NVARCHAR(MAX)  NULL,
         delivery_count               INT            NULL,
         customer_address             NVARCHAR(500)  NULL,
         delivery_address             NVARCHAR(500)  NULL,
         deliver_to_company           NVARCHAR(255)  NULL,
         delivery_van_no              NVARCHAR(64)   NULL,
         tc_request_date              NVARCHAR(32)   NULL,
         received_commercial_doc_date NVARCHAR(32)   NULL,
         draft_tc_date                NVARCHAR(32)   NULL,
         draft_confirmation_date      NVARCHAR(32)   NULL,
         revision_qty                 INT            NULL DEFAULT 0,
         final_tc_apply_date          NVARCHAR(32)   NULL,
         final_tc_received_date       NVARCHAR(32)   NULL,
         tc_number                    NVARCHAR(128)  NULL,
         last_updated_date            NVARCHAR(64)   NULL,
         updated_by                   NVARCHAR(128)  NULL,
         created_at                   DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
         updated_at                   DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
         CONSTRAINT UQ_proforma_invoices_pi_number UNIQUE (pi_number)
       );
     END`,

    `IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_pi_buyer' AND object_id = OBJECT_ID(N'dbo.proforma_invoices'))
       CREATE INDEX IX_pi_buyer ON dbo.proforma_invoices (buyer);`,
    `IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_pi_customer' AND object_id = OBJECT_ID(N'dbo.proforma_invoices'))
       CREATE INDEX IX_pi_customer ON dbo.proforma_invoices (customer);`,
    `IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_pi_tc_status' AND object_id = OBJECT_ID(N'dbo.proforma_invoices'))
       CREATE INDEX IX_pi_tc_status ON dbo.proforma_invoices (tc_status);`,
    `IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_pi_order_date' AND object_id = OBJECT_ID(N'dbo.proforma_invoices'))
       CREATE INDEX IX_pi_order_date ON dbo.proforma_invoices (order_date);`,

    `IF OBJECT_ID(N'dbo.pi_product_items', N'U') IS NULL
     BEGIN
       CREATE TABLE dbo.pi_product_items (
         id             NVARCHAR(120)  NOT NULL PRIMARY KEY,
         pi_id          NVARCHAR(100)  NOT NULL,
         sl_no          INT            NULL,
         style_no       NVARCHAR(255)  NOT NULL DEFAULT N'',
         model_product  NVARCHAR(255)  NOT NULL DEFAULT N'',
         width          NVARCHAR(64)   NULL,
         length         NVARCHAR(64)   NULL,
         gusset         NVARCHAR(64)   NULL,
         flap           NVARCHAR(64)   NULL,
         order_qty      DECIMAL(18, 2) NOT NULL DEFAULT 0,
         delivery_qty   DECIMAL(18, 2) NOT NULL DEFAULT 0,
         pkt_box        NVARCHAR(64)   NULL,
         balance_qty    NVARCHAR(64)   NULL,
         pi_number      NVARCHAR(100)  NULL,
         CONSTRAINT FK_pi_product_items_pi FOREIGN KEY (pi_id)
           REFERENCES dbo.proforma_invoices(id) ON DELETE CASCADE
       );
     END`,

    `IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_pi_product_items_pi_id' AND object_id = OBJECT_ID(N'dbo.pi_product_items'))
       CREATE INDEX IX_pi_product_items_pi_id ON dbo.pi_product_items (pi_id);`,

    `IF OBJECT_ID(N'dbo.pi_change_history', N'U') IS NULL
     BEGIN
       CREATE TABLE dbo.pi_change_history (
         id             BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
         pi_id          NVARCHAR(100)        NOT NULL,
         [timestamp]    NVARCHAR(64)         NOT NULL,
         field_label    NVARCHAR(128)        NOT NULL,
         old_value      NVARCHAR(MAX)        NULL,
         new_value      NVARCHAR(MAX)        NULL,
         CONSTRAINT FK_pi_change_history_pi FOREIGN KEY (pi_id)
           REFERENCES dbo.proforma_invoices(id) ON DELETE CASCADE
       );
     END`,

    `IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_pi_change_history_pi_id' AND object_id = OBJECT_ID(N'dbo.pi_change_history'))
       CREATE INDEX IX_pi_change_history_pi_id ON dbo.pi_change_history (pi_id);`,

    `IF OBJECT_ID(N'dbo.mass_balance_purchases', N'U') IS NULL
     BEGIN
       CREATE TABLE dbo.mass_balance_purchases (
         tc_no           NVARCHAR(100)  NOT NULL PRIMARY KEY,
         standard        NVARCHAR(16)   NOT NULL CHECK (standard IN ('RCS', 'GRS')),
         total_inward    DECIMAL(18, 2) NOT NULL DEFAULT 0,
         current_balance DECIMAL(18, 2) NOT NULL DEFAULT 0,
         lot_no          NVARCHAR(255)  NOT NULL DEFAULT N'',
         supplier_name   NVARCHAR(255)  NULL,
         shipment_date   NVARCHAR(32)   NULL,
         updated_at      DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME()
       );
     END`,

    `IF OBJECT_ID(N'dbo.mass_balance_ledger', N'U') IS NULL
     BEGIN
       CREATE TABLE dbo.mass_balance_ledger (
         id                NVARCHAR(100)  NOT NULL PRIMARY KEY,
         purchase_tc       NVARCHAR(100)  NOT NULL,
         standard          NVARCHAR(16)   NOT NULL CHECK (standard IN ('RCS', 'GRS')),
         lot_no            NVARCHAR(255)  NOT NULL DEFAULT N'',
         opening_qty       DECIMAL(18, 2) NOT NULL DEFAULT 0,
         output_qty        DECIMAL(18, 2) NOT NULL DEFAULT 0,
         input_qty         DECIMAL(18, 2) NOT NULL DEFAULT 0,
         loss_qty          DECIMAL(18, 2) NOT NULL DEFAULT 0,
         remaining_stock   DECIMAL(18, 2) NOT NULL DEFAULT 0,
         sold_qty          DECIMAL(18, 2) NOT NULL DEFAULT 0,
         pending_sold_qty  DECIMAL(18, 2) NOT NULL DEFAULT 0,
         sold_tc           NVARCHAR(100)  NOT NULL DEFAULT N'',
         sold_standard     NVARCHAR(16)   NULL,
         buyer             NVARCHAR(255)  NULL,
         [status]          NVARCHAR(32)   NOT NULL DEFAULT N'Pending' CHECK ([status] IN ('Certified', 'Pending')),
         sort_order        INT            NOT NULL DEFAULT 0,
         created_at        DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME()
       );
     END`,

    `IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_mb_ledger_purchase_tc' AND object_id = OBJECT_ID(N'dbo.mass_balance_ledger'))
       CREATE INDEX IX_mb_ledger_purchase_tc ON dbo.mass_balance_ledger (purchase_tc);`,
    `IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_mb_ledger_sold_tc' AND object_id = OBJECT_ID(N'dbo.mass_balance_ledger'))
       CREATE INDEX IX_mb_ledger_sold_tc ON dbo.mass_balance_ledger (sold_tc);`,

    `IF OBJECT_ID(N'dbo.app_settings', N'U') IS NULL
     BEGIN
       CREATE TABLE dbo.app_settings (
         setting_key   NVARCHAR(128) NOT NULL PRIMARY KEY,
         setting_value NVARCHAR(MAX) NOT NULL,
         updated_at    DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
       );
     END`,

    `IF OBJECT_ID(N'dbo.app_users', N'U') IS NULL
     BEGIN
       CREATE TABLE dbo.app_users (
         id            NVARCHAR(100) NOT NULL PRIMARY KEY,
         username      NVARCHAR(128) NOT NULL,
         display_name  NVARCHAR(128) NOT NULL,
         role          NVARCHAR(32)  NOT NULL DEFAULT N'Operator',
         password_hash NVARCHAR(512) NOT NULL,
         is_active     BIT           NOT NULL DEFAULT 1,
         permissions_json NVARCHAR(MAX) NULL,
         last_login_at DATETIME2     NULL,
         created_at    DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
         CONSTRAINT UQ_app_users_username UNIQUE (username)
       );
     END`,
  ];

  const columnStatements = COLUMN_MIGRATIONS.map(buildColumnMigrationSql);
  return [...tableAndIndexStatements, ...columnStatements];
}
