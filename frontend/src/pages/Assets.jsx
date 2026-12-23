import React, { useMemo } from 'react';
import { rupiah } from '@/lib/rupiah';

export function Assets({ data, onNavigate }) {
  const typeNames = useMemo(
    () => new Map(data.asset_types.map(t => [t.id, t.name])),
    [data.asset_types]
  );

  const totalBalance = useMemo(
    () => data.assets.reduce((sum, a) => sum + a.balance, 0),
    [data.assets]
  );

  const grouped = useMemo(() => {
    const sections = data.asset_groups
      .map(g => {
        const items = data.assets.filter(a => a.group_id === g.id);
        return { id: g.id, name: g.name, items, total: items.reduce((s, a) => s + a.balance, 0) };
      })
      .filter(s => s.items.length > 0);
    const ungrouped = data.assets.filter(a => a.group_id === null);
    if (ungrouped.length > 0) {
      sections.push({
        id: 'none',
        name: 'Tanpa grup',
        items: ungrouped,
        total: ungrouped.reduce((s, a) => s + a.balance, 0),
      });
    }
    return sections;
  }, [data.assets, data.asset_groups]);

  const byType = useMemo(() => {
    const positiveTotal = data.assets.reduce((s, a) => s + Math.max(0, a.balance), 0);
    return data.asset_types
      .map(t => {
        const items = data.assets.filter(a => a.type_id === t.id);
        const total = items.reduce((s, a) => s + a.balance, 0);
        const share = positiveTotal > 0 && total > 0 ? Math.round((total / positiveTotal) * 100) : 0;
        return { id: t.id, name: t.name, count: items.length, total, share };
      })
      .filter(t => t.count > 0);
  }, [data.assets, data.asset_types]);

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h1>Aset</h1>
          <p className="muted">Sisa saldo di rekening, e-wallet, tunai, dan aset lainnya.</p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => onNavigate('kelola-aset')}>
          Kelola aset
        </button>
      </div>

      {data.assets.length === 0 ? (
        <section className="panel empty-state">
          <h2>Belum ada aset</h2>
          <p className="muted">
            Tambahkan rekening bank, e-wallet, atau tunai di Kelola Aset untuk mulai memantau saldo.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => onNavigate('kelola-aset')}>
            Tambah aset pertama
          </button>
        </section>
      ) : (
        <>
          <section className="panel hero-balance">
            <div className="hero-primary">
              <span className="eyebrow-text">Total saldo ({data.assets.length} aset)</span>
              <strong className={`hero-amount tabular${totalBalance < 0 ? ' text-red' : ''}`}>
                {rupiah(totalBalance)}
              </strong>
            </div>
          </section>

          <div className="grid-asset">
            <div className="stack">
              {grouped.map(group => (
                <section className="panel" key={group.id}>
                  <div className="section-head">
                    <h2>{group.name}</h2>
                    <strong className={`tabular${group.total < 0 ? ' text-red' : ''}`}>
                      {rupiah(group.total)}
                    </strong>
                  </div>
                  <ul className="asset-list">
                    {group.items.map(asset => (
                      <li key={asset.id}>
                        <div>
                          <p className="asset-name">{asset.name}</p>
                          <p className="muted asset-type">
                            {typeNames.get(asset.type_id) ?? 'Lainnya'}
                            {asset.description ? ` · ${asset.description}` : ''}
                          </p>
                        </div>
                        <strong className={`tabular${asset.balance < 0 ? ' text-red' : ''}`}>
                          {rupiah(asset.balance)}
                        </strong>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>

            <section className="panel">
              <h2>Ringkasan per jenis</h2>
              <ul className="meter-list">
                {byType.map(item => (
                  <li key={item.id}>
                    <div className="meter-head">
                      <span>{item.name} <span className="muted">({item.count})</span></span>
                      <span className={`tabular${item.total < 0 ? ' text-red' : ''}`}>
                        <strong>{rupiah(item.total)}</strong>
                        {item.share > 0 && <span className="muted"> ({item.share}%)</span>}
                      </span>
                    </div>
                    <div className="meter-track" aria-hidden="true">
                      <div className="meter-fill" style={{ width: `${Math.max(item.share, item.total > 0 ? 2 : 0)}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
