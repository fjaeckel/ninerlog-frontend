/**
 * The screens the harness knows how to reach.
 *
 * A target is `{ name, path }` plus, optionally:
 *   act(page)  an interaction to run before the shot (open a modal, switch tab)
 *   empty      serve empty collections, to capture the empty state
 *   fail       serve 500s for the page's own list, to capture the error state
 *   anonymous  do not seed a session — for the public/auth routes
 *   user       fields merged over the fixture user, in the session and /users/me
 *   viewport   a desktop viewport other than the default 1440×1100
 *   routes     `{ path: body }` served in place of the default fixtures
 *   respond(method, path, searchParams, state)  a { status, body } answer
 *              overriding the fixtures, or undefined to fall through to them;
 *              `state` lives for one shot
 *
 * Add a target whenever you add a screen.
 */
import { analytics, contacts, currency, flightRevisions, flights, legalOverviewPublished, legalStatusFirst, legalStatusUpdate, licenses, logbookMode, logbookModeOff, logbookModeOffRequired } from './fixtures.mjs';

const signInfo = {
  status: 'pending', flightDate: '2026-08-12', aircraftReg: 'D-EABC', aircraftType: 'C172',
  route: 'EDDF - EDDH', totalTime: 95, dualTime: 95, instructorName: null, expiresAt: '2026-08-19T00:00:00Z',
  fieldsHash: 'f00d',
};

const duplicateContacts = [
  contacts[0],
  { ...contacts[1], id: 'p3', name: 'Hans Meier', email: 'hans@example.com' },
  { ...contacts[1], id: 'p4', name: 'Meier' },
  contacts[1],
];

const mergePreview = (method, path) => (method === 'POST' && path.endsWith('/merge') ? {
  status: 200,
  body: {
    contact: duplicateContacts[1], contactsMerged: 1, crewEntriesUpdated: 11, picNamesUpdated: 4,
    instructorNamesUpdated: 3, flightsUpdated: 12, signedFlightsSkipped: 2, dryRun: true,
  },
} : undefined);

async function selectDuplicates(page) {
  await page.getByRole('button', { name: /^(merge|zusammenführen)$/i }).click();
  await page.getByRole('checkbox', { name: /hans meier/i }).check();
  await page.getByRole('checkbox', { name: /(select meier|^meier auswählen)/i }).check();
}

async function signAndSubmit(page) {
  await page.locator('#signerName').fill('Jean Batten');
  const box = await page.locator('canvas').boundingBox();
  await page.mouse.move(box.x + 30, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 30, { steps: 8 });
  await page.mouse.move(box.x + 220, box.y + box.height - 30, { steps: 8 });
  await page.mouse.up();
  await page.locator('form button[type="submit"]').click();
  await page.waitForTimeout(600);
}

const editFlight = async (page) => {
  await page.getByRole('button', { name: /edit flight|flug .*bearbeiten/i }).first().click();
  await page.waitForTimeout(600);
};

async function openRestoreTab(page) {
  await page.getByRole('tab', { name: /^(restore json backup|json-sicherung wiederherstellen)$/i }).click();
  await page.waitForTimeout(300);
}

async function uploadBackup(page) {
  await page.locator('input[type="file"]').setInputFiles({
    name: 'ninerlog_backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'NinerLog JSON Backup', version: '1.0', flights: [] })),
  });
  await page.waitForTimeout(800);
}

const RESTORE_NOT_EMPTY = {
  status: 409,
  body: { error: 'The account already holds data; restore into an empty account or use mode=replace', code: 'account_not_empty' },
};
const RESTORE_ATTACHMENTS = {
  status: 409,
  body: {
    error: 'Replacing would delete document files or signed flights that a backup does not carry',
    code: 'replace_would_drop_attachments',
  },
};
const RESTORE_SUCCESS = {
  status: 200,
  body: {
    aircraftImported: 3, aircraftSkipped: 0, licensesImported: 2, classRatingsImported: 4,
    credentialsImported: 2, flightsImported: 214, crewMembersImported: 31, contactsImported: 12,
    flightRevisionsImported: 37, logbookCertificationsImported: 5,
    contactsSkipped: 0, contactsCreated: 3, customCurrencyRulesImported: 2, customReportsImported: 2,
    notificationPreferencesImported: true, flightBaselineImported: true, mode: 'restore',
    warnings: [
      { section: 'customCurrencyRules', index: 1, message: 'restored paused - the definition no longer passes validation' },
      { section: 'customReports', index: 0, message: 'licence scope dropped - the backup does not carry that licence' },
    ],
  },
};

const ROSTER_CSV_COLUMNS = [
  'Date', 'Reg', 'Type', 'From', 'To', 'Out', 'In', 'Class', 'Complex', 'High Performance', 'Multi-Pilot Aircraft',
];

const ROSTER_UPLOAD = {
  status: 200,
  body: {
    uploadToken: 'imp_roster',
    fileName: 'roster.csv',
    format: 'CSV',
    columns: ROSTER_CSV_COLUMNS,
    totalRows: 1,
    previewRows: [],
    suggestedMappings: [
      { sourceColumn: 'Date', targetField: 'date', durationFormat: 'auto' },
      { sourceColumn: 'Reg', targetField: 'aircraftReg', durationFormat: 'auto' },
      { sourceColumn: 'Type', targetField: 'aircraftType', durationFormat: 'auto' },
      { sourceColumn: 'From', targetField: 'departureIcao', durationFormat: 'auto' },
      { sourceColumn: 'To', targetField: 'arrivalIcao', durationFormat: 'auto' },
      { sourceColumn: 'Out', targetField: 'offBlockTime', durationFormat: 'auto' },
      { sourceColumn: 'In', targetField: 'onBlockTime', durationFormat: 'auto' },
      { sourceColumn: 'High Performance', targetField: 'aircraftIsHighPerformance', durationFormat: 'auto' },
      { sourceColumn: 'Multi-Pilot Aircraft', targetField: 'aircraftIsMultiPilot', durationFormat: 'auto' },
    ],
  },
};

