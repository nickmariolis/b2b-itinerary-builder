import type { ItemType, Money } from '@b2b/pricing';

/** An item placed on the itinerary canvas. day_index is the spine (PLAN H1: a
 *  full route/segment dimension is a later milestone). */
export interface BuilderItem {
  id: string;
  dayIndex: number;
  type: ItemType;
  title: string;
  subtitle?: string;
  netCost: Money;
}

/** Which day + slot the search panel is currently filling. */
export interface AddContext {
  dayIndex: number;
  type: ItemType;
}

export const ITEM_TYPE_LABEL: Record<ItemType, string> = {
  transport: 'Transport',
  accommodation: 'Stay',
  activity: 'Activity',
};

/** sessionStorage key for handing a built proposal to the dev preview route. */
export const PROPOSAL_PREVIEW_KEY = 'b2b:proposal-preview';
