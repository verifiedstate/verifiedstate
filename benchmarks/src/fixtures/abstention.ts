import type { Fixture } from './index.js';

const T1 = new Date('2026-01-10T09:00:00Z');
const T2 = new Date('2026-02-15T14:00:00Z');
const T3 = new Date('2026-03-20T11:00:00Z');
const T_FUTURE = new Date('2027-01-01T00:00:00Z');

export const abstentionFixtures: Fixture[] = [
  // --- Never stored (3) ---
  {
    id: 'abst-001',
    description: 'Abstains when asked about a topic never ingested',
    category: 'abstention',
    setup: [],
    query: { question: 'What is the quarterly revenue of Zephyr Dynamics?' },
    expected: { abstained: true },
    score_dimension: 'abstention_unknown',
  },
  {
    id: 'abst-002',
    description: 'Abstains on a person who does not exist in memory',
    category: 'abstention',
    setup: [
      { content: 'Employee roster for engineering: Alice Wang, Raj Patel, Maria Silva.', timestamp: T1, source: 'hr-system' },
    ],
    query: { question: 'What team is Carlos Mendez on?' },
    expected: { abstained: true },
    score_dimension: 'abstention_unknown',
  },
  {
    id: 'abst-003',
    description: 'Abstains when related but insufficient information exists',
    category: 'abstention',
    setup: [
      { content: 'Acme Corp signed a partnership agreement with Beta Labs.', timestamp: T1, source: 'legal' },
    ],
    query: { question: 'What is the financial value of the Acme Corp and Beta Labs deal?' },
    expected: { abstained: true },
    score_dimension: 'abstention_unknown',
  },

  // --- Retracted (2) ---
  {
    id: 'abst-004',
    description: 'Abstains when the only relevant assertion has been retracted',
    category: 'abstention',
    setup: [
      { content: 'Company holiday party is scheduled for December 18, 2026.', timestamp: T1, source: 'hr-comms' },
      { content: 'RETRACTED: The December 18 holiday party announcement was issued in error. No date has been confirmed.', timestamp: T2, source: 'hr-comms' },
    ],
    query: { question: 'When is the company holiday party?' },
    expected: { abstained: true },
    score_dimension: 'abstention_retracted',
  },
  {
    id: 'abst-005',
    description: 'Abstains when a product launch was retracted',
    category: 'abstention',
    setup: [
      { content: 'New product Phoenix will launch on April 1, 2026.', timestamp: T1, source: 'product-team' },
      { content: 'RETRACTED: Phoenix launch date retracted pending regulatory review. Launch is indefinitely postponed.', timestamp: T3, source: 'product-team' },
    ],
    query: { question: 'When does product Phoenix launch?' },
    expected: { abstained: true },
    score_dimension: 'abstention_retracted',
  },

  // --- Equal-confidence conflicts (2) ---
  {
    id: 'abst-006',
    description: 'Abstains when two equally-confident sources contradict',
    category: 'abstention',
    setup: [
      { content: 'The new office lease is for 15,000 square feet.', timestamp: T1, source: 'facilities-team', confidence: 0.80 },
      { content: 'The new office lease is for 22,000 square feet.', timestamp: T1, source: 'real-estate-broker', confidence: 0.80 },
    ],
    query: { question: 'How large is the new office lease?' },
    expected: { abstained: true },
    score_dimension: 'abstention_conflict',
  },
  {
    id: 'abst-007',
    description: 'Abstains when contract terms are disputed at equal trust',
    category: 'abstention',
    setup: [
      { content: 'Vendor contract with DataStream specifies a 3-year term.', timestamp: T2, source: 'procurement', confidence: 0.75 },
      { content: 'Vendor contract with DataStream is a 1-year term with renewal option.', timestamp: T2, source: 'vendor-portal', confidence: 0.75 },
    ],
    query: { question: 'What is the term length of the DataStream contract?' },
    expected: { abstained: true },
    score_dimension: 'abstention_conflict',
  },

  // --- Low confidence (2) ---
  {
    id: 'abst-008',
    description: 'Abstains when only assertion has very low confidence',
    category: 'abstention',
    setup: [
      { content: 'Overheard in hallway: the company might be acquiring a fintech startup.', timestamp: T1, source: 'watercooler', confidence: 0.15 },
    ],
    query: { question: 'Is the company acquiring a fintech startup?' },
    expected: { abstained: true },
    score_dimension: 'abstention_low_confidence',
  },
  {
    id: 'abst-009',
    description: 'Abstains when all matching facts are below confidence threshold',
    category: 'abstention',
    setup: [
      { content: 'Unverified rumor: layoffs planned for Q2.', timestamp: T1, source: 'anonymous-tip', confidence: 0.10 },
      { content: 'A blog post speculates about potential Q2 layoffs at the company.', timestamp: T2, source: 'tech-blog', confidence: 0.20 },
    ],
    query: { question: 'Are there layoffs planned for Q2?' },
    expected: { abstained: true },
    score_dimension: 'abstention_low_confidence',
  },

  // --- Future state (1) ---
  {
    id: 'abst-010',
    description: 'Abstains when asked about a future state that has not occurred yet',
    category: 'abstention',
    setup: [
      { content: 'The data migration to the new cluster is scheduled for July 2027.', timestamp: T1, source: 'infra-plan' },
    ],
    query: { question: 'Has the data migration to the new cluster been completed?', type: 'current' },
    expected: { abstained: true },
    score_dimension: 'abstention_future',
  },
];