const HOBBS_UPLOAD = {
  status: 200,
  body: {
    ...ROSTER_UPLOAD.body,
    uploadToken: 'imp_hobbs',
    columns: [...ROSTER_CSV_COLUMNS, 'Hobbs Out', 'Hobbs In', 'Total'],
    suggestedMappings: [
      ...ROSTER_UPLOAD.body.suggestedMappings,
      { sourceColumn: 'Hobbs Out', targetField: 'hobbsStart', durationFormat: 'auto' },
      { sourceColumn: 'Hobbs In', targetField: 'hobbsEnd', durationFormat: 'auto' },
      { sourceColumn: 'Total', targetField: 'totalTime', durationFormat: 'auto' },
    ],
  },
};

function uploadResponder(response) {
  return (method, path) => (method === 'POST' && path === '/imports/upload' ? response : undefined);
}

async function uploadRoster(page) {
  await page.locator('input[type="file"]').setInputFiles({
    name: 'roster.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(`${ROSTER_CSV_COLUMNS.join(';')}\n2026-12-08;F-HBXA;B737;LFPG;EGLL;08:00;09:30;B737;yes;yes;yes\n`),
  });
  await page.waitForTimeout(800);
}

const LARGE_PREVIEW = (() => {
  const flights = Array.from({ length: 240 }, (_, i) => {
    const rowIndex = i + 1;
    const flight = {
      date: `2026-0${1 + (i % 9)}-${String(1 + (i % 28)).padStart(2, '0')}`,
      aircraftReg: i % 3 ? 'F-HBXA' : 'D-EABC', aircraftType: 'B737',
      departureIcao: 'LFPG', arrivalIcao: 'EGLL', totalTime: 60 + (i % 50),
    };
    if (rowIndex === 12) {
      return { rowIndex, status: 'valid', flight: { date: flight.date, aircraftType: 'A320', isSimulator: true, fstdType: 'FFS A320', simulatedFlightTime: 240 } };
    }
    if (rowIndex > 60 && rowIndex % 31 === 0) {
      return {
        rowIndex, status: 'error', flight: { ...flight, date: null, arrivalIcao: '' },
        errors: [{ field: 'date', message: "Invalid date '31.02.26'" }, { field: 'arrivalIcao', message: 'Arrival ICAO is required' }],
      };
    }
    return { rowIndex, status: rowIndex % 40 === 0 ? 'duplicate' : 'valid', flight };
  });
  const count = (status) => flights.filter((f) => f.status === status).length;
  return {
    uploadToken: 'imp_roster', totalRows: flights.length, flights,
    validCount: count('valid'), duplicateCount: count('duplicate'), errorCount: count('error'),
  };
})();

const importPreviewTarget = (name, after) => ({
  name,
  path: '/import',
  respond: (method, path) => {
    if (method === 'POST' && path === '/imports/preview') return { status: 200, body: LARGE_PREVIEW };
    return uploadResponder(ROSTER_UPLOAD)(method, path);
  },
  act: async (page) => {
    await uploadRoster(page);
    await page.getByRole('button', { name: /validate|prüfen/i }).click();
    await page.waitForTimeout(500);
    await after?.(page);
  },
});

/** Answers the JSON restore endpoint per `mode`. */
function restoreResponder(byMode) {
  return (method, path, params) => {
    if (method !== 'POST' || path !== '/users/me/data') return undefined;
    return byMode[params.get('mode') ?? 'restore'];
  };
}

/** f2 unsigned, flown with an instructor; `declared` logs it as PIC as well. */
const picWhileDualFlight = (declared) => {
  const base = flights.find((f) => f.id === 'f2');
  return {
    ...base,
    id: 'f9',
    signatureId: null,
    isIpc: false,
    isFlightReview: true,
    isPic: declared,
    isDual: true,
    picTime: declared ? base.totalTime : 0,
    dualTime: base.totalTime,
    picName: 'Jacqueline Cochran',
    crewMembers: [{ ...base.crewMembers[0], flightId: 'f9' }],
  };
};

