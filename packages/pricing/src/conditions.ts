// Typed, versioned markup-condition schema (v1) + matcher.
// Validated with zod on read so a malformed condition fails loudly.

import { z } from 'zod';
import type { ItemType, MarkupCondition } from './types';

export const itemTypeSchema = z.enum(['transport', 'accommodation', 'activity']);

export const markupConditionSchema = z
  .object({
    v: z.literal(1),
    itemTypeIn: z.array(itemTypeSchema).nonempty().optional(),
  })
  .strict();

export interface ConditionContext {
  itemType: ItemType;
}

/** Validate an untrusted condition object. Throws ZodError on mismatch. */
export function validateCondition(cond: unknown): MarkupCondition {
  return markupConditionSchema.parse(cond);
}

/** AND across all present matchers. Undefined condition always matches. */
export function matchesCondition(cond: MarkupCondition | undefined, ctx: ConditionContext): boolean {
  if (!cond) return true;
  if (cond.itemTypeIn && !cond.itemTypeIn.includes(ctx.itemType)) return false;
  return true;
}
