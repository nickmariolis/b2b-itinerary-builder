'use client';

import type { ItemType, PricedItem } from '@b2b/pricing';
import type { AddContext, BuilderItem } from '@/lib/builder-types';
import { ITEM_TYPE_LABEL } from '@/lib/builder-types';
import { formatMoney } from '@/lib/format';

const ADD_TYPES: ItemType[] = ['transport', 'accommodation', 'activity'];

export function DayCanvas({
  dayCount,
  items,
  priced,
  showMargin,
  active,
  onAdd,
  onRemove,
  onAddDay,
}: {
  dayCount: number;
  items: BuilderItem[];
  priced: Map<string, PricedItem>;
  showMargin: boolean;
  active: AddContext | null;
  onAdd: (ctx: AddContext) => void;
  onRemove: (id: string) => void;
  onAddDay: () => void;
}) {
  return (
    <div style={{ padding: '24px', overflowY: 'auto' }}>
      {Array.from({ length: dayCount }, (_, day) => {
        const dayItems = items.filter((i) => i.dayIndex === day);
        return (
          <section key={day} style={{ marginBottom: 28 }}>
            <h2 style={{ fontSize: 14, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.6, margin: '0 0 12px' }}>
              Day {day + 1}
            </h2>

            {dayItems.length === 0 && (
              <div style={{ color: 'var(--muted)', fontSize: 13, padding: '8px 0 16px' }}>
                No items yet — add transport, a stay, or an activity.
              </div>
            )}

            {dayItems.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                priced={priced.get(item.id)}
                showMargin={showMargin}
                onRemove={() => onRemove(item.id)}
              />
            ))}

            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              {ADD_TYPES.map((type) => {
                const isActive = active?.dayIndex === day && active.type === type;
                return (
                  <button
                    key={type}
                    onClick={() => onAdd({ dayIndex: day, type })}
                    style={{
                      background: isActive ? 'var(--accent)' : 'transparent',
                      color: isActive ? '#fff' : 'var(--accent)',
                      border: '1px dashed var(--line)',
                      borderRadius: 8,
                      padding: '6px 12px',
                      fontSize: 13,
                      cursor: 'pointer',
                    }}
                  >
                    + {ITEM_TYPE_LABEL[type]}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}

      <button
        onClick={onAddDay}
        style={{ background: 'transparent', color: 'var(--muted)', border: '1px dashed var(--line)', borderRadius: 8, padding: '8px 14px', cursor: 'pointer', fontSize: 13 }}
      >
        + Add day
      </button>
    </div>
  );
}

function ItemCard({
  item,
  priced,
  showMargin,
  onRemove,
}: {
  item: BuilderItem;
  priced: PricedItem | undefined;
  showMargin: boolean;
  onRemove: () => void;
}) {
  const missing = !priced || priced.status === 'MISSING_MARKUP';
  return (
    <div
      style={{
        background: 'var(--panel)',
        border: '1px solid var(--line)',
        borderRadius: 10,
        padding: '12px 14px',
        marginBottom: 10,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase' }}>{ITEM_TYPE_LABEL[item.type]}</div>
        <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</div>
        {item.subtitle && <div style={{ fontSize: 13, color: 'var(--muted)' }}>{item.subtitle}</div>}
      </div>

      <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
        {showMargin && (
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
            net {formatMoney(item.netCost)}
            {priced?.markup && <> · +{formatMoney(priced.markup)}</>}
          </div>
        )}
        <div style={{ fontWeight: 700, color: missing ? '#f6b66b' : 'var(--text)' }}>
          {missing ? 'no markup' : formatMoney(priced!.sell)}
        </div>
        <button onClick={onRemove} style={{ background: 'transparent', border: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: 12, marginTop: 4 }}>
          Remove
        </button>
      </div>
    </div>
  );
}
