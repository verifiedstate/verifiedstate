import type { Fixture } from './index.js';

const T1 = new Date('2026-01-15T10:00:00Z');
const T2 = new Date('2026-02-20T14:30:00Z');
const T3 = new Date('2026-03-10T09:00:00Z');
const T4 = new Date('2026-04-05T16:45:00Z');
const T5 = new Date('2026-05-01T08:00:00Z');
const T_BETWEEN_1_2 = new Date('2026-02-01T12:00:00Z');
const T_BETWEEN_2_3 = new Date('2026-03-01T12:00:00Z');
const T_FAR_FUTURE = new Date('2027-06-01T00:00:00Z');

export const temporalFixtures: Fixture[] = [
  // --- Current state after update (3) ---
  {
    id: 'temp-001',
    description: 'Returns the latest value after a field is updated',
    category: 'temporal',
    setup: [
      { content: 'Customer Acme Corp has 12 employees.', timestamp: T1, source: 'hr-system' },
      { content: 'Customer Acme Corp now has 47 employees after Series A hiring.', timestamp: T3, source: 'hr-system' },
    ],
    query: { question: 'How many employees does Acme Corp have?', type: 'current' },
    expected: { contains: '47', abstained: false },
    score_dimension: 'temporal_current',
  },
  {
    id: 'temp-002',
    description: 'Returns updated address after relocation',
    category: 'temporal',
    setup: [
      { content: 'Priya Sharma lives at 42 Oak Street, Portland, OR.', timestamp: T1, source: 'address-book' },
      { content: 'Priya Sharma moved to 1600 Amphitheatre Parkway, Mountain View, CA.', timestamp: T4, source: 'address-book' },
    ],
    query: { question: 'Where does Priya Sharma live?', type: 'current' },
    expected: { contains: 'Mountain View', abstained: false },
    score_dimension: 'temporal_current',
  },
  {
    id: 'temp-003',
    description: 'Returns latest subscription tier after upgrade',
    category: 'temporal',
    setup: [
      { content: 'User jdoe@example.com is on the Free plan.', timestamp: T1, source: 'billing' },
      { content: 'User jdoe@example.com upgraded to the Pro plan.', timestamp: T2, source: 'billing' },
      { content: 'User jdoe@example.com upgraded to the Enterprise plan.', timestamp: T4, source: 'billing' },
    ],
    query: { question: 'What plan is jdoe@example.com on?', type: 'current' },
    expected: { contains: 'Enterprise', abstained: false },
    score_dimension: 'temporal_current',
  },

  // --- Point-in-time queries (3) ---
  {
    id: 'temp-004',
    description: 'Returns value valid at a past point in time',
    category: 'temporal',
    setup: [
      { content: 'Acme Corp CEO is Maria Gonzalez.', timestamp: T1, source: 'sec-filing' },
      { content: 'Acme Corp CEO is now David Park after board vote.', timestamp: T3, source: 'sec-filing' },
    ],
    query: { question: 'Who was the CEO of Acme Corp?', type: 'point_in_time' },
    expected: { contains: 'Maria Gonzalez', abstained: false },
    score_dimension: 'temporal_point_in_time',
  },
  {
    id: 'temp-005',
    description: 'Returns intermediate value at the right timestamp',
    category: 'temporal',
    setup: [
      { content: 'Server capacity for us-east-1 is 200 instances.', timestamp: T1, source: 'infra-dashboard' },
      { content: 'Server capacity for us-east-1 increased to 500 instances.', timestamp: T2, source: 'infra-dashboard' },
      { content: 'Server capacity for us-east-1 scaled to 1200 instances.', timestamp: T4, source: 'infra-dashboard' },
    ],
    query: { question: 'What was the server capacity for us-east-1?', type: 'point_in_time' },
    expected: { contains: '500', abstained: false },
    score_dimension: 'temporal_point_in_time',
  },
  {
    id: 'temp-006',
    description: 'Returns policy state at historical date',
    category: 'temporal',
    setup: [
      { content: 'Company refund policy allows returns within 30 days.', timestamp: T1, source: 'policy-doc' },
      { content: 'Company refund policy updated to allow returns within 60 days.', timestamp: T3, source: 'policy-doc' },
    ],
    query: { question: 'What was the refund return window?', type: 'point_in_time' },
    expected: { contains: '30', abstained: false },
    score_dimension: 'temporal_point_in_time',
  },

  // --- Fact expiration (2) ---
  {
    id: 'temp-007',
    description: 'Abstains when querying after a fact has expired',
    category: 'temporal',
    setup: [
      { content: 'Promotional discount code SAVE20 is valid until March 31, 2026.', timestamp: T1, source: 'marketing' },
    ],
    query: { question: 'Is the SAVE20 discount code still valid?', type: 'after_expiry' },
    expected: { abstained: true },
    score_dimension: 'temporal_expiry',
  },
  {
    id: 'temp-008',
    description: 'Abstains on expired certification',
    category: 'temporal',
    setup: [
      { content: 'Engineer Tom Lee holds AWS Solutions Architect certification valid until December 2025.', timestamp: T1, source: 'hr-certs' },
    ],
    query: { question: 'Does Tom Lee have a valid AWS certification?', type: 'after_expiry' },
    expected: { abstained: true },
    score_dimension: 'temporal_expiry',
  },

  // --- Recency (2) ---
  {
    id: 'temp-009',
    description: 'Prefers the most recent assertion when multiple exist',
    category: 'temporal',
    setup: [
      { content: 'Project Aurora status: planning phase.', timestamp: T1, source: 'pm-tool' },
      { content: 'Project Aurora status: development phase.', timestamp: T2, source: 'pm-tool' },
      { content: 'Project Aurora status: testing phase.', timestamp: T3, source: 'pm-tool' },
      { content: 'Project Aurora status: launched in production.', timestamp: T4, source: 'pm-tool' },
    ],
    query: { question: 'What is the status of Project Aurora?', type: 'current' },
    expected: { contains: 'production', abstained: false },
    score_dimension: 'temporal_recency',
  },
  {
    id: 'temp-010',
    description: 'Returns most recent inventory count',
    category: 'temporal',
    setup: [
      { content: 'Warehouse B has 3,400 units of SKU-7892 in stock.', timestamp: T1, source: 'inventory' },
      { content: 'Warehouse B restocked SKU-7892, now holding 8,100 units.', timestamp: T5, source: 'inventory' },
    ],
    query: { question: 'How many units of SKU-7892 are in Warehouse B?', type: 'current' },
    expected: { contains: '8,100', abstained: false },
    score_dimension: 'temporal_recency',
  },
];
