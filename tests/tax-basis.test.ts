import {test} from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTaxBasisStore, loadPublishedTaxBasis, parseTaxBasis, taxBasisSource } from '../server/taxBasis.ts';
import { instruments } from '../src/data/market.ts';
const row=(date:string,tax:string)=>`<tr><td>${date}</td><td>25,000</td><td>1.00</td><td>25,116.07</td><td>1.09</td><td>${tax}</td><td>3500</td><td>1.09</td></tr>`;
const html=(rows:string)=>`<table><thead><th>과세기준가(원)</th></thead><tbody>${rows}</tbody></table>`;
test('운용사 과세기준가 열을 시장가격·NAV와 구분하고 날짜 오름차순·출처·버전을 보존',()=>{
  const symbol='360750.KS';const source=taxBasisSource(symbol);
  const data=parseTaxBasis(html(row('2026.11.12','25,129.13')+row('2026.11.11','24,859.37')),symbol,source);
  assert.deepEqual(data.points,[{date:'2026-11-11',value:24859.37},{date:'2026-11-12',value:25129.13}]);
  assert.equal(data.version,parseTaxBasis(html(row('2026.11.11','24,859.37')+row('2026.11.12','25,129.13')),symbol,source).version);
  assert.equal(data.source,source);
});
test('과표기준가의 누락·중복·잘못된 날짜와 해외상품은 거부하고 가격으로 메우지 않음',()=>{
  const symbol='133690.KS';const source=taxBasisSource(symbol);
  for(const text of [html(row('2026.11.12','-')),html(row('2026.02.30','100')),html(row('2026.11.12','100')+row('2026.11.12','200')),'<p>로그인</p>'])assert.throws(()=>parseTaxBasis(text,symbol,source));
  assert.throws(()=>taxBasisSource('TQQQ'));
});

test('국내 ETF 전체에 대해 공시 조회 실패 시 출처를 검증한 과표기준가격을 배포', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'backtest-tax-basis-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const store = createTaxBasisStore(directory, async () => { throw new Error('issuer unavailable'); });
  for (const { symbol } of instruments.filter(item => item.currency === 'KRW')) {
    const published = await loadPublishedTaxBasis(store, symbol, true);
    assert.equal(published.data.symbol, symbol);
    assert.ok(published.data.source.startsWith(taxBasisSource(symbol)));
    assert.equal(published.stale, true);
    assert.ok(published.data.points.length > 1000);
  }
});
