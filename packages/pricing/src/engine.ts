// priceItinerary — the pure, deterministic pricing engine (M1).
// No I/O, no clock, no randomness. Same input → same output, always.

import type {
  AppliedRule,
  CompositionMode,
  CurrencyCode,
  ItineraryItemInput,
  MarkupRule,
  PricedItem,
  PricingInput,
  PricingResult,
  RoundingMode,
  WarningCode,
} from './types';
import {
  PricingError,
  assertSameCurrency,
  money,
  percentMicro,
  roundMicroToMinor,
  toMicro,
} from './money';
import { matchesCondition, validateCondition } from './conditions';

function roundingFor(
  currency: CurrencyCode,
  rounding: PricingInput['rounding'],
): RoundingMode {
  return rounding?.[currency] ?? 'HALF_UP';
}

/** Rules whose scope + conditions match the item, in deterministic apply order. */
function applicableRules(rules: MarkupRule[], item: ItineraryItemInput): MarkupRule[] {
  return rules
    .filter((r) => {
      const scopeMatch = r.scope === item.type || r.scope === 'global';
      if (!scopeMatch) return false;
      const cond = r.conditions ? validateCondition(r.conditions) : undefined;
      return matchesCondition(cond, { itemType: item.type });
    })
    .sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
      if (a.id !== b.id) return a.id < b.id ? -1 : 1;
      return 0;
    });
}

function priceWithRules(
  item: ItineraryItemInput,
  rules: MarkupRule[],
  mode: CompositionMode,
  rmode: RoundingMode,
  currency: CurrencyCode,
): PricedItem {
  const netMicro = toMicro(item.netCost.amount);
  const applied: AppliedRule[] = [];

  let runningBase = netMicro; // used by sequential
  let totalContribMicro = 0n;

  for (const rule of rules) {
    let contribMicro: bigint;
    if (rule.kind === 'percent') {
      const baseForPercent = mode === 'sequential' ? runningBase : netMicro;
      contribMicro = percentMicro(baseForPercent, rule.value);
    } else {
      // flat: integer minor units in the itinerary currency
      if (!Number.isInteger(rule.value)) {
        throw new PricingError(`Flat markup value must be integer minor units, got ${rule.value}`);
      }
      contribMicro = toMicro(rule.value);
    }

    totalContribMicro += contribMicro;
    if (mode === 'sequential') runningBase += contribMicro;

    applied.push({
      ruleId: rule.id,
      kind: rule.kind,
      contribution: money(roundMicroToMinor(contribMicro, rmode), currency),
    });
  }

  const sellAmount = roundMicroToMinor(netMicro + totalContribMicro, rmode);
  const markupAmount = sellAmount - item.netCost.amount;

  return {
    id: item.id,
    type: item.type,
    netCost: item.netCost,
    appliedRules: applied,
    markup: money(markupAmount, currency),
    sell: money(sellAmount, currency),
    status: 'PRICED',
    warnings: [],
  };
}

function priceOverride(item: ItineraryItemInput, currency: CurrencyCode): PricedItem {
  const lock = item.priceLock!;
  assertSameCurrency(lock.sell.currency, currency);
  const sellAmount = lock.sell.amount;
  if (!Number.isInteger(sellAmount)) {
    throw new PricingError(`Locked sell must be integer minor units, got ${sellAmount}`);
  }
  const warnings: WarningCode[] = [];
  if (sellAmount < item.netCost.amount) warnings.push('BELOW_NET');

  return {
    id: item.id,
    type: item.type,
    netCost: item.netCost,
    appliedRules: [],
    markup: money(sellAmount - item.netCost.amount, currency),
    sell: money(sellAmount, currency),
    status: 'OVERRIDDEN',
    warnings,
  };
}

function priceItem(
  item: ItineraryItemInput,
  rules: MarkupRule[],
  mode: CompositionMode,
  rmode: RoundingMode,
  currency: CurrencyCode,
): PricedItem {
  assertSameCurrency(item.netCost.currency, currency);

  if (item.priceLock) return priceOverride(item, currency);

  const matched = applicableRules(rules, item);
  if (matched.length === 0) {
    // D1: never sell at net silently.
    return {
      id: item.id,
      type: item.type,
      netCost: item.netCost,
      appliedRules: [],
      markup: null,
      sell: null,
      status: 'MISSING_MARKUP',
      warnings: ['MISSING_MARKUP'],
    };
  }
  return priceWithRules(item, matched, mode, rmode, currency);
}

export function priceItinerary(input: PricingInput): PricingResult {
  const { currency } = input;
  const mode: CompositionMode = input.compositionMode ?? 'sequential';
  const rmode = roundingFor(currency, input.rounding);

  // Validate flat-rule currency assumption up front is implicit: flat rules carry
  // no currency and are treated as itinerary-currency minor units.

  const items = input.items.map((item) => priceItem(item, input.markupRules, mode, rmode, currency));

  const netTotal = items.reduce((sum, i) => sum + i.netCost.amount, 0);
  const complete = items.every((i) => i.sell !== null);

  let sellTotal: number | null = null;
  let markupTotal: number | null = null;
  if (complete) {
    sellTotal = items.reduce((sum, i) => sum + (i.sell as { amount: number }).amount, 0);
    markupTotal = sellTotal - netTotal;
  }

  const warnSet = new Set<WarningCode>();
  for (const i of items) for (const w of i.warnings) warnSet.add(w);

  return {
    currency,
    items,
    totals: {
      net: money(netTotal, currency),
      markup: markupTotal === null ? null : money(markupTotal, currency),
      sell: sellTotal === null ? null : money(sellTotal, currency),
    },
    complete,
    warnings: [...warnSet],
  };
}
