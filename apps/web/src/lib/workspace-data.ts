import type { WorkspaceNavGroup } from '@/components/workspace-shell';

export const CUSTOMER_NAV_GROUPS: WorkspaceNavGroup[] = [
  {
    label: 'Workspace',
    items: [
      { label: 'Overview', href: '/customer', icon: 'home', exact: true },
      { label: 'New request', href: '/customer/requests/new', icon: 'wrench', exact: true },
      { label: 'Service requests', href: '/customer/requests', icon: 'requests', meta: '2' },
      { label: 'Bookings', href: '/customer/bookings', icon: 'schedule', meta: '1' },
    ],
  },
  {
    label: 'Account & Help',
    items: [
      { label: 'Saved addresses', href: '/customer/addresses', icon: 'mapPin' },
      { label: 'Disputes & support', href: '/customer/support', icon: 'support' },
    ],
  },
];

export const TECHNICIAN_NAV_GROUPS: WorkspaceNavGroup[] = [
  {
    label: 'Dispatch',
    items: [
      { label: 'Overview', href: '/technician', icon: 'home', exact: true },
      { label: 'Opportunities', href: '/technician/opportunities', icon: 'requests', meta: '3' },
      { label: 'Active jobs', href: '/technician/jobs', icon: 'wrench', meta: '2' },
      { label: 'Schedule & slots', href: '/technician/schedule', icon: 'schedule' },
    ],
  },
  {
    label: 'Compliance & Help',
    items: [
      { label: 'Verification & KYC', href: '/technician/verification', icon: 'shield' },
      { label: 'Skills & PIN areas', href: '/technician/skills', icon: 'mapPin' },
      { label: 'Support', href: '/technician/support', icon: 'support' },
    ],
  },
];

export const PROVIDER_NAV_GROUPS: WorkspaceNavGroup[] = [
  {
    label: 'Operations',
    items: [
      { label: 'Overview', href: '/provider', icon: 'home', exact: true },
      { label: 'Dispatch board', href: '/provider/dispatch', icon: 'schedule', meta: '2' },
      { label: 'Bookings', href: '/provider/bookings', icon: 'requests', meta: '4' },
    ],
  },
  {
    label: 'Organization',
    items: [
      { label: 'Staff directory', href: '/provider/staff', icon: 'team', meta: '4' },
      { label: 'Service offerings', href: '/provider/services', icon: 'wrench' },
      { label: 'Business KYC', href: '/provider/onboarding', icon: 'shield' },
      { label: 'Support', href: '/provider/support', icon: 'support' },
    ],
  },
];

export const ADMIN_NAV_GROUPS: WorkspaceNavGroup[] = [
  {
    label: 'Operations',
    items: [
      { label: 'Control center', href: '/admin', icon: 'home', exact: true },
      { label: 'Verification queue', href: '/admin/verification', icon: 'shield', meta: '3' },
      { label: 'Booking exceptions', href: '/admin/exceptions', icon: 'alert', meta: '4' },
      { label: 'Disputes & support', href: '/admin/support', icon: 'support', meta: '2' },
    ],
  },
  {
    label: 'Governance',
    items: [
      { label: 'Users & orgs', href: '/admin/users', icon: 'team' },
      { label: 'Policy settings', href: '/admin/settings', icon: 'settings' },
      { label: 'Audit log', href: '/admin/audit-log', icon: 'requests' },
    ],
  },
];

export interface SampleQuote {
  id: string;
  providerName: string;
  providerKind: 'Provider organization' | 'Independent technician';
  verifiedCode: string;
  rating: string;
  completedJobs: number;
  visitFee: string;
  labourCharge: string;
  partsAllowance: string;
  totalInr: string;
  slotWindowIst: string;
  warrantyDays: number;
  validUntilIst: string;
  conflictsOnAccept?: boolean;
}

export const SAMPLE_REQUESTS = [
  {
    id: 'req-2041',
    code: 'REQ-2041',
    category: 'AC and HVAC Repair',
    title: 'Split AC cooling loss and indoor drain leak',
    pinCode: '560034',
    locality: 'Koramangala 4th Block',
    preferredWindowIst: 'Today, 14:00 – 18:00 IST',
    status: 'QUOTED' as const,
    submittedIst: '11:20 IST',
    quotesCount: 3,
  },
  {
    id: 'req-2044',
    code: 'REQ-2044',
    category: 'Home Appliance Repair',
    title: 'Front-load washing machine drain pump stall',
    pinCode: '560038',
    locality: 'Indiranagar 100ft Rd',
    preferredWindowIst: 'Today, 16:00 – 19:00 IST',
    status: 'OPEN' as const,
    submittedIst: '12:05 IST',
    quotesCount: 1,
  },
];

export const SAMPLE_QUOTES_FOR_REQ_2041: SampleQuote[] = [
  {
    id: 'quo-918',
    providerName: 'CoolCare Workshop',
    providerKind: 'Provider organization',
    verifiedCode: 'ORG-104',
    rating: '4.9',
    completedJobs: 312,
    visitFee: '350.00',
    labourCharge: '1450.00',
    partsAllowance: '400.00',
    totalInr: '2200.00',
    slotWindowIst: 'Today, 14:30 – 16:00 IST',
    warrantyDays: 30,
    validUntilIst: '18:00 IST (03h 42m left)',
    conflictsOnAccept: false,
  },
  {
    id: 'quo-921',
    providerName: 'Metro Appliance Engineers',
    providerKind: 'Provider organization',
    verifiedCode: 'ORG-119',
    rating: '4.7',
    completedJobs: 184,
    visitFee: '400.00',
    labourCharge: '1600.00',
    partsAllowance: '450.00',
    totalInr: '2450.00',
    slotWindowIst: 'Today, 16:00 – 17:30 IST',
    warrantyDays: 15,
    validUntilIst: '19:30 IST (05h 15m left)',
    conflictsOnAccept: true,
  },
  {
    id: 'quo-925',
    providerName: 'Deccan HVAC Studio',
    providerKind: 'Independent technician',
    verifiedCode: 'TECH-209',
    rating: '4.8',
    completedJobs: 249,
    visitFee: '300.00',
    labourCharge: '1550.00',
    partsAllowance: '500.00',
    totalInr: '2350.00',
    slotWindowIst: 'Tomorrow, 10:00 – 11:30 IST',
    warrantyDays: 30,
    validUntilIst: '20:30 IST (06h 00m left)',
    conflictsOnAccept: false,
  },
];
