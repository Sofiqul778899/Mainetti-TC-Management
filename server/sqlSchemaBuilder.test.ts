import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidSqlIdentifier,
  escapeSqlBracket,
  buildCreateDatabaseSql,
  getSchemaDdlStatements,
} from './sqlSchemaBuilder';

test('validates SQL database identifiers safely', () => {
  assert.equal(isValidSqlIdentifier('mainetti_tc_db'), true);
  assert.equal(isValidSqlIdentifier('TC.DB-2026'), true);
  assert.equal(isValidSqlIdentifier(''), false);
  assert.equal(isValidSqlIdentifier('db; DROP TABLE users;--'), false);
  assert.equal(escapeSqlBracket('mainetti_tc_db'), '[mainetti_tc_db]');
});

test('buildCreateDatabaseSql generates idempotent CREATE DATABASE statement', () => {
  const sql = buildCreateDatabaseSql('mainetti_tc_db');
  assert.match(sql, /IF DB_ID\(N'mainetti_tc_db'\) IS NULL/);
  assert.match(sql, /CREATE DATABASE \[mainetti_tc_db\]/);
  assert.throws(() => buildCreateDatabaseSql('bad;name'));
});

test('getSchemaDdlStatements includes all core tables, indexes, and column auto-migrations', () => {
  const statements = getSchemaDdlStatements();
  const joined = statements.join('\n');

  for (const table of [
    'dbo.proforma_invoices',
    'dbo.pi_product_items',
    'dbo.pi_change_history',
    'dbo.mass_balance_purchases',
    'dbo.mass_balance_ledger',
    'dbo.app_settings',
    'dbo.app_users',
  ]) {
    assert.ok(joined.includes(table), `Missing table DDL for ${table}`);
  }

  for (const col of [
    'last_challan_number',
    'final_tc_received_date',
    'all_challan_numbers_json',
    'buyer',
    'shipment_date',
    'setting_value',
    'password_hash',
  ]) {
    assert.ok(
      joined.includes(`COL_LENGTH(`) && joined.includes(`N'${col}'`),
      `Missing idempotent column migration for ${col}`
    );
  }
});
