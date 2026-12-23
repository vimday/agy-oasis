import { z } from 'zod';

export * from './market-helpers.js';

export const MarketQuoteSchema = z.object({
  symbol: z.string().min(1).max(18),
  label: z.string().default(''),
  zhLabel: z.string().default(''),
  kind: z.enum(['index', 'crypto', 'equity', 'commodity']).default('equity'),
  currency: z.string().default(''),
  price: z.number().finite(),
  change: z.number().finite().nullable().default(null),
  changePct: z.number().finite().nullable().default(null),
  source: z.string().default(''),
  updatedAt: z.number().int().nonnegative(),
});

export const MarketSnapshotSchema = z.object({
  updatedAt: z.number().int().nonnegative().default(0),
  items: z.array(MarketQuoteSchema).default([]),
});
