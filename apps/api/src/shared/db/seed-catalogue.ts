import { eq } from 'drizzle-orm';
import type { Database } from './client.js';
import { serviceCategories, services, serviceSkills, systemPolicies } from './schema/index.js';

export const PILOT_CATEGORIES = [
  {
    code: 'CAT-01',
    slug: 'electrical',
    name: 'Home Electrical',
    description: 'Switchboards, MCB trips, inverter wiring, and ceiling fans',
    sortOrder: 1,
  },
  {
    code: 'CAT-02',
    slug: 'plumbing',
    name: 'Plumbing',
    description: 'Concealed leaks, tap and valve replacements, and drainage lines',
    sortOrder: 2,
  },
  {
    code: 'CAT-03',
    slug: 'ac-hvac',
    name: 'AC and HVAC Repair',
    description: 'Split servicing, coil cleaning, drain blocks, and cooling faults',
    sortOrder: 3,
  },
  {
    code: 'CAT-04',
    slug: 'appliance-repair',
    name: 'Home Appliance Repair',
    description: 'Washing machines, refrigerators, microwaves, and RO purifiers',
    sortOrder: 4,
  },
] as const;

export const PILOT_SERVICES = [
  {
    categorySlug: 'electrical',
    code: 'SRV-0101',
    slug: 'mcb-switchboard-fault',
    name: 'MCB & Switchboard Fault Diagnosis',
    description: 'Circuit breaker trips, burnt sockets, and phase-neutral load balancing.',
    pricingModel: 'QUOTE_OR_FIXED',
    defaultVisitFee: '199.00',
    minEstimateInr: '199.00',
    maxEstimateInr: '1850.00',
    medianSlaMinutes: 45,
    defaultWarrantyDays: 30,
    skillKey: 'electrical',
    skillName: 'Home Electrical',
  },
  {
    categorySlug: 'electrical',
    code: 'SRV-0102',
    slug: 'inverter-fan-installation',
    name: 'Ceiling Fan & Inverter Point Installation',
    description:
      'BLDC/standard ceiling fan mounting, capacitor swap, and inverter changeover wiring.',
    pricingModel: 'FIXED',
    defaultVisitFee: '199.00',
    minEstimateInr: '299.00',
    maxEstimateInr: '950.00',
    medianSlaMinutes: 45,
    defaultWarrantyDays: 30,
    skillKey: 'electrical',
    skillName: 'Home Electrical',
  },
  {
    categorySlug: 'plumbing',
    code: 'SRV-0201',
    slug: 'concealed-leak-valve-repair',
    name: 'Concealed Pipe Leak & Valve Replacement',
    description: 'Pressure-tested CPVC/UPVC joint repair, angle cock swap, and flush tank service.',
    pricingModel: 'QUOTE',
    defaultVisitFee: '249.00',
    minEstimateInr: '249.00',
    maxEstimateInr: '3200.00',
    medianSlaMinutes: 60,
    defaultWarrantyDays: 30,
    skillKey: 'plumbing',
    skillName: 'Plumbing',
  },
  {
    categorySlug: 'plumbing',
    code: 'SRV-0202',
    slug: 'sink-trap-drain-clearing',
    name: 'Sink Trap & Balcony Drain Descaling',
    description: 'Bottle trap replacement and mechanical drain clearing with flow check.',
    pricingModel: 'QUOTE_OR_FIXED',
    defaultVisitFee: '249.00',
    minEstimateInr: '350.00',
    maxEstimateInr: '1400.00',
    medianSlaMinutes: 60,
    defaultWarrantyDays: 15,
    skillKey: 'plumbing',
    skillName: 'Plumbing',
  },
  {
    categorySlug: 'ac-hvac',
    code: 'SRV-0301',
    slug: 'split-ac-water-leak-servicing',
    name: 'Split AC Jet Servicing & Drain Cleaning',
    description: 'Indoor/outdoor coil jet wash, condensate drain clearing, and blower calibration.',
    pricingModel: 'QUOTE_OR_FIXED',
    defaultVisitFee: '350.00',
    minEstimateInr: '599.00',
    maxEstimateInr: '1850.00',
    medianSlaMinutes: 90,
    defaultWarrantyDays: 30,
    skillKey: 'ac-hvac',
    skillName: 'AC and HVAC Repair',
  },
  {
    categorySlug: 'ac-hvac',
    code: 'SRV-0302',
    slug: 'inverter-ac-cooling-gas-check',
    name: 'Inverter AC Cooling Fault & Gas Leak Check',
    description: 'Nitrogen pressure test, flare nut inspection, and R32/R410A refrigerant top-up.',
    pricingModel: 'QUOTE',
    defaultVisitFee: '350.00',
    minEstimateInr: '499.00',
    maxEstimateInr: '4200.00',
    medianSlaMinutes: 90,
    defaultWarrantyDays: 45,
    skillKey: 'ac-hvac',
    skillName: 'AC and HVAC Repair',
  },
  {
    categorySlug: 'appliance-repair',
    code: 'SRV-0401',
    slug: 'washing-machine-drain-drum-fault',
    name: 'Washing Machine Spin & Drain Repair',
    description:
      'Drain pump clearing, inlet solenoid valve replacement, and drum suspension check.',
    pricingModel: 'QUOTE_OR_FIXED',
    defaultVisitFee: '250.00',
    minEstimateInr: '350.00',
    maxEstimateInr: '2800.00',
    medianSlaMinutes: 75,
    defaultWarrantyDays: 30,
    skillKey: 'appliance-repair',
    skillName: 'Home Appliance Repair',
  },
  {
    categorySlug: 'appliance-repair',
    code: 'SRV-0402',
    slug: 'refrigerator-ro-service',
    name: 'Refrigerator Cooling & RO Filter Service',
    description: 'Thermostat/defrost relay diagnosis and RO membrane/sediment cartridge service.',
    pricingModel: 'QUOTE_OR_FIXED',
    defaultVisitFee: '250.00',
    minEstimateInr: '299.00',
    maxEstimateInr: '2600.00',
    medianSlaMinutes: 75,
    defaultWarrantyDays: 30,
    skillKey: 'appliance-repair',
    skillName: 'Home Appliance Repair',
  },
] as const;

