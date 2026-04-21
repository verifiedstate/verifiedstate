import { brands, type BrandKey } from './brands';

export function detectBrandFromHost(hostname: string): BrandKey {
  if (hostname.includes('proofmeter.com')) return 'proofmeter';
  return 'verifiedstate';
}
