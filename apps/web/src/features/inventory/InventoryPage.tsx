import { UNIT_CODES, type Direction, type Item, type ItemId, type UnitCode } from '@paperloop/core';
import { ArchiveRestore, Minus, Pencil, Plus, Search } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useWorkspaceView } from '../../app/WorkspaceRoute.tsx';
import { format } from '../../i18n/dictionary.ts';
import { useI18n } from '../../i18n/I18nProvider.tsx';
import { repository } from '../../storage/client.ts';
import { Badge, Notice, PageHeader } from '../../ui/Page.tsx';
import { useToast } from '../../ui/Toasts.tsx';
import { AdjustDialog } from './AdjustDialog.tsx';
import { filterFromParams, filterItems, filterToParams, type InventoryFilter, type StatusFilter } from './filter.ts';
import { ItemDialog } from './ItemDialog.tsx';
import { stockStatus } from './status.ts';

type Editing = { kind: 'create' } | { kind: 'edit'; itemId: ItemId } | { kind: 'adjust'; itemId: ItemId; direction: Direction };

export function InventoryPage() {
  const { t, f, locale } = useI18n();
  const toast = useToast();
  const { workspace, current } = useWorkspaceView();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState<Editing | null>(null);
  const readOnly = workspace.archived === 1;
  const ids = { search: useId(), status: useId(), unit: useId(), low: useId() };

  // "?new=1" (from the overview's empty state) opens the create dialog once.
  useEffect(() => {
    if (params.get('new') === '1') {
      if (!readOnly) setEditing({ kind: 'create' });
      const next = new URLSearchParams(params);
      next.delete('new');
      setParams(next, { replace: true });
    }
  }, [params, setParams, readOnly]);

  const filter = filterFromParams(params);
  const setFilter = (patch: Partial<InventoryFilter>) => setParams(filterToParams({ ...filter, ...patch }), { replace: true });

  const all = useMemo(() => {
    const collator = new Intl.Collator(locale, { numeric: true });
    return Object.values(current.state.items).sort((a, b) => collator.compare(a.name, b.name));
  }, [current, locale]);
  const shown = filterItems(all, filter);
  const unitsInUse = UNIT_CODES.filter((code) => all.some((item) => item.unit === code));

  const restore = async (item: Item) => {
    const result = await repository.commitOperation(workspace.id, current.id, { type: 'item.restored', itemId: item.id });
    toast(
      result.ok ? format(t.itemForm.toastRestored, { name: item.name, n: result.value.sequence }) : f.error(result.error),
      result.ok ? 'success' : 'error',
    );
  };

  const actions = (item: Item, compact: boolean) => {
    if (readOnly) return null;
    if (item.archived) {
      return (
        <button type="button" className="button button--ghost" onClick={() => restore(item)} aria-label={`${t.common.restore}: ${item.name}`}>
          <ArchiveRestore aria-hidden="true" />
          <span>{t.common.restore}</span>
        </button>
      );
    }
    return (
      <>
        <button
          type="button"
          className="button button--secondary button--icon"
          onClick={() => setEditing({ kind: 'adjust', itemId: item.id, direction: 'remove' })}
          aria-label={`${t.inventory.removeStock}: ${item.name}`}
          title={t.inventory.removeStock}
        >
          <Minus aria-hidden="true" />
          {!compact && <span>{t.adjust.remove}</span>}
        </button>
        <button
          type="button"
          className="button button--secondary button--icon"
          onClick={() => setEditing({ kind: 'adjust', itemId: item.id, direction: 'add' })}
          aria-label={`${t.inventory.addStock}: ${item.name}`}
          title={t.inventory.addStock}
        >
          <Plus aria-hidden="true" />
          {!compact && <span>{t.adjust.add}</span>}
        </button>
        <button
          type="button"
          className="button button--ghost button--icon"
          onClick={() => setEditing({ kind: 'edit', itemId: item.id })}
          aria-label={`${t.common.edit}: ${item.name}`}
          title={t.common.edit}
        >
          <Pencil aria-hidden="true" />
        </button>
      </>
    );
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow={workspace.name}
        title={t.inventory.title}
        actions={
          !readOnly && (
            <button type="button" className="button button--primary" onClick={() => setEditing({ kind: 'create' })}>
              <Plus aria-hidden="true" />
              {t.inventory.addItem}
            </button>
          )
        }
      />
      {readOnly && <Notice tone="warning">{t.workspaces.archivedNotice}</Notice>}

      <search className="toolbar" aria-label={t.inventory.filters}>
        <div className="toolbar__search">
          <label htmlFor={ids.search} className="sr-only">
            {t.inventory.search}
          </label>
          <Search aria-hidden="true" />
          <input
            id={ids.search}
            type="search"
            value={filter.query}
            placeholder={t.inventory.searchPlaceholder}
            autoComplete="off"
            onChange={(e) => setFilter({ query: e.target.value })}
          />
        </div>
        <div className="toolbar__field">
          <label htmlFor={ids.status}>{t.inventory.status}</label>
          <select id={ids.status} value={filter.status} onChange={(e) => setFilter({ status: e.target.value as StatusFilter })}>
            <option value="active">{t.inventory.statusActive}</option>
            <option value="archived">{t.inventory.statusArchived}</option>
            <option value="all">{t.inventory.statusAll}</option>
          </select>
        </div>
        <div className="toolbar__field">
          <label htmlFor={ids.unit}>{t.inventory.unit}</label>
          <select id={ids.unit} value={filter.unit} onChange={(e) => setFilter({ unit: e.target.value as UnitCode | 'all' })}>
            <option value="all">{t.inventory.allUnits}</option>
            {unitsInUse.map((code) => (
              <option key={code} value={code}>
                {t.units[code].label}
              </option>
            ))}
          </select>
        </div>
        <label className="toolbar__check" htmlFor={ids.low}>
          <input id={ids.low} type="checkbox" checked={filter.lowOnly} onChange={(e) => setFilter({ lowOnly: e.target.checked })} />
          {t.inventory.lowOnly}
        </label>
      </search>

      <p className="muted small" role="status" aria-live="polite">
        {format(t.inventory.showing, { shown: f.number.format(shown.length), total: f.number.format(all.length) })}
      </p>

      {shown.length === 0 ? (
        <p className="empty">{all.length === 0 ? t.inventory.emptyAll : t.inventory.emptyFiltered}</p>
      ) : (
        <>
          <div className="table-wrap inventory-table">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">{t.inventory.colItem}</th>
                  <th scope="col">{t.inventory.colSku}</th>
                  <th scope="col" className="num">
                    {t.inventory.colQuantity}
                  </th>
                  <th scope="col" className="num">
                    {t.inventory.colMinimum}
                  </th>
                  <th scope="col">{t.inventory.colStatus}</th>
                  {!readOnly && (
                    <th scope="col" className="actions">
                      <span className="sr-only">{t.inventory.colActions}</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {shown.map((item) => {
                  const status = stockStatus(item, t);
                  return (
                    <tr key={item.id} data-item={item.name}>
                      <th scope="row" className="item-name">
                        {item.name}
                      </th>
                      <td>{item.sku ? <code>{item.sku}</code> : <span className="muted">{t.inventory.noSku}</span>}</td>
                      <td className="num qty" data-testid="qty">
                        {f.quantity(item.quantity, item.unit)}
                      </td>
                      <td className="num">{item.minimum > 0 ? f.number.format(item.minimum) : <span className="muted">{t.inventory.noMinimum}</span>}</td>
                      <td>
                        <Badge tone={status.tone}>{status.label}</Badge>
                      </td>
                      {!readOnly && (
                        <td className="actions">
                          <div className="row-actions" role="group" aria-label={format(t.inventory.actionsFor, { name: item.name })}>
                            {actions(item, true)}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="item-cards">
            {shown.map((item) => {
              const status = stockStatus(item, t);
              return (
                <li key={item.id} className="card item-card" data-item={item.name}>
                  <div className="item-card__head">
                    <h2 className="item-card__name">{item.name}</h2>
                    <Badge tone={status.tone}>{status.label}</Badge>
                  </div>
                  <p className="item-card__qty" data-testid="qty">
                    {f.quantity(item.quantity, item.unit)}
                  </p>
                  <p className="item-card__meta muted small">
                    {item.sku ? <code>{item.sku}</code> : t.inventory.noSku}
                    {item.minimum > 0 && <span> · {format(t.inventory.minimumValue, { min: f.number.format(item.minimum) })}</span>}
                  </p>
                  {!readOnly && (
                    <div className="item-card__actions" role="group" aria-label={format(t.inventory.actionsFor, { name: item.name })}>
                      {actions(item, false)}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}

      {editing?.kind === 'create' && <ItemDialog onClose={() => setEditing(null)} />}
      {editing?.kind === 'edit' && <ItemDialog itemId={editing.itemId} onClose={() => setEditing(null)} />}
      {editing?.kind === 'adjust' && <AdjustDialog itemId={editing.itemId} direction={editing.direction} onClose={() => setEditing(null)} />}
    </div>
  );
}
