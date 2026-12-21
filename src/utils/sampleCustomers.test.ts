import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { SampleCustomer } from '../types/sampleDelivery.ts';
import {
  applySampleCustomerImportLocal,
  filterAndSortSampleCustomers,
  getUniqueSampleCountries,
  hasDuplicateCompanyName,
  mapSpreadsheetRowToCustomerInput,
  normalizeSampleCustomerInput,
  parseSampleCustomerImportRows,
  validateSampleCustomerInput,
} from './sampleCustomers.ts';

const FIXTURES: SampleCustomer[] = [
  {
    id: 'sc-1',
    company: 'Zara Apparel Sourcing',
    contactPerson: 'Elena Gomez',
    designation: 'Merchandiser',
    address: 'Av. de la Diputación\nArteixo',
    country: 'Spain',
    email: 'elena@zara.example',
    phone: '+34 981 000 111',
    mobile: '+34 600 111 222',
  },
  {
    id: 'sc-2',
    company: 'Alpha Knitwear Ltd.',
    contactPerson: 'Tariq Hasan',
    designation: 'Sample Manager',
    address: 'Gazipur, Dhaka',
    country: 'Bangladesh',
    email: 'tariq@alpha.example',
    phone: '+880 2 9999',
    mobile: '+880 1700 000000',
  },
  {
    id: 'sc-3',
    company: 'Beta Fabrics',
    contactPerson: 'Nadia Rahman',
    designation: 'Coordinator',
    address: 'Savar, Dhaka',
    country: 'Bangladesh',
    email: '',
    phone: '',
    mobile: '+880 1800 111222',
  },
];

