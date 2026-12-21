-- ============================================================================
-- Sample Delivery Module — SQL Server Schema Script
-- Database: Same SQL Server database already used by this application.
-- Safety: Creates ONLY new tables prefixed with "Sample_".
--         Does NOT alter, drop, or touch any existing TC tables or data.
-- Idempotent: Safe to run multiple times in SQL Server Management Studio (SSMS).
-- ============================================================================

-- 1. Sample_Customers
IF OBJECT_ID(N'dbo.Sample_Customers', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Sample_Customers (
        id              NVARCHAR(64)  NOT NULL PRIMARY KEY,
        company         NVARCHAR(200) NOT NULL,
        contact_person  NVARCHAR(150) NOT NULL CONSTRAINT DF_Sample_Customers_Contact DEFAULT N'',
        designation     NVARCHAR(150) NOT NULL CONSTRAINT DF_Sample_Customers_Designation DEFAULT N'',
        address         NVARCHAR(600) NOT NULL CONSTRAINT DF_Sample_Customers_Address DEFAULT N'',
        country         NVARCHAR(100) NOT NULL CONSTRAINT DF_Sample_Customers_Country DEFAULT N'',
        email           NVARCHAR(200) NOT NULL CONSTRAINT DF_Sample_Customers_Email DEFAULT N'',
        phone           NVARCHAR(60)  NOT NULL CONSTRAINT DF_Sample_Customers_Phone DEFAULT N'',
        mobile          NVARCHAR(60)  NOT NULL CONSTRAINT DF_Sample_Customers_Mobile DEFAULT N'',
        created_by      NVARCHAR(128) NULL,
        created_at      DATETIME2     NOT NULL CONSTRAINT DF_Sample_Customers_CreatedAt DEFAULT SYSUTCDATETIME(),
        updated_at      DATETIME2     NOT NULL CONSTRAINT DF_Sample_Customers_UpdatedAt DEFAULT SYSUTCDATETIME()
    );

    CREATE INDEX IX_Sample_Customers_Company ON dbo.Sample_Customers (company);
    CREATE INDEX IX_Sample_Customers_Country ON dbo.Sample_Customers (country);
END;
GO

-- 2. Sample_Invoices (for Step 2: Sample Invoice & Register)
IF OBJECT_ID(N'dbo.Sample_Invoices', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Sample_Invoices (
        id                      NVARCHAR(64)   NOT NULL PRIMARY KEY,
        invoice_no              NVARCHAR(64)   NOT NULL,
        invoice_seq             INT            NULL,
        invoice_date            DATE           NOT NULL,
        customer_id             NVARCHAR(64)   NOT NULL,
        customer_company        NVARCHAR(200)  NOT NULL,
        customer_contact        NVARCHAR(150)  NOT NULL CONSTRAINT DF_Sample_Invoices_Contact DEFAULT N'',
        customer_address        NVARCHAR(600)  NOT NULL CONSTRAINT DF_Sample_Invoices_Address DEFAULT N'',
        customer_country        NVARCHAR(100)  NOT NULL CONSTRAINT DF_Sample_Invoices_Country DEFAULT N'',
        courier_name            NVARCHAR(150)  NOT NULL CONSTRAINT DF_Sample_Invoices_Courier DEFAULT N'',
        awb_number              NVARCHAR(100)  NOT NULL CONSTRAINT DF_Sample_Invoices_Awb DEFAULT N'',
        expected_delivery_date  DATE           NULL,
        actual_delivery_date    DATE           NULL,
        currency                NVARCHAR(10)   NOT NULL CONSTRAINT DF_Sample_Invoices_Currency DEFAULT N'USD',
        total_qty               DECIMAL(18,3)  NOT NULL CONSTRAINT DF_Sample_Invoices_TotalQty DEFAULT 0,
        total_boxes             INT            NOT NULL CONSTRAINT DF_Sample_Invoices_TotalBoxes DEFAULT 0,
        total_kg                DECIMAL(18,3)  NOT NULL CONSTRAINT DF_Sample_Invoices_TotalKg DEFAULT 0,
        grand_total             DECIMAL(18,2)  NOT NULL CONSTRAINT DF_Sample_Invoices_GrandTotal DEFAULT 0,
        status                  NVARCHAR(40)   NOT NULL CONSTRAINT DF_Sample_Invoices_Status DEFAULT N'Pending',
        remarks                 NVARCHAR(1000) NOT NULL CONSTRAINT DF_Sample_Invoices_Remarks DEFAULT N'',
        created_by              NVARCHAR(128)  NULL,
        created_at              DATETIME2      NOT NULL CONSTRAINT DF_Sample_Invoices_CreatedAt DEFAULT SYSUTCDATETIME(),
        updated_at              DATETIME2      NOT NULL CONSTRAINT DF_Sample_Invoices_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_Sample_Invoices_InvoiceNo UNIQUE (invoice_no),
        CONSTRAINT FK_Sample_Invoices_Customer FOREIGN KEY (customer_id)
            REFERENCES dbo.Sample_Customers (id)
    );

    CREATE INDEX IX_Sample_Invoices_Date     ON dbo.Sample_Invoices (invoice_date DESC);
    CREATE INDEX IX_Sample_Invoices_Customer ON dbo.Sample_Invoices (customer_id);
    CREATE INDEX IX_Sample_Invoices_Courier  ON dbo.Sample_Invoices (courier_name);
    CREATE INDEX IX_Sample_Invoices_Status   ON dbo.Sample_Invoices (status);
END;
GO

-- 3. Sample_InvoiceItems (line items for each Sample Invoice)
IF OBJECT_ID(N'dbo.Sample_InvoiceItems', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Sample_InvoiceItems (
        id          NVARCHAR(64)  NOT NULL PRIMARY KEY,
        invoice_id  NVARCHAR(64)  NOT NULL,
        line_no     INT           NOT NULL,
        description NVARCHAR(400) NOT NULL,
        qty         DECIMAL(18,3) NOT NULL CONSTRAINT DF_Sample_InvoiceItems_Qty DEFAULT 0,
        unit        NVARCHAR(40)  NOT NULL CONSTRAINT DF_Sample_InvoiceItems_Unit DEFAULT N'PCS',
        boxes       INT           NOT NULL CONSTRAINT DF_Sample_InvoiceItems_Boxes DEFAULT 0,
        kg          DECIMAL(18,3) NOT NULL CONSTRAINT DF_Sample_InvoiceItems_Kg DEFAULT 0,
        unit_price  DECIMAL(18,4) NOT NULL CONSTRAINT DF_Sample_InvoiceItems_UnitPrice DEFAULT 0,
        line_total  DECIMAL(18,2) NOT NULL CONSTRAINT DF_Sample_InvoiceItems_LineTotal DEFAULT 0,
        CONSTRAINT FK_Sample_InvoiceItems_Invoice FOREIGN KEY (invoice_id)
            REFERENCES dbo.Sample_Invoices (id) ON DELETE CASCADE
    );

    CREATE INDEX IX_Sample_InvoiceItems_InvoiceId ON dbo.Sample_InvoiceItems (invoice_id, line_no);
END;
GO

-- 4. Sample_Settings (auto invoice sequence starting at 66)
IF OBJECT_ID(N'dbo.Sample_Settings', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Sample_Settings (
        setting_key   NVARCHAR(100) NOT NULL PRIMARY KEY,
        setting_value NVARCHAR(500) NOT NULL,
        updated_at    DATETIME2     NOT NULL CONSTRAINT DF_Sample_Settings_UpdatedAt DEFAULT SYSUTCDATETIME()
    );
END;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Sample_Settings WHERE setting_key = N'next_invoice_no')
BEGIN
    INSERT INTO dbo.Sample_Settings (setting_key, setting_value)
    VALUES (N'next_invoice_no', N'66');
END;
GO
