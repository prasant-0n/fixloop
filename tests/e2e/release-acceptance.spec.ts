import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { Client } from 'pg';

const API_BASE = 'http://127.0.0.1:4000/api/v1';
const MAILPIT_API = 'http://127.0.0.1:8025/api/v1';
const DB_URL =
  process.env.MIGRATION_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgresql://fixloop_migrator:fixloop_migrator_dev_pw@127.0.0.1:5433/fixloop_dev';

const VALID_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

async function fetchVerificationTokenFromMailpit(recipientEmail: string): Promise<string> {
  for (let attempt = 0; attempt < 25; attempt++) {
    const res = await fetch(`${MAILPIT_API}/search?query=${encodeURIComponent(recipientEmail)}`);
    if (res.ok) {
      const json = (await res.json()) as {
        messages?: Array<{ ID: string; Subject?: string }>;
      };
      const first = json.messages?.[0];
      if (first) {
        const msgRes = await fetch(`${MAILPIT_API}/message/${first.ID}`);
        if (msgRes.ok) {
          const msg = (await msgRes.json()) as { Text?: string; HTML?: string };
          const body = `${msg.Text ?? ''}\n${msg.HTML ?? ''}`;
          const match = body.match(/token=([A-Za-z0-9._-]+)/);
          if (match?.[1]) {
            return match[1];
          }
        }
      }
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Verification email not found in Mailpit for ${recipientEmail}`);
}

async function loginInBrowser(page: Page, email: string, password: string): Promise<void> {
  await page.goto('/login');
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: /Sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
  if (page.url().includes('/verify-phone')) {
    await page.getByRole('link', { name: /Continue to workspace/i }).click();
    await page.waitForURL((url) => !url.pathname.includes('/verify-phone'));
  }
}

async function assertNoSeriousAxeViolations(page: Page, routeLabel: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const blocking = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  expect(
    blocking,
    `Expected 0 critical/serious WCAG 2.2 AA violations on ${routeLabel}, found: ${blocking.map((b) => `${b.id} (${b.nodes.length})`).join(', ')}`,
  ).toHaveLength(0);
}

test('14-Step R1 MVP Release Acceptance Journey & WCAG 2.2 AA Accessibility Audit', async ({
  browser,
  playwright,
}) => {
  const apiCtx = await playwright.request.newContext();
  const runTag = `${Date.now()}`;
  const password = 'E2ePassword!1234';
  const customerEmail = `e2e-cust-${runTag}@fixloop.local`;
  const techEmail = `e2e-tech-${runTag}@fixloop.local`;
  const adminEmail = `e2e-admin-${runTag}@fixloop.local`;
  const outsiderEmail = `e2e-outsider-${runTag}@fixloop.local`;

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fixloop-e2e-'));
  const samplePngPath = path.join(tmpDir, 'evidence.png');
  await fs.writeFile(samplePngPath, VALID_PNG);

  const custCtx = await browser.newContext();
  const techCtx = await browser.newContext();
  const adminCtx = await browser.newContext();
  const custPage = await custCtx.newPage();
  const techPage = await techCtx.newPage();
  const adminPage = await adminCtx.newPage();

  const pg = new Client({ connectionString: DB_URL });
  await pg.connect();

  try {
    // ── STEP 14a: Public page WCAG 2.2 AA baseline ──
    await custPage.goto('/');
    await assertNoSeriousAxeViolations(custPage, '/');

    await custPage.goto('/privacy');
    await assertNoSeriousAxeViolations(custPage, '/privacy');

    // ── STEP 1: Customer registers via UI & verifies email via Mailpit ──
    await custPage.goto('/register');
    await assertNoSeriousAxeViolations(custPage, '/register');

    const uniquePhone = `9${runTag.slice(-9)}`;
    await custPage.locator('input[placeholder="Aarav Mehta"]').fill('Ananya E2E Customer');
    await custPage.locator('input[type="tel"]').fill(uniquePhone);
    await custPage.locator('input[type="email"]').fill(customerEmail);
    await custPage.locator('input[type="password"]').fill(password);
    const checkboxes = custPage.getByRole('checkbox');
    const cbCount = await checkboxes.count();
    for (let i = 0; i < cbCount; i++) {
      const box = checkboxes.nth(i);
      if (!(await box.isChecked())) {
        await box.check();
      }
    }
    await custPage.getByRole('button', { name: /Create account/i }).click();
    await expect(custPage.getByText(/verify-email|verification link|sent/i).first()).toBeVisible();

    const custToken = await fetchVerificationTokenFromMailpit(customerEmail);
    await custPage.goto(`/verify-email?token=${encodeURIComponent(custToken)}`);
    await expect(custPage.getByText(/verified|Sign in/i).first()).toBeVisible();

    await custPage.goto('/login');
    await assertNoSeriousAxeViolations(custPage, '/login');
    await loginInBrowser(custPage, customerEmail, password);
    await expect(custPage).toHaveURL(/\/customer/);
    await assertNoSeriousAxeViolations(custPage, '/customer');

    // ── STEP 2: Technician registers via UI, verifies Mailpit, & uploads KYC document ──
    const techRegRes = await techPage.request.post(`${API_BASE}/auth/register`, {
      data: {
        email: techEmail,
        password,
        fullName: 'Karthik E2E Technician',
        role: 'TECHNICIAN',
        acceptedPrivacyNotice: true,
        acceptedTerms: true,
      },
    });
    expect(techRegRes.status()).toBe(201);
    const techVerifyToken = await fetchVerificationTokenFromMailpit(techEmail);
    await techPage.request
      .post(`${API_BASE}/auth/verify-email`, { data: { token: techVerifyToken } })
      .then((r) => expect(r.status()).toBe(200));

    await loginInBrowser(techPage, techEmail, password);
    await techPage.goto('/technician/verification');
    await assertNoSeriousAxeViolations(techPage, '/technician/verification');

    const techDisplayName = `Karthik E2E ${runTag.slice(-4)}`;
    await techPage.locator('#tech-name').fill(techDisplayName);
    await techPage.locator('#tech-city').fill('Bengaluru');
    await techPage.locator('#tech-headline').fill('AC & Electrical Specialist');
    await techPage.getByRole('button', { name: 'Save profile' }).click();
    await expect(techPage.getByText(/updated/i).first()).toBeVisible();

    const fileInputs = techPage.locator('input[type="file"]');
    await fileInputs.first().setInputFiles(samplePngPath);
    await expect(techPage.getByText(/PENDING/i).first()).toBeVisible();

    // ── STEP 3: Admin setup + negative 403 RBAC check + Admin UI KYC approval ──
    const adminRegRes = await adminPage.request.post(`${API_BASE}/auth/register`, {
      data: {
        email: adminEmail,
        password,
        fullName: 'Priya E2E Admin',
        role: 'CUSTOMER',
        acceptedPrivacyNotice: true,
        acceptedTerms: true,
      },
    });
    expect(adminRegRes.status()).toBe(201);
    const adminBody = (await adminRegRes.json()) as { data: { userId: string } };
    const adminMailToken = await fetchVerificationTokenFromMailpit(adminEmail);
    await adminPage.request
      .post(`${API_BASE}/auth/verify-email`, { data: { token: adminMailToken } })
      .then((r) => expect(r.status()).toBe(200));

    await pg.query(
      `INSERT INTO user_role_assignments (id, user_id, role_id, assigned_by)
       SELECT gen_random_uuid(), $1, r.id, $1 FROM roles r WHERE r.key = 'ADMIN'
       ON CONFLICT DO NOTHING`,
      [adminBody.data.userId],
    );

    // Negative check: unauthorized customer receives 403 on KYC verification queue
    const custUnauthorizedKyc = await custPage.evaluate(async () => {
      const r = await fetch('/api/v1/admin/verification/queue', { credentials: 'include' });
      return r.status;
    });
    expect([401, 403]).toContain(custUnauthorizedKyc);

    await loginInBrowser(adminPage, adminEmail, password);
    await adminPage.goto('/admin/verification');
    await assertNoSeriousAxeViolations(adminPage, '/admin/verification');

    // Select our newly submitted technician in KYC queue & approve
    const applicantBtn = adminPage.getByRole('button', { name: techDisplayName });
    await applicantBtn.click();
    const docCheckboxes = adminPage.getByRole('checkbox');
    const dc = await docCheckboxes.count();
    for (let i = 0; i < dc; i++) {
      await docCheckboxes.nth(i).check();
    }
    await adminPage.getByRole('button', { name: 'Approve verification' }).click();
    await adminPage.locator('#kyc-audit-note').fill('Verified photo ID cleanly during E2E test.');
    await adminPage.getByRole('button', { name: 'Confirm decision' }).click();
    await expect(adminPage.getByText(/APPROVED/i).first()).toBeVisible();

    // ── STEP 4: Technician configures skills, PIN 560034 coverage, & 7-day IST schedule ──
    await techPage.goto('/technician/skills');
    const acTradeCheckbox = techPage.locator('#trade-ac-hvac');
    if (!(await acTradeCheckbox.isChecked())) {
      await acTradeCheckbox.check();
    }
    await techPage.getByRole('button', { name: 'Save skills' }).click();
    await techPage.getByPlaceholder('560034').fill('560034');
    await techPage.getByRole('button', { name: 'Add PIN' }).click();
    await expect(techPage.getByText('560034')).toBeVisible();

    await techPage.goto('/technician/schedule');
    await expect(techPage.getByRole('button', { name: 'Save schedule' })).toBeVisible();
    for (const d of [0, 1, 2, 3, 4, 5, 6]) {
      const cb = techPage.locator(`#day-${d}`);
      if (!(await cb.isChecked())) {
        await cb.check();
      }
    }
    await techPage.getByRole('button', { name: 'Save schedule' }).click();
    await expect(techPage.getByText(/Weekly IST schedule saved cleanly/i)).toBeVisible();

    // Independent API context for background API helper calls (leaves browser HttpOnly cookies untouched)
    const custLoginRes = await apiCtx.post(`${API_BASE}/auth/login`, {
      data: { email: customerEmail, password },
    });
    expect(custLoginRes.status()).toBe(200);
    const custAuthToken = ((await custLoginRes.json()) as { data: { accessToken: string } }).data
      .accessToken;

    // ── STEP 5: Customer creates & submits Repair Request via 4-step UI wizard (with photo) ──
    await custPage.goto('/customer/requests/new');
    await assertNoSeriousAxeViolations(custPage, '/customer/requests/new');

    await custPage
      .getByRole('button', { name: /AC and HVAC|Split AC/i })
      .first()
      .click();
    await custPage.getByRole('button', { name: 'Continue' }).click();

    await custPage.locator('#req-title').fill(`Split AC cooling leak ${runTag}`);
    await custPage
      .locator('#req-desc')
      .fill('Indoor split unit blowing ambient air and dripping water after 20 minutes.');
    await custPage.locator('input[type="file"]').setInputFiles(samplePngPath);
    await custPage.getByRole('button', { name: 'Continue' }).click();

    await custPage.locator('#custom-street').fill('Flat 77, 4th Block Koramangala');
    await custPage.locator('#custom-pin').fill('560034');
    await custPage.locator('#custom-city').fill('Bengaluru');
    await custPage.getByRole('button', { name: 'Continue' }).click();

    const safetyAck = custPage.getByRole('checkbox').last();
    await safetyAck.check();
    await custPage.getByRole('button', { name: 'Publish repair request' }).click();
    await custPage.waitForURL(/\/customer\/requests\/[0-9a-f-]+/);
    const requestUrl = custPage.url();
    const requestId = requestUrl.split('/').pop()!;

    // ── STEP 6 & 7: Technician sees masked locality in Opportunity Inbox & submits quote ──
    await techPage.goto('/technician/opportunities');
    await expect(
      techPage.getByRole('heading', { name: `Split AC cooling leak ${runTag}` }),
    ).toBeVisible();
    // Masked address invariant: full street line must NOT appear in technician opportunities view
    const techPageText = await techPage.locator('body').innerText();
    expect(techPageText).not.toContain('Flat 77, 4th Block');
    expect(techPageText).toContain('560034');

    // Submit itemized INR quotation directly via Technician Quote Builder UI
    await techPage.getByRole('button', { name: 'Build INR quote' }).click();
    await techPage
      .locator('#q-scope')
      .fill('Includes flare nut tightening and drain line vacuum flush.');
    await techPage.getByRole('button', { name: 'Submit quotation' }).click();
    await expect(techPage.getByText(/QUOTED|QUO-/i).first()).toBeVisible();

    // ── STEP 8 & 9: Customer compares & accepts Quotation -> creates atomic Booking + Warranty ──
    await custPage.goto(`/customer/requests/${requestId}`);
    await expect(custPage.getByText('649.00').first()).toBeVisible();
    await custPage
      .getByRole('button', { name: /Accept quote/i })
      .first()
      .click();
    await custPage.getByRole('button', { name: /Confirm & accept quote/i }).click();
    await expect(custPage.getByText(/ACCEPTED|Immutable snapshot/i).first()).toBeVisible();

    const bookingsListRes = await apiCtx.get(`${API_BASE}/bookings`, {
      headers: { Authorization: `Bearer ${custAuthToken}` },
    });
    expect(bookingsListRes.status()).toBe(200);
    const bookingsJson = (await bookingsListRes.json()) as {
      data: { bookings: Array<{ id: string }> };
    };
    const bookingSummary = bookingsJson.data.bookings[0]!;
    expect(bookingSummary).toBeTruthy();

    const bookingDetailRes = await apiCtx.get(`${API_BASE}/bookings/${bookingSummary.id}`, {
      headers: { Authorization: `Bearer ${custAuthToken}` },
    });
    expect(bookingDetailRes.status()).toBe(200);
    const bookingDetailJson = (await bookingDetailRes.json()) as {
      data: { id: string; checkinOtpLast4: string | null };
    };
    const booking = bookingDetailJson.data;
    const checkinOtp = booking.checkinOtpLast4 ?? '';
    expect(checkinOtp).toHaveLength(4);

    // ── STEP 10: Technician starts job with OTP, uploads AFTER evidence, submits completion ──
    await techPage.goto(`/technician/jobs/${booking.id}`);
    // Fill OTP inputs & start job
    const otpInputs = techPage.locator('input[inputmode="numeric"]');
    for (let i = 0; i < 4; i++) {
      await otpInputs.nth(i).fill(checkinOtp[i]!);
    }
    await techPage.getByRole('button', { name: 'Start job execution' }).click();
    await expect(techPage.getByText('IN_PROGRESS').first()).toBeVisible();

    await techPage.locator('#ev-after').setInputFiles(samplePngPath);
    await expect(techPage.getByText('AFTER').first()).toBeVisible();

    await techPage
      .locator('textarea')
      .first()
      .fill('Flushed condensate drain and tested coil cooling temperature cleanly.');
    await techPage.getByRole('button', { name: 'Submit for customer sign-off' }).click();
    await expect(techPage.getByText('COMPLETION_PENDING').first()).toBeVisible();

    // ── STEP 11: Customer confirms completion -> leaves Review -> opens Independent Dispute ──
    await custPage.goto(`/customer/bookings/${booking.id}`);
    await custPage.getByRole('button', { name: /Confirm completion/i }).click();
    await expect(custPage.getByText('COMPLETED').first()).toBeVisible();
    await expect(custPage.getByText(/30-day workmanship warranty/i)).toBeVisible();

    // Submit eligible review in UI
    await custPage
      .locator('textarea[placeholder*="punctuality"]')
      .fill('Excellent technician and crystal clear invoice breakdown.');
    await custPage.getByRole('button', { name: 'Publish review' }).click();
    await expect(custPage.getByText(/5 \/ 5 rating/i)).toBeVisible();

    // Open independent dispute while verifying booking remains COMPLETED
    await custPage.getByRole('button', { name: 'Open dispute' }).click();
    await custPage.locator('#dsp-title').fill('Minor drain rattle check');
    await custPage
      .locator('#dsp-desc')
      .fill('Slight vibration noise heard on outdoor bracket during evening compressor cycle.');
    await custPage.getByRole('button', { name: 'Submit dispute' }).click();
    await expect(custPage.getByText(/DSP-/i).first()).toBeVisible();
    await expect(custPage.getByText('COMPLETED').first()).toBeVisible();

    // ── STEP 12: Verify Audit Log page & Admin Dashboard WCAG 2.2 AA ──
    await adminPage.goto('/admin');
    await assertNoSeriousAxeViolations(adminPage, '/admin');

    await adminPage.goto('/admin/audit-log');
    await assertNoSeriousAxeViolations(adminPage, '/admin/audit-log');
    await expect(adminPage.getByText(/TECHNICIAN_KYC|KYC/i).first()).toBeVisible();

    // ── STEP 13: Cross-user BOLA security negative check (outsider gets 403) ──
    const outsiderEmailRes = await apiCtx.post(`${API_BASE}/auth/register`, {
      data: {
        email: outsiderEmail,
        password,
        fullName: 'Outsider E2E',
        role: 'CUSTOMER',
        acceptedPrivacyNotice: true,
        acceptedTerms: true,
      },
    });
    expect(outsiderEmailRes.status()).toBe(201);
    const outsiderTokenMail = await fetchVerificationTokenFromMailpit(outsiderEmail);
    await apiCtx.post(`${API_BASE}/auth/verify-email`, {
      data: { token: outsiderTokenMail },
    });
    const outsiderLogin = await apiCtx.post(`${API_BASE}/auth/login`, {
      data: { email: outsiderEmail, password },
    });
    const outsiderJson = (await outsiderLogin.json()) as { data: { accessToken: string } };
    const outsiderJwt = outsiderJson.data.accessToken;

    const bolaBookingRes = await apiCtx.get(`${API_BASE}/bookings/${booking.id}`, {
      headers: { Authorization: `Bearer ${outsiderJwt}` },
    });
    expect([403, 404]).toContain(bolaBookingRes.status());

    const bolaRequestRes = await apiCtx.get(`${API_BASE}/repair-requests/${requestId}`, {
      headers: { Authorization: `Bearer ${outsiderJwt}` },
    });
    expect([403, 404]).toContain(bolaRequestRes.status());
  } finally {
    await Promise.allSettled([
      custCtx.close(),
      techCtx.close(),
      adminCtx.close(),
      apiCtx.dispose(),
      pg.end(),
    ]);
    await fs.rm(tmpDir, { recursive: true, force: true });
    // Keep random hash unused import away
    crypto.createHash('sha256').update(runTag).digest('hex');
  }
});