export async function seedCatalogueCatalog(db: Database): Promise<void> {
  for (const cat of PILOT_CATEGORIES) {
    await db
      .insert(serviceCategories)
      .values({
        code: cat.code,
        slug: cat.slug,
        name: cat.name,
        description: cat.description,
        sortOrder: cat.sortOrder,
        isActive: true,
      })
      .onConflictDoNothing({ target: serviceCategories.slug });
  }

  const allCategories = await db.select().from(serviceCategories);
  const categoryBySlug = new Map(allCategories.map((c) => [c.slug, c]));

  for (const srv of PILOT_SERVICES) {
    const cat = categoryBySlug.get(srv.categorySlug);
    if (!cat) continue;

    await db
      .insert(services)
      .values({
        categoryId: cat.id,
        code: srv.code,
        slug: srv.slug,
        name: srv.name,
        description: srv.description,
        pricingModel: srv.pricingModel,
        currency: 'INR',
        defaultVisitFee: srv.defaultVisitFee,
        minEstimateInr: srv.minEstimateInr,
        maxEstimateInr: srv.maxEstimateInr,
        medianSlaMinutes: srv.medianSlaMinutes,
        defaultWarrantyDays: srv.defaultWarrantyDays,
        isActive: true,
      })
      .onConflictDoNothing({ target: services.slug });

    const [serviceRow] = await db
      .select({ id: services.id })
      .from(services)
      .where(eq(services.slug, srv.slug))
      .limit(1);

    if (serviceRow) {
      await db
        .insert(serviceSkills)
        .values({
          serviceId: serviceRow.id,
          skillKey: srv.skillKey,
          skillName: srv.skillName,
        })
        .onConflictDoNothing();
    }
  }

  await db
    .insert(systemPolicies)
    .values([
      {
        policyKey: 'WARRANTY_STANDARD',
        version: 1,
        title: 'Standard 30-day workmanship warranty',
        rules: {
          defaultDays: 30,
          coveredScope: 'Labour and workmanship directly related to invoiced line items',
          excludedScope: 'Customer-supplied unverified parts or unrelated downstream faults',
        },
        isCurrent: true,
      },
      {
        policyKey: 'ADDRESS_MASKING',
        version: 1,
        title: 'DPDP pre-booking residential address masking',
        rules: {
          exposeCityAndPincodeDuringQuoting: true,
          exposeStreetLineOnlyAfterConfirmedBooking: true,
        },
        isCurrent: true,
      },
      {
        policyKey: 'OPERATIONAL_GUARDRAILS',
        version: 1,
        title: 'Runtime operational SLA & anti-abuse thresholds',
        rules: {
          assignmentSlaMins: 120,
          maxOpenQuotesPerTechnician: 10,
          freeCancellationCutoffHours: 2,
          authFailureAlertThreshold: 5,
          spamRequestHourlyThreshold: 5,
          repeatedFailureThreshold: 3,
        },
        isCurrent: true,
      },
    ])
    .onConflictDoNothing();
}
