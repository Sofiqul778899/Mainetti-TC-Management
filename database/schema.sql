-- =============================================================================
-- Mainetti TC Tracker & Mass Balance - SQL Server Express (T-SQL) Schema
-- Compatible with Microsoft SQL Server Express 2019 / 2022+
-- Note: The backend server also creates these tables automatically on startup.
-- =============================================================================

IF DB_ID(N'mainetti_tc_db') IS NULL
BEGIN
  CREATE DATABASE [mainetti_tc_db];
END
GO

USE [mainetti_tc_db];
GO

-- 1. Proforma Invoices (Main TC Tracking Master Table)
IF OBJECT_ID(N'dbo.proforma_invoices', N'U') IS NULL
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

    -- Delivery / Challan Tracking
    last_challan_number          NVARCHAR(128)  NULL,
    last_delivery_date           NVARCHAR(32)   NULL,
    all_challan_numbers_json     NVARCHAR(MAX)  NULL,
    delivery_count               INT            NULL,
    customer_address             NVARCHAR(500)  NULL,
    delivery_address             NVARCHAR(500)  NULL,
    deliver_to_company           NVARCHAR(255)  NULL,
    delivery_van_no              NVARCHAR(64)   NULL,

    -- TC Workflow Dates & Numbers
    tc_request_date              NVARCHAR(32)   NULL,
    received_commercial_doc_date NVARCHAR(32)   NULL,
    draft_tc_date                NVARCHAR(32)   NULL,
    draft_confirmation_date      NVARCHAR(32)   NULL,
    revision_qty                 INT            NULL DEFAULT 0,
    final_tc_apply_date          NVARCHAR(32)   NULL,
    final_tc_received_date       NVARCHAR(32)   NULL,
    tc_number                    NVARCHAR(128)  NULL,

    -- Audit Metadata
    last_updated_date            NVARCHAR(64)   NULL,
    updated_by                   NVARCHAR(128)  NULL,
    created_at                   DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
    updated_at                   DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),

    CONSTRAINT UQ_proforma_invoices_pi_number UNIQUE (pi_number)
  );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_pi_buyer' AND object_id = OBJECT_ID(N'dbo.proforma_invoices'))
  CREATE INDEX IX_pi_buyer ON dbo.proforma_invoices (buyer);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_pi_customer' AND object_id = OBJECT_ID(N'dbo.proforma_invoices'))
  CREATE INDEX IX_pi_customer ON dbo.proforma_invoices (customer);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_pi_tc_status' AND object_id = OBJECT_ID(N'dbo.proforma_invoices'))
  CREATE INDEX IX_pi_tc_status ON dbo.proforma_invoices (tc_status);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_pi_order_date' AND object_id = OBJECT_ID(N'dbo.proforma_invoices'))
  CREATE INDEX IX_pi_order_date ON dbo.proforma_invoices (order_date);
GO

-- 2. PI Product Line Items
IF OBJECT_ID(N'dbo.pi_product_items', N'U') IS NULL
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
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_pi_product_items_pi_id' AND object_id = OBJECT_ID(N'dbo.pi_product_items'))
  CREATE INDEX IX_pi_product_items_pi_id ON dbo.pi_product_items (pi_id);
GO

-- 3. PI Field Change History (Audit Trail)
IF OBJECT_ID(N'dbo.pi_change_history', N'U') IS NULL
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
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_pi_change_history_pi_id' AND object_id = OBJECT_ID(N'dbo.pi_change_history'))
  CREATE INDEX IX_pi_change_history_pi_id ON dbo.pi_change_history (pi_id);
GO

-- 4. Mass Balance Purchase TC Batches
IF OBJECT_ID(N'dbo.mass_balance_purchases', N'U') IS NULL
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
END
GO

-- Ensure columns exist on already-created databases
IF COL_LENGTH(N'dbo.mass_balance_purchases', N'supplier_name') IS NULL
  ALTER TABLE dbo.mass_balance_purchases ADD [supplier_name] NVARCHAR(255) NULL;
GO
IF COL_LENGTH(N'dbo.mass_balance_purchases', N'shipment_date') IS NULL
  ALTER TABLE dbo.mass_balance_purchases ADD [shipment_date] NVARCHAR(32) NULL;
GO

-- 5. Mass Balance Consumption & Outward Ledger
IF OBJECT_ID(N'dbo.mass_balance_ledger', N'U') IS NULL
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
END
GO

IF COL_LENGTH(N'dbo.mass_balance_ledger', N'sold_standard') IS NULL
  ALTER TABLE dbo.mass_balance_ledger ADD [sold_standard] NVARCHAR(16) NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_mb_ledger_purchase_tc' AND object_id = OBJECT_ID(N'dbo.mass_balance_ledger'))
  CREATE INDEX IX_mb_ledger_purchase_tc ON dbo.mass_balance_ledger (purchase_tc);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_mb_ledger_sold_tc' AND object_id = OBJECT_ID(N'dbo.mass_balance_ledger'))
  CREATE INDEX IX_mb_ledger_sold_tc ON dbo.mass_balance_ledger (sold_tc);
GO

-- 6. Application Settings & Metadata (Excel file info, loss rate, SLA targets, etc.)
IF OBJECT_ID(N'dbo.app_settings', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.app_settings (
    setting_key   NVARCHAR(128) NOT NULL PRIMARY KEY,
    setting_value NVARCHAR(MAX) NOT NULL,
    updated_at    DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
  );
END
GO