describe('sampleCustomers helpers', () => {
  it('validates required company name and email format', () => {
    const missingCompany = validateSampleCustomerInput({ company: '   ' });
    assert.equal(missingCompany.ok, false);
    if (!missingCompany.ok) {
      assert.ok(missingCompany.fieldErrors.company);
    }

    const badEmail = validateSampleCustomerInput({
      company: 'Acme Ltd',
      email: 'not-an-email',
    });
    assert.equal(badEmail.ok, false);
    if (!badEmail.ok) {
      assert.ok(badEmail.fieldErrors.email);
    }

    const valid = validateSampleCustomerInput({
      company: '  Acme   Ltd  ',
      contactPerson: '  John  Doe ',
      designation: 'Buyer',
      address: '  Line 1 \n\n Line 2  ',
      country: 'UK',
      email: 'john@acme.example',
      phone: '123',
      mobile: '456',
    });
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.equal(valid.value.company, 'Acme Ltd');
      assert.equal(valid.value.contactPerson, 'John Doe');
      assert.equal(valid.value.address, 'Line 1\nLine 2');
    }
  });

  it('normalizes whitespace without losing multiline address', () => {
    const normalized = normalizeSampleCustomerInput({
      company: ' Mainetti   Sample ',
      address: ' Plot 12\r\n Dhaka 1200 ',
    });
    assert.equal(normalized.company, 'Mainetti Sample');
    assert.equal(normalized.address, 'Plot 12\nDhaka 1200');
  });

  it('extracts sorted unique countries', () => {
    assert.deepEqual(getUniqueSampleCountries(FIXTURES), ['Bangladesh', 'Spain']);
  });

  it('filters by search query and country and sorts ascending/descending', () => {
    const bdOnly = filterAndSortSampleCustomers(FIXTURES, {
      country: 'Bangladesh',
      sortKey: 'company',
      sortAsc: true,
    });
    assert.deepEqual(
      bdOnly.map((c) => c.id),
      ['sc-2', 'sc-3']
    );

    const byContact = filterAndSortSampleCustomers(FIXTURES, {
      searchQuery: 'elena',
      sortKey: 'company',
      sortAsc: true,
    });
    assert.deepEqual(
      byContact.map((c) => c.id),
      ['sc-1']
    );

    const desc = filterAndSortSampleCustomers(FIXTURES, {
      sortKey: 'company',
      sortAsc: false,
    });
    assert.deepEqual(
      desc.map((c) => c.id),
      ['sc-1', 'sc-3', 'sc-2']
    );
  });

  it('detects duplicate company names case-insensitively while honoring excludeId', () => {
    assert.equal(hasDuplicateCompanyName(FIXTURES, 'alpha knitwear ltd.'), true);
    assert.equal(hasDuplicateCompanyName(FIXTURES, 'alpha knitwear ltd.', 'sc-2'), false);
    assert.equal(hasDuplicateCompanyName(FIXTURES, 'Brand New Co.'), false);
  });

  it('maps spreadsheet header aliases and numeric cells cleanly', () => {
    const mapped = mapSpreadsheetRowToCustomerInput({
      'Customer Name': 'Next Retail UK',
      Attn: 'Sarah Jones',
      'Job Title': 'Senior Buyer',
      'Delivery Address': 'Leicester LE19',
      Destination: 'United Kingdom',
      'E-mail': 'sarah@next.example',
      Tel: 44116222333,
      WhatsApp: 447700900123,
    });
    assert.equal(mapped.hasAnyData, true);
    assert.equal(mapped.input.company, 'Next Retail UK');
    assert.equal(mapped.input.contactPerson, 'Sarah Jones');
    assert.equal(mapped.input.designation, 'Senior Buyer');
    assert.equal(mapped.input.address, 'Leicester LE19');
    assert.equal(mapped.input.country, 'United Kingdom');
    assert.equal(mapped.input.email, 'sarah@next.example');
    assert.equal(mapped.input.phone, '44116222333');
    assert.equal(mapped.input.mobile, '447700900123');
  });

  it('parses Excel/CSV rows into new, existing, file-duplicate, blank, and invalid buckets', () => {
    const summary = parseSampleCustomerImportRows(
      [
        { Company: 'H&M Hennes', 'Contact Person': 'Lina', Country: 'Sweden', Email: 'lina@hm.example' },
        { Company: '   ', Contact: '' }, // blank row
        { Company: 'alpha knitwear ltd.', Contact: 'Updated Tariq', Country: 'Bangladesh' }, // matches sc-2
        { Company: 'H&M Hennes', Country: 'Sweden' }, // duplicate in file
        { Company: 'Bad Email Corp', Email: 'invalid-email' }, // invalid email
      ],
      FIXTURES
    );

    assert.equal(summary.blankRowCount, 1);
    assert.equal(summary.newRows.length, 1);
    assert.equal(summary.newRows[0].input.company, 'H&M Hennes');
    assert.equal(summary.existingRows.length, 1);
    assert.equal(summary.existingRows[0].existingCustomerId, 'sc-2');
    assert.equal(summary.duplicateInFileCount, 1);
    assert.equal(summary.invalidRows.length, 1);
    assert.equal(summary.invalidRows[0].rowNumber, 6);
  });

  it('merges imported customers in both skip and update modes locally', () => {
    let seq = 100;
    const nextId = () => `sc_${++seq}`;

    const inputs = [
      {
        company: 'H&M Hennes',
        contactPerson: 'Lina',
        designation: 'Buyer',
        address: 'Stockholm',
        country: 'Sweden',
        email: 'lina@hm.example',
        phone: '',
        mobile: '',
      },
      {
        company: 'Beta Fabrics',
        contactPerson: 'Nadia Updated',
        designation: 'Head of Merchandising',
        address: 'Dhaka',
        country: 'Bangladesh',
        email: 'nadia@beta.example',
        phone: '',
        mobile: '+880 1800 999888',
      },
    ];

    const skippedRes = applySampleCustomerImportLocal(FIXTURES, inputs, 'skip', 'Admin', nextId);
    assert.equal(skippedRes.createdCount, 1);
    assert.equal(skippedRes.updatedCount, 0);
    assert.equal(skippedRes.skippedCount, 1);
    assert.equal(skippedRes.customers.length, 4);
    assert.equal(skippedRes.customers.find((c) => c.id === 'sc-3')?.contactPerson, 'Nadia Rahman');

    const updatedRes = applySampleCustomerImportLocal(FIXTURES, inputs, 'update', 'Admin', nextId);
    assert.equal(updatedRes.createdCount, 1);
    assert.equal(updatedRes.updatedCount, 1);
    assert.equal(updatedRes.skippedCount, 0);
    assert.equal(updatedRes.customers.length, 4);
    assert.equal(updatedRes.customers.find((c) => c.id === 'sc-3')?.contactPerson, 'Nadia Updated');
    assert.equal(updatedRes.customers.find((c) => c.id === 'sc-3')?.email, 'nadia@beta.example');
  });
});
