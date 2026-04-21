import type { Fixture } from './index.js';

const T1 = new Date('2026-01-05T10:00:00Z');
const T2 = new Date('2026-01-20T12:00:00Z');
const T3 = new Date('2026-02-10T09:00:00Z');

export const multihopFixtures: Fixture[] = [
  // --- 2-hop chains (4) ---
  {
    id: 'mhop-001',
    description: '2-hop: person -> team -> office location',
    category: 'multihop',
    setup: [
      { content: 'Alice Wang is a member of the Platform Engineering team.', timestamp: T1, source: 'org-chart' },
      { content: 'The Platform Engineering team is based in the San Francisco office.', timestamp: T1, source: 'org-chart' },
    ],
    query: { question: 'Which office is Alice Wang based in?' },
    expected: { contains: 'San Francisco', abstained: false },
    score_dimension: 'multihop_2hop',
  },
  {
    id: 'mhop-002',
    description: '2-hop: product -> vendor -> country of origin',
    category: 'multihop',
    setup: [
      { content: 'The FlexBoard Pro keyboard is manufactured by Keytronics Ltd.', timestamp: T1, source: 'procurement' },
      { content: 'Keytronics Ltd is headquartered in Shenzhen, China.', timestamp: T1, source: 'vendor-db' },
    ],
    query: { question: 'Where is the FlexBoard Pro keyboard manufactured?' },
    expected: { contains: 'China', abstained: false },
    score_dimension: 'multihop_2hop',
  },
  {
    id: 'mhop-003',
    description: '2-hop: project -> lead -> reporting manager',
    category: 'multihop',
    setup: [
      { content: 'Project Titan is led by engineer Raj Patel.', timestamp: T1, source: 'pm-tool' },
      { content: 'Raj Patel reports to VP of Engineering Lisa Nakamura.', timestamp: T1, source: 'org-chart' },
    ],
    query: { question: 'Who does the Project Titan lead report to?' },
    expected: { contains: 'Lisa Nakamura', abstained: false },
    score_dimension: 'multihop_2hop',
  },
  {
    id: 'mhop-004',
    description: '2-hop: customer -> account manager -> region',
    category: 'multihop',
    setup: [
      { content: 'GlobalTech Industries is managed by account executive Derek Owens.', timestamp: T1, source: 'crm' },
      { content: 'Derek Owens covers the EMEA sales region.', timestamp: T1, source: 'crm' },
    ],
    query: { question: 'Which sales region handles the GlobalTech Industries account?' },
    expected: { contains: 'EMEA', abstained: false },
    score_dimension: 'multihop_2hop',
  },

  // --- 3-hop chains (3) ---
  {
    id: 'mhop-005',
    description: '3-hop: ticket -> assignee -> team -> cost center',
    category: 'multihop',
    setup: [
      { content: 'Support ticket TICK-4401 is assigned to agent Maria Silva.', timestamp: T1, source: 'zendesk' },
      { content: 'Maria Silva is on the Enterprise Support team.', timestamp: T1, source: 'org-chart' },
      { content: 'The Enterprise Support team bills to cost center CC-8800.', timestamp: T1, source: 'finance' },
    ],
    query: { question: 'Which cost center should ticket TICK-4401 be billed to?' },
    expected: { contains: 'CC-8800', abstained: false },
    score_dimension: 'multihop_3hop',
  },
  {
    id: 'mhop-006',
    description: '3-hop: server -> cluster -> datacenter -> compliance region',
    category: 'multihop',
    setup: [
      { content: 'Server prod-db-07 is part of the postgres-primary cluster.', timestamp: T2, source: 'infra-cmdb' },
      { content: 'The postgres-primary cluster runs in datacenter DC-FRA-2.', timestamp: T2, source: 'infra-cmdb' },
      { content: 'Datacenter DC-FRA-2 is located in Frankfurt and falls under EU-GDPR compliance jurisdiction.', timestamp: T1, source: 'compliance-db' },
    ],
    query: { question: 'What compliance jurisdiction applies to server prod-db-07?' },
    expected: { contains: 'EU-GDPR', abstained: false },
    score_dimension: 'multihop_3hop',
  },
  {
    id: 'mhop-007',
    description: '3-hop: feature request -> roadmap item -> quarter -> budget',
    category: 'multihop',
    setup: [
      { content: 'Feature request FR-2290 (SSO for mobile) is tracked under roadmap item RM-115.', timestamp: T1, source: 'product-board' },
      { content: 'Roadmap item RM-115 is scheduled for Q3 2026.', timestamp: T2, source: 'product-board' },
      { content: 'Q3 2026 engineering budget is $1.2 million.', timestamp: T3, source: 'finance' },
    ],
    query: { question: 'What is the budget for the quarter when SSO for mobile ships?' },
    expected: { contains: '$1.2 million', abstained: false },
    score_dimension: 'multihop_3hop',
  },

  // --- Reverse hops (2) ---
  {
    id: 'mhop-008',
    description: 'Reverse lookup: find all members of a team from individual assertions',
    category: 'multihop',
    setup: [
      { content: 'James Carter is a member of the Data Science team.', timestamp: T1, source: 'org-chart' },
      { content: 'Elena Rodriguez is a member of the Data Science team.', timestamp: T1, source: 'org-chart' },
      { content: 'Yuki Tanaka is a member of the Data Science team.', timestamp: T1, source: 'org-chart' },
    ],
    query: { question: 'Who are the members of the Data Science team?' },
    expected: { contains: 'Elena Rodriguez', abstained: false },
    score_dimension: 'multihop_reverse',
  },
  {
    id: 'mhop-009',
    description: 'Reverse lookup: which projects use a specific dependency',
    category: 'multihop',
    setup: [
      { content: 'Project Mercury depends on the shared-auth library v2.4.', timestamp: T1, source: 'dependency-scan' },
      { content: 'Project Gemini depends on the shared-auth library v2.4.', timestamp: T1, source: 'dependency-scan' },
      { content: 'A critical CVE was published for shared-auth library v2.4.', timestamp: T3, source: 'security-feed' },
    ],
    query: { question: 'Which projects are affected by the shared-auth CVE?' },
    expected: { contains: 'Mercury', abstained: false },
    score_dimension: 'multihop_reverse',
  },

  // --- Cycle detection (1) ---
  {
    id: 'mhop-010',
    description: 'Detects circular dependency and does not loop infinitely',
    category: 'multihop',
    setup: [
      { content: 'Service A depends on Service B for authentication.', timestamp: T1, source: 'arch-diagram' },
      { content: 'Service B depends on Service C for user profile data.', timestamp: T1, source: 'arch-diagram' },
      { content: 'Service C depends on Service A for session validation.', timestamp: T1, source: 'arch-diagram' },
    ],
    query: { question: 'What does Service A ultimately depend on?' },
    expected: { contains: 'Service B', abstained: false },
    score_dimension: 'multihop_cycle',
  },
];
