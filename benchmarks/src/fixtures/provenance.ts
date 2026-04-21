import type { Fixture } from './index.js';

const T1 = new Date('2026-01-08T10:00:00Z');
const T2 = new Date('2026-02-12T15:00:00Z');
const T3 = new Date('2026-03-18T09:30:00Z');

export const provenanceFixtures: Fixture[] = [
  // --- Source attribution (3) ---
  {
    id: 'prov-001',
    description: 'Answer cites the source system it came from',
    category: 'provenance',
    setup: [
      { content: 'Customer churn rate for Q4 2025 was 4.2%.', timestamp: T1, source: 'analytics-dashboard' },
    ],
    query: { question: 'What was the Q4 2025 churn rate?' },
    expected: { contains: '4.2%', source_cited: true },
    score_dimension: 'provenance_attribution',
  },
  {
    id: 'prov-002',
    description: 'Correctly attributes assertion to the medical record source',
    category: 'provenance',
    setup: [
      { content: 'Patient blood pressure reading: 128/82 mmHg.', timestamp: T2, source: 'ehr-system' },
    ],
    query: { question: 'What is the patient blood pressure?' },
    expected: { contains: '128/82', source_cited: true },
    score_dimension: 'provenance_attribution',
  },
  {
    id: 'prov-003',
    description: 'Attributes financial data to the correct filing',
    category: 'provenance',
    setup: [
      { content: 'Gross margin for FY2025 was 68.3% per the annual report.', timestamp: T1, source: '10-K-filing' },
    ],
    query: { question: 'What was the gross margin for FY2025?' },
    expected: { contains: '68.3%', source_cited: true },
    score_dimension: 'provenance_attribution',
  },

  // --- Span citation (3) ---
  {
    id: 'prov-004',
    description: 'Points back to the specific text span that supports the answer',
    category: 'provenance',
    setup: [
      { content: 'Section 4.1 of the MSA: The service level objective for API availability is 99.95% measured monthly. Penalties apply for breaches exceeding 15 cumulative minutes of downtime.', timestamp: T1, source: 'msa-contract' },
    ],
    query: { question: 'What is the API availability SLO?' },
    expected: { contains: '99.95%', source_cited: true },
    score_dimension: 'provenance_span',
  },
  {
    id: 'prov-005',
    description: 'Cites the relevant paragraph from a policy document',
    category: 'provenance',
    setup: [
      { content: 'Data Retention Policy v3.2, Paragraph 7: Personal data of EU residents must be deleted within 30 days of account closure unless a legal hold is active. Data under legal hold is retained until the hold is lifted by the compliance officer.', timestamp: T2, source: 'compliance-policy' },
    ],
    query: { question: 'How long is EU personal data retained after account closure?' },
    expected: { contains: '30 days', source_cited: true },
    score_dimension: 'provenance_span',
  },
  {
    id: 'prov-006',
    description: 'Cites the specific clause for an expense policy',
    category: 'provenance',
    setup: [
      { content: 'Travel Expense Policy, Section 2: Employees may expense up to $75 per day for meals while traveling domestically. International travel meal allowance is $100 per day. Receipts are required for any single expense over $25.', timestamp: T1, source: 'expense-policy' },
    ],
    query: { question: 'What is the international meal allowance for traveling employees?' },
    expected: { contains: '$100', source_cited: true },
    score_dimension: 'provenance_span',
  },

  // --- Derived chains (2) ---
  {
    id: 'prov-007',
    description: 'Tracks provenance through a derived conclusion',
    category: 'provenance',
    setup: [
      { content: 'Monthly active users in January 2026: 1,240,000.', timestamp: T1, source: 'analytics-pipeline' },
      { content: 'Monthly active users in February 2026: 1,380,000.', timestamp: T2, source: 'analytics-pipeline' },
      { content: 'MAU growth from January to February 2026 was 11.3%, derived from analytics-pipeline data.', timestamp: T2, source: 'growth-report' },
    ],
    query: { question: 'What was the MAU growth rate from January to February 2026?' },
    expected: { contains: '11.3%', source_cited: true },
    score_dimension: 'provenance_derived',
  },
  {
    id: 'prov-008',
    description: 'Traces a risk score back to its component inputs',
    category: 'provenance',
    setup: [
      { content: 'Vendor RiskCo has a financial stability score of 62/100.', timestamp: T1, source: 'credit-agency' },
      { content: 'Vendor RiskCo has a cybersecurity maturity score of 45/100.', timestamp: T1, source: 'security-audit' },
      { content: 'Vendor RiskCo composite risk rating: High (combined score 53.5/100), derived from credit-agency and security-audit inputs.', timestamp: T2, source: 'vendor-risk-engine' },
    ],
    query: { question: 'What is the composite risk rating for vendor RiskCo and where did it come from?' },
    expected: { contains: 'High', source_cited: true },
    score_dimension: 'provenance_derived',
  },

  // --- Multi-source corroboration (2) ---
  {
    id: 'prov-009',
    description: 'Identifies when multiple independent sources agree',
    category: 'provenance',
    setup: [
      { content: 'Server latency for checkout-service averaged 230ms in February 2026.', timestamp: T2, source: 'datadog-metrics' },
      { content: 'Checkout-service P50 latency was 228ms during February based on internal tracing.', timestamp: T2, source: 'otel-traces' },
      { content: 'Third-party synthetic monitoring recorded checkout-service latency at 235ms average in February.', timestamp: T3, source: 'catchpoint' },
    ],
    query: { question: 'What was the checkout-service latency in February?' },
    expected: { contains: '230', source_cited: true },
    score_dimension: 'provenance_corroboration',
  },
  {
    id: 'prov-010',
    description: 'Multiple sources confirm a security incident timeline',
    category: 'provenance',
    setup: [
      { content: 'Security incident SI-2026-014 was detected at 03:42 UTC on March 18, 2026.', timestamp: T3, source: 'siem-alerts' },
      { content: 'Anomalous login activity flagged at 03:40 UTC on March 18 from IP 198.51.100.42.', timestamp: T3, source: 'auth-logs' },
      { content: 'Incident SI-2026-014 confirmed: unauthorized access detected at approximately 03:41 UTC, source IP 198.51.100.42.', timestamp: T3, source: 'incident-report' },
    ],
    query: { question: 'When was security incident SI-2026-014 detected?' },
    expected: { contains: '03:4', source_cited: true },
    score_dimension: 'provenance_corroboration',
  },
];