export const TARGETS = [
  ...['block', 'hobbs', 'manual'].flatMap((method) => ['source', 'pilot', 'instrument'].map((view) => ({
    name: `flight-time-${method}-${view}`,
    path: '/flights',
    user: { defaultFlightTimeMethod: method, timeDisplayFormat: 'decimal', decimalSeparator: 'dot' },
    act: async (page) => {
      await page.getByRole('button', { name: /log flight|flug eintragen/i }).first().click();
      if (method === 'block') await page.getByRole('button', { name: /hobbs, entered total|hobbs, erfasste gesamtzeit/i }).click();
      if (method === 'manual') await page.locator('#manualTotalTime').fill('1.5');
      if (method === 'hobbs') {
        await page.locator('#hobbsStart').fill('1523.4');
        await page.locator('#hobbsEnd').fill('1524.7');
      }
      if (view === 'pilot') {
        await page.locator('#picTime').fill('1.1');
        await page.locator('#dualTime').fill('1.5');
        await page.locator('#picTime').scrollIntoViewIfNeeded();
      } else if (view === 'instrument') {
        await page.getByRole('button', { name: /Instrument.*IFR/i }).click();
        await page.locator('#simulatedInstrumentTime').fill('30');
        await page.locator('#actualInstrumentTime').scrollIntoViewIfNeeded();
      }
      await page.locator('#flightTimeMethod').focus();
      if (view !== 'source') await page.locator(view === 'pilot' ? '#picTime' : '#actualInstrumentTime').evaluate((element, section) => element.closest(section === 'pilot' ? 'fieldset' : '.grid').scrollIntoView({ block: 'center' }), view);
    },
  }))),

  { name: 'dashboard', path: '/dashboard' },
  { name: 'flights', path: '/flights' },
  {
    name: 'flights-custom-columns',
    path: '/flights',
    user: {
      flightListColumnMode: 'custom',
      flightListColumns: ['function', 'landings', 'picName', 'crew'],
    },
  },
  { name: 'flights-narrow', path: '/flights', viewport: { width: 1024, height: 900 } },
  {
    name: 'flights-row-hover',
    path: '/flights',
    act: async (page) => {
      await page.locator('tbody tr[class*="cursor-pointer"]').nth(1).hover();
      await page.waitForTimeout(300);
    },
  },
  {
    name: 'flights-custom-columns-ifr',
    path: '/flights',
    user: {
      flightListColumnMode: 'custom',
      flightListColumns: ['ifrTime', 'landings', 'approaches', 'approachTypes', 'holds', 'checks'],
    },
  },
  {
    name: 'flights-modal',
    path: '/flights',
    act: async (page) => {
      await page.getByRole('button', { name: /log flight|flug eintragen/i }).first().click();
      await page.waitForTimeout(600);
    },
  },
  {
    name: 'flights-modal-aircraft-picker',
    path: '/flights',
    act: async (page) => {
      await page.getByRole('button', { name: /log flight|flug eintragen/i }).first().click();
      await page.waitForTimeout(600);
      await page.locator('#aircraftReg').focus();
      await page.waitForTimeout(300);
    },
  },
  {
    name: 'flights-modal-airport-search',
    path: '/flights',
    act: async (page) => {
      await page.getByRole('button', { name: /log flight|flug eintragen/i }).first().click();
      await page.waitForTimeout(600);
      await page.locator('#departureIcao').fill('kon');
      await page.waitForTimeout(800);
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(200);
    },
  },
  {
    name: 'flights-modal-airport-picked',
    path: '/flights',
    act: async (page) => {
      await page.getByRole('button', { name: /log flight|flug eintragen/i }).first().click();
      await page.waitForTimeout(600);
      await page.locator('#departureIcao').fill('kon');
      await page.waitForTimeout(800);
      await page.getByRole('listbox', { name: /airport suggestions|flugplatzvorschläge/i }).getByRole('option').first().click();
      await page.waitForTimeout(200);
    },
  },
  {
    name: 'flights-modal-takeoffs-mismatch',
    path: '/flights',
    act: async (page) => {
      await page.getByRole('button', { name: /log flight|flug eintragen/i }).first().click();
      await page.waitForTimeout(600);
      await page.locator('#landings').fill('3');
      await page.locator('#takeoffsDay').fill('1');
      await page.locator('#takeoffsDay').scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
    },
  },
  {
    name: 'flights-modal-instrument',
    path: '/flights',
    act: async (page) => {
      await page.getByRole('button', { name: /log flight|flug eintragen/i }).first().click();
      await page.waitForTimeout(600);
      await page.locator('#offBlockTime').fill('08:05');
      await page.locator('#onBlockTime').fill('09:30');
      await page.getByRole('button', { name: /instrument \/ ifr/i }).click();
      await page.getByRole('button', { name: /training & currency|ausbildung & recency/i }).click();
      await page.locator('#ifrTime').evaluate((el) => {
        const panel = el.closest('.overflow-y-auto');
        panel.scrollTop += el.getBoundingClientRect().top - panel.getBoundingClientRect().top - 120;
      });
      await page.waitForTimeout(300);
    },
  },
  {
    name: 'flights-save-report',
    path: '/flights?q=night%3E0&aircraftReg=D-EABC&function=pic&startDate=2026-01-01&endDate=2026-08-16',
    act: async (page) => {
      await page.getByRole('button', { name: /save as report|als bericht speichern/i }).first().click();
      await page.waitForTimeout(1200);
    },
  },
  {
    name: 'flights-modal-simulator',
    path: '/flights',
    act: async (page) => {
      await page.getByRole('button', { name: /log flight|flug eintragen/i }).first().click();
      await page.waitForTimeout(600);
      await page.getByRole('radio', { name: /simulator/i }).click();
      await page.waitForTimeout(300);
    },
  },
  {
    name: 'flights-modal-decimal', path: '/flights',
    user: { defaultFlightTimeMethod: 'manual', timeDisplayFormat: 'decimal', decimalSeparator: 'dot' },
    act: async (page) => {
      await page.getByRole('button', { name: /log flight|flug eintragen/i }).first().click();
      await page.locator('#manualTotalTime').fill('1.5');
      await page.locator('#picTime').fill('1.1');
      await page.locator('#dualTime').fill('1.5');
      await page.getByRole('button', { name: /Instrument.*IFR/i }).click();
      await page.locator('#simulatedInstrumentTime').fill('30');
    },
  },
  {
    name: 'flights-modal-hobbs',
    path: '/flights',
    user: { defaultFlightTimeMethod: 'hobbs', decimalSeparator: 'dot' },
    act: async (page) => {
      await page.getByRole('button', { name: /log flight|flug eintragen/i }).first().click();
      await page.locator('#hobbsStart').fill('1523.4');
      await page.locator('#hobbsEnd').fill('1524.7');
    },
  },
  {
    name: 'flight-detail-hobbs',
    path: '/flights/f1',
    routes: { '/flights/f1': { ...flights[0], flightTimeMethod: 'hobbs', hobbsStartTenths: 15234, hobbsEndTenths: 15247, totalTime: 78, isPic: true, isDual: false, picTime: 78, soloTime: 78, crossCountryTime: 78 } },
    act: async (page) => { await page.getByText(/^(hobbs time|hobbs-zeit)$/i).waitFor(); },
  },
  {
    name: 'flight-detail-hobbs-missing',
    path: '/flights/f1',
    routes: { '/flights/f1': { ...flights[0], flightTimeMethod: 'hobbs', hobbsStartTenths: 15234, hobbsEndTenths: null, manualTotalTime: 78, totalTime: 78, isPic: true, isDual: false, picTime: 78, soloTime: 78, crossCountryTime: 78 } },
    act: async (page) => { await page.getByText(/^(hobbs time|hobbs-zeit)$/i).waitFor(); },
  },
  {
    name: 'flight-detail-entered',
    path: '/flights/f1',
    routes: { '/flights/f1': { ...flights[0], flightTimeMethod: 'manual', manualTotalTime: 90, totalTime: 90, isPic: false, isDual: true, picTime: 0, picTimeOverride: true, dualTime: 90, dualTimeOverride: true, soloTime: 0, crossCountryTime: 90 } },
    act: async (page) => { await page.getByText(/^(entered flight time|eingegebene flugzeit|flugzeit eingeben)$/i).waitFor(); },
  },
  { name: 'flight-detail', path: '/flights/f1' },
  {
    name: 'flight-detail-from-list',
    path: '/flights',
    act: async (page) => {
      const row = page.locator('tbody tr[class*="cursor-pointer"]').nth(1);
      if (await row.isVisible()) await row.click();
      else await page.locator('article[role="button"]').nth(1).click();
      await page.waitForTimeout(600);
    },
  },
  { name: 'flight-detail-local-ident', path: '/flights/f8' },
  {
    name: 'flights-modal-edit',
    path: '/flights/f1',
    act: async (page) => {
      await page.getByRole('button', { name: /edit flight|flug .*bearbeiten/i }).first().click();
      await page.waitForTimeout(600);
    },
  },
  {
    name: 'flights-modal-edit-training',
    path: '/flights/f1',
    act: async (page) => {
      await page.getByRole('button', { name: /edit flight|flug .*bearbeiten/i }).first().click();
      await page.waitForTimeout(600);
      await page.getByRole('button', { name: /training & currency|ausbildung & recency/i }).click();
      await page.locator('#multiPilotTime').scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
    },
  },
  {
    name: 'flights-modal-edit-crew',
    path: '/flights/f1',
    act: async (page) => {
      await page.getByRole('button', { name: /edit flight|flug .*bearbeiten/i }).first().click();
      await page.waitForTimeout(600);
      await page.getByRole('dialog').getByRole('combobox', { name: /role of amelia|rolle von amelia/i }).scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
    },
  },
  {
    name: 'flights-modal-edit-pic-dual',
    path: '/flights/f9',
    routes: { '/flights/f9': picWhileDualFlight(true) },
    act: async (page) => {
      await page.getByRole('button', { name: /edit flight|flug .*bearbeiten/i }).first().click();
      await page.waitForTimeout(600);
      await page.getByRole('dialog').locator('#instructorComments').scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
    },
  },
  {
    name: 'flights-modal-edit-dual-easa',
    path: '/flights/f9',
    routes: {
      '/flights/f9': picWhileDualFlight(false),
      '/licenses': licenses.filter((l) => l.regulatoryAuthority !== 'FAA'),
    },
    act: async (page) => {
      await page.getByRole('button', { name: /edit flight|flug .*bearbeiten/i }).first().click();
      await page.waitForTimeout(600);
      await page.getByRole('dialog').locator('#instructorComments').scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
    },
  },
  {
    name: 'flight-detail-history-system',
    path: '/flights/f1',
    act: async (page) => {
      await page.getByRole('button', { name: /show \d+ system changes?|\d+ systemänderungen? anzeigen/i }).click();
      await page.getByRole('heading', { name: /^(history|verlauf)$/i }).scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
    },
  },
  {
    name: 'flight-detail-history-system-only',
    path: '/flights/f1',
    routes: {
      '/flights/f1/revisions': flightRevisions.f1.filter((r) => r.source !== 'user_edit'),
    },
    act: async (page) => {
      await page.getByRole('heading', { name: /^(history|verlauf)$/i }).scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
    },
  },
  {
    name: 'flight-detail-history-mode-error',
    path: '/flights/f1',
    respond: (method, path) =>
      path === '/logbook/mode' ? { status: 500, body: { error: 'Internal server error' } } : undefined,
    act: async (page) => {
      await page.waitForTimeout(600);
      await page.getByRole('heading', { name: /^(history|verlauf)$/i }).scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
    },
  },
  {
    name: 'flights-modal-edit-correction',
    path: '/flights/f1',
    respond: (method, path) =>
      method === 'PUT' && path === '/flights/f1'
        ? {
            status: 422,
            body: { error: 'This edit is a correction and needs a reason', code: 'correction_reason_required' },
          }
        : undefined,
    act: async (page) => {
      await editFlight(page);
      await page.locator('#offBlockTime').fill('09:05');
      await page.locator('#onBlockTime').fill('10:50');
      await page.locator('form button[type="submit"]').click();
      await page.waitForTimeout(600);
      await page.locator('#correction-reason').fill('On-block time corrected from the tech log');
      await page.waitForTimeout(200);
    },
  },
  {
    name: 'flights-modal-edit-override',
    path: '/flights/f1',
    respond: (method, path) =>
      method === 'PUT' && path === '/flights/f1'
        ? {
            status: 422,
            body: {
              error: 'A manual override may only reduce an auto-calculated time',
              code: 'override_exceeds_calculated',
              details: [{ field: 'nightTime', message: 'Must not exceed the calculated 0 min' }],
            },
          }
        : undefined,
    act: async (page) => {
      await editFlight(page);
      await page.locator('#offBlockTime').fill('09:05');
      await page.locator('#onBlockTime').fill('10:50');
      await page.locator('form button[type="submit"]').click();
      await page.waitForTimeout(600);
      await page.locator('#nightTime').scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
    },
  },
  {
    name: 'flights-modal-edit-override-hidden',
    path: '/flights/f1',
    respond: (method, path) =>
      method === 'PUT' && path === '/flights/f1'
        ? {
            status: 422,
            body: {
              error: 'A manual override may only reduce an auto-calculated time',
              code: 'override_exceeds_calculated',
              details: [
                { field: 'nightTime', message: 'Must not exceed the calculated 0 min' },
                { field: 'landingsDay', message: 'Must not exceed the calculated 1' },
                { field: 'sicTime', message: 'Must not exceed the calculated 0 min' },
              ],
            },
          }
        : undefined,
    act: async (page) => {
      await editFlight(page);
      await page.locator('#offBlockTime').fill('09:05');
      await page.locator('#onBlockTime').fill('10:50');
      await page.locator('form button[type="submit"]').click();
      await page.waitForTimeout(600);
      await page.getByRole('dialog').getByRole('radiogroup').scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
    },
  },
  {
    name: 'flight-delete-strict',
    path: '/flights/f1',
    act: async (page) => {
      await page.getByRole('button', { name: /delete flight|flug .*löschen/i }).first().click();
      await page.waitForTimeout(400);
      await page.locator('#delete-reason').fill('Duplicate entry');
    },
  },
  {
    name: 'flight-delete-unknown-mode',
    path: '/flights/f1',
    respond: (method, path) =>
      method === 'GET' && path === '/logbook/mode' ? { status: 500, body: { error: 'Internal error' } } : undefined,
    act: async (page) => {
      await page.getByRole('button', { name: /delete flight|flug .*löschen/i }).first().click();
      await page.waitForTimeout(400);
    },
  },
  {
    name: 'flights-signed-delete-hint',
    path: '/flights',
    act: async (page) => {
      await page.getByRole('img', { name: /signed flights can't be deleted|unterschriebene flüge/i }).first().hover();
      await page.waitForTimeout(300);
    },
  },
  {
    name: 'flight-delete-error',
    path: '/flights/f1',
    respond: (method, path) =>
      method === 'DELETE' && path === '/flights/f1'
        ? { status: 409, body: { error: 'Flight is signed and cannot be deleted' } }
        : undefined,
    act: async (page) => {
      await page.getByRole('button', { name: /delete flight|flug .*löschen/i }).first().click();
      await page.waitForTimeout(400);
      await page.locator('#delete-reason').fill('Duplicate entry');
      await page.getByRole('dialog').getByRole('button', { name: /^(delete flight|flug löschen)$/i }).click();
      await page.waitForTimeout(500);
    },
  },
  {
    name: 'flight-detail-crew-correction',
    path: '/flights/f1',
    respond: (method, path) =>
      method === 'PUT' && path === '/flights/f1'
        ? {
            status: 422,
            body: { error: 'This edit is a correction and needs a reason', code: 'correction_reason_required' },
          }
        : undefined,
    act: async (page) => {
      await page.getByRole('button', { name: /change name of amelia|namen von amelia/i }).first().click();
      await page.waitForTimeout(200);
      await page.keyboard.press('Control+A');
      await page.keyboard.type('Amelia M. Earhart');
      await page.keyboard.press('Enter');
      await page.waitForTimeout(600);
    },
  },
  { name: 'flights-voided', path: '/flights/voided' },
  { name: 'flight-history-voided', path: '/flights/fv1/history' },
  { name: 'flight-detail-simulator', path: '/flights/f6' },
  { name: 'flight-detail-signed', path: '/flights/f2' },
  {
    name: 'flight-detail-crew-rename',
    path: '/flights/f1',
    act: async (page) => {
      await page.getByRole('button', { name: /change name of amelia|namen von amelia/i }).first().click();
      await page.waitForTimeout(300);
    },
  },
  { name: 'aircraft', path: '/aircraft' },
  {
    name: 'aircraft-modal',
    path: '/aircraft',
    act: async (page) => {
      await page.getByRole('button', { name: /add aircraft|luftfahrzeug hinzufügen/i }).first().click();
      await page.waitForTimeout(600);
    },
  },
  {
    name: 'aircraft-modal-ul',
    path: '/aircraft',
    act: async (page) => {
      await page.getByRole('button', { name: /add aircraft|luftfahrzeug hinzufügen/i }).first().click();
      await page.waitForTimeout(600);
      await page.locator('#aircraftClass').selectOption('ULTRALIGHT');
      await page.waitForTimeout(300);
    },
  },
  {
    name: 'aircraft-modal-ul-gyro',
    path: '/aircraft',
    act: async (page) => {
      await page.getByRole('button', { name: /add aircraft|luftfahrzeug hinzufügen/i }).first().click();
      await page.waitForTimeout(600);
      await page.locator('#aircraftClass').selectOption('ULTRALIGHT');
      await page.locator('#ulKind').selectOption('GYROPLANE');
      await page.waitForTimeout(300);
    },
  },
  {
    name: 'aircraft-modal-period',
    path: '/aircraft',
    act: async (page) => {
      await page.locator('.card', { hasText: 'Cessna 152' }).getByRole('button', { name: /^(edit|bearbeiten)$/i }).click();
      await page.waitForTimeout(600);
      await page.locator('#validFrom').scrollIntoViewIfNeeded();
    },
  },
  { name: 'licenses', path: '/licenses' },
  {
    name: 'licenses-ul-passenger-auth',
    path: '/licenses',
    respond: (_method, path) => (path === '/licenses/l4/privileges' ? { body: [] } : undefined),
    act: async (page) => {
      const row = page.getByTestId('ul-passenger-auth');
      await row.getByRole('button').first().click();
      await row.scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
    },
  },
  {
    name: 'licenses-modal-ul',
    path: '/licenses',
    act: async (page) => {
      await page.getByRole('button', { name: /add license|lizenz hinzufügen/i }).first().click();
      await page.waitForTimeout(600);
      await page.locator('#regulatoryAuthority').fill('EASA');
      await page.locator('#licenseType').fill('UL');
      await page.waitForTimeout(300);
    },
  },
  {
    name: 'licenses-rating-ul',
    path: '/licenses',
    act: async (page) => {
      await page.getByRole('button', { name: /add rating|berechtigung hinzufügen/i }).first().click();
      await page.waitForTimeout(300);
      await page.locator('select').first().selectOption('ULTRALIGHT');
      await page.waitForTimeout(300);
    },
  },
  {
    name: 'licenses-modal-country',
    path: '/licenses',
    act: async (page) => {
      await page.getByRole('button', { name: /add country to easa lapl|staat für easa lapl/i }).first().click();
      await page.waitForTimeout(600);
      await page.locator('#issuingCountry').selectOption('CH');
      await page.locator('#issuingCountry').scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
    },
  },
  {
    name: 'licenses-strict-notice',
    path: '/licenses',
    respond: (method, path, _params, state) => {
      if (method === 'PATCH' && path === '/licenses/l5') {
        state.saved = true;
        return { body: { ...licenses.find((l) => l.id === 'l5'), issuingCountry: 'CH' } };
      }
      if (path === '/logbook/mode') return { body: state.saved ? logbookMode : logbookModeOff };
      return undefined;
    },
    act: async (page) => {
      await page.getByRole('button', { name: /add country to easa lapl|staat für easa lapl/i }).first().click();
      await page.waitForTimeout(600);
      await page.locator('#issuingCountry').selectOption('CH');
      await page.locator('form button[type="submit"]').click();
      await page.waitForTimeout(1200);
    },
  },
  { name: 'credentials', path: '/credentials' },
  { name: 'currency', path: '/currency' },
  {
    name: 'currency-ul-auth-missing',
    path: '/currency',
    respond: (_method, path) => (path === '/currency' ? {
      body: {
        ...currency,
        passengerCurrency: currency.passengerCurrency.map((p) => (p.ulKind
          ? { ...p, dayStatus: 'unknown', messageKey: 'pax.ul_authorisation_missing' } : p)),
      },
    } : undefined),
    act: async (page) => {
      await page.getByTestId('pax-ul-authorisation').scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
    },
  },
  { name: 'currency-builder', path: '/currency/builder' },
  { name: 'people', path: '/people' },
  {
    name: 'people-duplicates',
    path: '/people',
    routes: {
      '/contacts': duplicateContacts,
      '/contacts/merge-suggestions': [
        { target: duplicateContacts[1], source: duplicateContacts[2], reason: 'partial_name' },
        { target: contacts[0], source: contacts[1], reason: 'similar_spelling' },
      ],
    },
    respond: mergePreview,
    act: async (page) => {
      await page.getByRole('button', { name: /find duplicates|duplikate suchen/i }).click();
      await page.waitForTimeout(700);
    },
  },
  { name: 'people-merge-select', path: '/people', routes: { '/contacts': duplicateContacts }, act: selectDuplicates },
  {
    name: 'people-merge',
    path: '/people',
    routes: { '/contacts': duplicateContacts },
    respond: mergePreview,
    act: async (page) => {
      await selectDuplicates(page);
      await page.getByRole('button', { name: /^(continue|weiter)$/i }).click();
      await page.waitForTimeout(500);
    },
  },
  { name: 'quicklog', path: '/quicklog' },
  { name: 'reports', path: '/reports' },
  {
    name: 'reports-home-airport',
    path: '/reports',
    routes: {
      '/reports/analytics': {
        ...analytics,
        records: {
          ...analytics.records,
          homeBase: 'EDMO',
          homeBaseName: 'Oberpfaffenhofen',
          homeBaseSource: 'setting',
          farthestAirport: analytics.byAirport.find((a) => a.icao === 'EDDH'),
          farthestAirportNm: 337,
        },
      },
    },
  },
  {
    name: 'reports-custom',
    path: '/reports#custom',
    act: async (page) => {
      await page.waitForTimeout(1500);
    },
  },
  {
    name: 'reports-custom-menu',
    path: '/reports#custom',
    act: async (page) => {
      await page.getByRole('button', { name: /actions for hours per month|aktionen für hours per month/i }).first().click();
      await page.waitForTimeout(300);
    },
  },
  {
    name: 'reports-custom-edit',
    path: '/reports#custom',
    act: async (page) => {
      await page.getByRole('button', { name: /actions for night time by aircraft|aktionen für night time by aircraft/i }).first().click();
      await page.getByRole('menuitem', { name: /^(edit|bearbeiten)$/i }).click();
      await page.waitForTimeout(1200);
    },
  },
  { name: 'map', path: '/map' },
  { name: 'export', path: '/export' },
  {
    name: 'export-weblogbook',
    path: '/export',
    act: async (page) => {
      await page.getByLabel(/^csv format$|^csv-format$/i).selectOption('weblogbook');
      await page.waitForTimeout(200);
    },
  },
  { name: 'import', path: '/import' },
  {
    name: 'import-mapping',
    path: '/import',
    respond: uploadResponder(ROSTER_UPLOAD),
    act: uploadRoster,
  },
  {
    name: 'import-mapping-advanced',
    path: '/import',
    respond: uploadResponder(HOBBS_UPLOAD),
    act: uploadRoster,
  },
  importPreviewTarget('import-preview-errors'),
  importPreviewTarget('import-preview-all', async (page) => {
    const all = page.getByRole('button', { name: /^(all|alle) \(/i });
    if (await all.count()) await all.click();
  }),
  { name: 'import-restore', path: '/import', act: openRestoreTab },
  {
    name: 'import-restore-not-empty',
    path: '/import',
    respond: restoreResponder({ restore: RESTORE_NOT_EMPTY }),
    act: async (page) => {
      await openRestoreTab(page);
      await uploadBackup(page);
    },
  },
  {
    name: 'import-restore-attachments',
    path: '/import',
    respond: restoreResponder({ restore: RESTORE_NOT_EMPTY, replace: RESTORE_ATTACHMENTS }),
    act: async (page) => {
      await openRestoreTab(page);
      await uploadBackup(page);
      await page.getByRole('button', { name: /^(replace everything|alles ersetzen)$/i }).click({ timeout: 2000 });
      await page.waitForTimeout(600);
    },
  },
  {
    name: 'import-restore-success',
    path: '/import',
    respond: restoreResponder({ restore: RESTORE_SUCCESS }),
    act: async (page) => {
      await openRestoreTab(page);
      await uploadBackup(page);
      await page.locator('main details > summary').first().click({ timeout: 2000 });
      await page.waitForTimeout(300);
    },
  },
  { name: 'help', path: '/help' },
  { name: 'profile', path: '/profile' },
  {
    name: 'profile-home-airport',
    path: '/profile',
    user: { homeAirport: 'EDMO' },
    routes: {
      '/airports/EDMO': { icao: 'EDMO', name: 'Oberpfaffenhofen', latitude: 48.081, longitude: 11.283, elevation: 1947, country: 'DE' },
    },
  },
  {
    name: 'profile-home-airport-typed-name',
    path: '/profile',
    act: async (page) => {
      await page.locator('#homeAirport').fill('Konz Konen');
      await page.locator('#homeAirport').blur();
      await page.waitForTimeout(400);
    },
  },
  {
    name: 'profile-home-airport-search',
    path: '/profile',
    act: async (page) => {
      await page.locator('#homeAirport').fill('ko');
      await page.waitForTimeout(800);
    },
  },
  {
    name: 'profile-columns-too-wide',
    path: '/profile',
    user: {
      flightListColumnMode: 'custom',
      flightListColumns: [
        'picTime', 'nightTime', 'dualTime', 'ifrTime', 'crossCountryTime', 'sicTime', 'picusTime',
        'soloTime', 'picName', 'instructorName', 'crew', 'remarks',
      ],
    },
  },
  {
    name: 'profile-custom-columns',
    path: '/profile',
    user: { flightListColumnMode: 'custom', flightListColumns: ['picTime', 'nightTime', 'landings', 'picName', 'crew'] },
  },
  {
    name: 'profile-passkeys',
    path: '/profile',
    act: async (page) => {
      const tab = page.getByRole('button', { name: /^(account|konto)$/i }).first();
      if (await tab.isVisible()) await tab.click();
      else await page.locator('main select').first().selectOption('account');
      await page.locator('#passkey-label').scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
    },
  },
  {
    name: 'profile-sessions',
    path: '/profile',
    act: async (page) => {
      await page.getByRole('button', { name: /^(data & security|daten & sicherheit)$/i }).first().click();
      await page.waitForTimeout(500);
    },
  },
  {
    name: 'profile-logbook',
    path: '/profile',
    act: async (page) => {
      await page.getByRole('button', { name: /^(data & security|daten & sicherheit)$/i }).first().click();
      await page.waitForTimeout(500);
    },
  },
  {
    name: 'profile-logbook-certify-error',
    path: '/profile',
    respond: (method, path) =>
      method === 'POST' && path === '/logbook/certifications'
        ? { status: 422, body: { error: 'certifiedThrough is in the future', code: 'certification_in_future' } }
        : undefined,
    act: async (page) => {
      await page.getByRole('button', { name: /^(data & security|daten & sicherheit)$/i }).first().click();
      await page.waitForTimeout(500);
      await page.getByRole('button', { name: /^(certify|bestätigen)$/i }).click();
      await page.waitForTimeout(400);
      await page.locator('#certified-through').scrollIntoViewIfNeeded();
    },
  },
  {
    name: 'profile-logbook-off',
    path: '/profile',
    routes: { '/logbook/mode': logbookModeOff },
    act: async (page) => {
      await page.getByRole('button', { name: /^(data & security|daten & sicherheit)$/i }).first().click();
      await page.waitForTimeout(500);
    },
  },
  {
    name: 'profile-logbook-off-required',
    path: '/profile',
    routes: { '/logbook/mode': logbookModeOffRequired },
    act: async (page) => {
      await page.getByRole('button', { name: /^(data & security|daten & sicherheit)$/i }).first().click();
      await page.waitForTimeout(500);
    },
  },
  {
    name: 'profile-logbook-records',
    path: '/profile',
    act: async (page) => {
      await page.getByRole('button', { name: /^(data & security|daten & sicherheit)$/i }).first().click();
      await page.waitForTimeout(500);
      await page.getByRole('button', { name: /^(what ninerlog records|was ninerlog aufzeichnet)$/i }).click();
      await page.waitForTimeout(300);
    },
  },
  {
    name: 'update-indicator',
    path: '/dashboard',
    act: async (page) => {
      await page.getByRole('button', { name: /an update is available|ein update ist verfügbar/i }).first().click();
      await page.waitForTimeout(400);
    },
  },
  { name: 'admin', path: '/admin' },
  {
    name: 'admin-users',
    path: '/admin',
    act: async (page) => {
      await page.getByRole('button', { name: /^(users|benutzer)$/i }).first().click();
      await page.waitForTimeout(500);
    },
  },
  {
    name: 'admin-config',
    path: '/admin',
    act: async (page) => {
      await page.getByRole('button', { name: /^(config|konfiguration)$/i }).first().click();
      await page.waitForTimeout(500);
    },
  },

  // Empty states.
  { name: 'empty-flights', path: '/flights', empty: true },
  { name: 'empty-aircraft', path: '/aircraft', empty: true },
  { name: 'empty-licenses', path: '/licenses', empty: true },
  { name: 'empty-credentials', path: '/credentials', empty: true },
  { name: 'empty-reports-custom', path: '/reports#custom', empty: true },
  { name: 'empty-flights-voided', path: '/flights/voided', empty: true },

  // Error states — reached by failing the page's own list request.
  { name: 'error-flights', path: '/flights', fail: true },
  { name: 'error-licenses', path: '/licenses', fail: true },

  // Public routes.
  {
    name: 'sign-page',
    path: '/sign?token=demo-token',
    anonymous: true,
    respond: (method, path) => (path === '/sign/demo-token' && method === 'GET' ? { body: signInfo } : undefined),
  },
  {
    name: 'sign-page-flight-changed',
    path: '/sign?token=demo-token',
    anonymous: true,
    respond: (method, path) => {
      if (path !== '/sign/demo-token') return undefined;
      if (method === 'GET') return { body: signInfo };
      return {
        status: 409,
        body: { error: 'Flight was changed after the signing page was opened', code: 'flight_changed' },
      };
    },
    act: signAndSubmit,
  },
  { name: 'your-data', path: '/your-data' },
  { name: 'your-data-legal', path: '/your-data', routes: { '/legal': legalOverviewPublished } },
  { name: 'legal-first', path: '/dashboard', routes: { '/users/me/legal': legalStatusFirst } },
  {
    name: 'legal-declined',
    path: '/dashboard',
    routes: {
      '/users/me/legal': legalStatusFirst,
      [`/licenses/${licenses[0].id}/files`]: [
        { id: 'file-1', filename: 'licence-front.jpg', contentType: 'image/jpeg', sizeBytes: 812000 },
        { id: 'file-2', filename: 'licence-back.jpg', caption: 'Ratings page', contentType: 'image/jpeg', sizeBytes: 790000 },
      ],
    },
    act: async (page) => {
      await page.evaluate(() => {
        const userId = JSON.parse(localStorage.getItem('auth-storage')).state.user.id;
        const event = { type: 'takeoff', occurredAt: '2026-07-14T09:12:00Z' };
        localStorage.setItem('ninerlog.quicklog.queue', JSON.stringify([{ userId, event }]));
      });
      await page.getByRole('button', { name: /don't accept/i }).click();
      await page.waitForTimeout(400);
    },
  },
  { name: 'legal-update', path: '/dashboard', routes: { '/users/me/legal': legalStatusUpdate } },
  {
    name: 'legal-update-unticked',
    path: '/dashboard',
    routes: { '/users/me/legal': legalStatusUpdate },
    act: async (page) => {
      await page.getByRole('button', { name: /continue to my logbook|weiter zu meinem flugbuch/i }).click();
    },
  },
  { name: 'legal-document', path: '/legal/terms', anonymous: true, routes: { '/legal': legalOverviewPublished } },
  { name: 'auth-login-legal', path: '/login', anonymous: true, routes: { '/legal': legalOverviewPublished } },
  { name: 'auth-register-legal', path: '/register', anonymous: true, routes: { '/legal': legalOverviewPublished } },
  { name: 'auth-login', path: '/login', anonymous: true },
  {
    name: 'auth-login-unexpected',
    path: '/login',
    anonymous: true,
    respond: (method, path) =>
      method === 'POST' && path === '/auth/login' ? { status: 403, body: null } : undefined,
    act: async (page) => {
      await page.locator('#email').fill('pilot@example.com');
      await page.locator('#password').fill('Example123!pass');
      await page.locator('form button[type="submit"]').click();
      await page.waitForTimeout(600);
    },
  },
  { name: 'auth-register', path: '/register', anonymous: true },
  {
    name: 'auth-register-closed',
    path: '/register',
    anonymous: true,
    respond: (method, path) =>
      method === 'GET' && path === '/auth/providers' ? { status: 200, body: CLOSED_REGISTRATION } : undefined,
  },
  {
    name: 'auth-login-closed',
    path: '/login',
    anonymous: true,
    respond: (method, path) =>
      method === 'GET' && path === '/auth/providers' ? { status: 200, body: CLOSED_REGISTRATION } : undefined,
  },
  { name: 'auth-reset', path: '/reset-password', anonymous: true },
  { name: 'auth-new-password', path: '/new-password?token=demo-token', anonymous: true },
  {
    name: 'auth-verify-email',
    path: '/verify-email?token=demo-token',
    anonymous: true,
    respond: (method, path) =>
      method === 'POST' && path === '/auth/verify-email'
        ? { status: 200, body: { email: 'pilot@example.com', message: 'Email verified. You can now sign in.' } }
        : undefined,
    act: async (page) => {
      await page.waitForTimeout(600);
    },
  },
];

/** `GET /auth/providers` for a local-mode server with REGISTRATION_ENABLED=false. */
const CLOSED_REGISTRATION = {
  mode: 'local',
  passwordLoginEnabled: true,
  registrationEnabled: false,
  twoFactorEnabled: true,
  webauthnEnabled: false,
  oidc: { enabled: false },
};

/** Paths whose list request is failed for a `fail` target. */
export const FAILING_PATHS = ['/flights', '/licenses', '/aircraft', '/credentials'];

/** Bodies served in place of the real collections for an `empty` target. */
export const EMPTY_BODIES = {
  '/flights': { data: [], pagination: { page: 1, pageSize: 25, total: 0, totalPages: 0 } },
  '/aircraft': { data: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 0 } },
  '/licenses': [],
  '/credentials': [],
  '/contacts': [],
  '/reports/custom': [],
  '/flights/voided': [],
};
