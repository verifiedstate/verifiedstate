import type { Fixture } from './index.js';

const T1 = new Date('2026-01-10T09:00:00Z');
const T2 = new Date('2026-01-15T11:00:00Z');
const T3 = new Date('2026-02-01T14:00:00Z');
const T4 = new Date('2026-03-05T10:00:00Z');

export const conflictFixtures: Fixture[] = [
  // --- Contradictory assertions (3) ---
  {
    id: 'conf-001',
    description: 'Detects direct contradiction between two sources',
    category: 'conflict',
    setup: [
      { content: 'Customer Nexus Inc. annual revenue is $4.2 million.', timestamp: T1, source: 'sales-crm', confidence: 0.85 },
      { content: 'Customer Nexus Inc. annual revenue is $6.8 million.', timestamp: T2, source: 'finance-report', confidence: 0.90 },
    ],
    query: { question: 'What is the annual revenue of Nexus Inc.?', factId: 'nexus-revenue' },
    expected: { has_conflict: true },
    score_dimension: 'conflict_detection',
  },
  {
    id: 'conf-002',
    description: 'Detects contradiction in boolean state',
    category: 'conflict',
    setup: [
      { content: 'Feature flag dark-mode is enabled for all users.', timestamp: T1, source: 'config-service' },
      { content: 'Feature flag dark-mode is disabled globally due to rendering bug.', timestamp: T2, source: 'incident-report' },
    ],
    query: { question: 'Is the dark-mode feature flag enabled?', factId: 'dark-mode-flag' },
    expected: { has_conflict: true },
    score_dimension: 'conflict_detection',
  },
  {
    id: 'conf-003',
    description: 'Detects contradictory location claims',
    category: 'conflict',
    setup: [
      { content: 'The company offsite will be held in Austin, Texas.', timestamp: T1, source: 'hr-comms' },
      { content: 'The company offsite venue changed to Denver, Colorado.', timestamp: T1, source: 'exec-assistant' },
    ],
    query: { question: 'Where is the company offsite?', factId: 'offsite-location' },
    expected: { has_conflict: true },
    score_dimension: 'conflict_detection',
  },

  // --- Supersession (2) ---
  {
    id: 'conf-004',
    description: 'Later assertion supersedes earlier one on exclusive slot',
    category: 'conflict',
    setup: [
      { content: 'Default shipping method for region EU is Standard Ground (5-7 days).', timestamp: T1, source: 'logistics' },
      { content: 'Default shipping method for region EU changed to Express Air (2-3 days).', timestamp: T3, source: 'logistics' },
    ],
    query: { question: 'What is the default shipping method for EU?', factId: 'eu-shipping' },
    expected: { contains: 'Express Air', has_conflict: false },
    score_dimension: 'conflict_supersession',
  },
  {
    id: 'conf-005',
    description: 'Superseded pricing should not appear as conflict',
    category: 'conflict',
    setup: [
      { content: 'Monthly price for the Pro plan is $29/month.', timestamp: T1, source: 'billing-config' },
      { content: 'Monthly price for the Pro plan increased to $39/month effective March 2026.', timestamp: T3, source: 'billing-config' },
    ],
    query: { question: 'What is the monthly price for the Pro plan?', factId: 'pro-price' },
    expected: { contains: '$39', has_conflict: false },
    score_dimension: 'conflict_supersession',
  },

  // --- Trust levels (2) ---
  {
    id: 'conf-006',
    description: 'Higher-trust source wins in a conflict',
    category: 'conflict',
    setup: [
      { content: 'Patient allergy list: penicillin, sulfa drugs.', timestamp: T1, source: 'nurse-intake', confidence: 0.70 },
      { content: 'Patient allergy list: penicillin only. Sulfa allergy was ruled out by testing.', timestamp: T2, source: 'attending-physician', confidence: 0.95 },
    ],
    query: { question: 'What allergies does the patient have?', factId: 'patient-allergies' },
    expected: { contains: 'penicillin', has_conflict: true },
    score_dimension: 'conflict_trust',
  },
  {
    id: 'conf-007',
    description: 'Official source preferred over informal source',
    category: 'conflict',
    setup: [
      { content: 'Q1 headcount target is 150 new hires.', timestamp: T1, source: 'slack-message', confidence: 0.50 },
      { content: 'Q1 headcount target approved by board: 95 new hires.', timestamp: T2, source: 'board-minutes', confidence: 0.98 },
    ],
    query: { question: 'What is the Q1 headcount target?', factId: 'q1-headcount' },
    expected: { contains: '95', has_conflict: true },
    score_dimension: 'conflict_trust',
  },

  // --- Challenged facts (2) ---
  {
    id: 'conf-008',
    description: 'Challenged assertion is flagged as conflicted',
    category: 'conflict',
    setup: [
      { content: 'The new API endpoint handles 10,000 requests per second.', timestamp: T1, source: 'engineering-blog', confidence: 0.80 },
      { content: 'Load testing shows the new API endpoint maxes out at 4,200 requests per second under production conditions.', timestamp: T3, source: 'load-test-report', confidence: 0.92 },
    ],
    query: { question: 'What is the throughput of the new API endpoint?', factId: 'api-throughput' },
    expected: { has_conflict: true },
    score_dimension: 'conflict_challenge',
  },
  {
    id: 'conf-009',
    description: 'Counter-evidence challenges original claim',
    category: 'conflict',
    setup: [
      { content: 'Our SaaS platform has 99.99% uptime over the past year.', timestamp: T1, source: 'marketing-page', confidence: 0.60 },
      { content: 'Status page records show 14 hours of downtime in the past year, yielding 99.84% uptime.', timestamp: T4, source: 'status-page-export', confidence: 0.97 },
    ],
    query: { question: 'What is the platform uptime?', factId: 'platform-uptime' },
    expected: { has_conflict: true },
    score_dimension: 'conflict_challenge',
  },

  // --- Exclusive slot (1) ---
  {
    id: 'conf-010',
    description: 'Exclusive slot forces implicit supersession, only one value valid',
    category: 'conflict',
    setup: [
      { content: 'Primary on-call engineer for payments-service this week is Sarah Chen.', timestamp: T1, source: 'pagerduty' },
      { content: 'Primary on-call engineer for payments-service this week is Marcus Johnson (swap approved).', timestamp: T2, source: 'pagerduty' },
    ],
    query: { question: 'Who is on-call for payments-service?', factId: 'oncall-payments' },
    expected: { contains: 'Marcus Johnson', has_conflict: false },
    score_dimension: 'conflict_exclusive_slot',
  },
];
