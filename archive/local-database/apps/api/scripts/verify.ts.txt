import assert from 'node:assert/strict';
import { createPool } from '../src/database';

async function main() {
  const app = createPool();
  const owner = createPool(true);
  try {
    const tables = await owner.query("SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='enab' AND table_type='BASE TABLE'");
    assert.ok(tables.rows[0].n >= 58);
    const catalog = await app.query('SELECT * FROM enab.catalog');
    assert.ok(catalog.rowCount && catalog.rowCount > 0);
    await assert.rejects(app.query("UPDATE enab.sku SET stock=stock WHERE false"), (e: unknown) => (e as {code: string}).code === '42501');
    const response = await fetch('http://localhost:4000/products');
    assert.equal(response.status, 200);
    const products = await response.json() as Array<{id: string; price: number; stock: number}>;
    const sample = products.find(p => p.id === 'local-bag');
    assert.ok(sample);
    assert.equal(sample.price, 259000);
    assert.equal(sample.stock, 13);
    const write = await fetch('http://localhost:4000/products', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: '{}'});
    assert.equal(write.status, 404);
    console.log('Passed: base schema and optional feature extensions, catalog API, fixture values and application role write restriction.');
  } finally { await app.end(); await owner.end(); }
}
main().catch(() => { console.error('Integration verification failed'); process.exit(1); });
