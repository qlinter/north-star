import assert from 'node:assert/strict';
export default async function journal({ navigate, checks, evaluate, until, screenshot, requests }) {
  const wait = (condition, why) => until(() => evaluate(condition), why);
  const key = "'northstar.research-draft.v1'";
  const stored = `sessionStorage.getItem(${key})`;
  const open = () => navigate('/research', '.journal-workspace');
  const click = (text) =>
    wait(
      `(()=>{const button=[...document.querySelectorAll('.journal-workspace button:not(:disabled)')].find(b=>b.textContent.includes(${JSON.stringify(text)}));if(!button)return false;button.click();return true})()`,
      text,
    );
  const type = async (selector, value, field) => {
    await evaluate(
      `(()=>{const el=document.querySelector('form ${selector}');Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}))})()`,
      true,
    );
    await wait(`JSON.parse(${stored})?.${field}===${JSON.stringify(value)}`, 'draft ' + field);
  };
  const first = requests.length;
  // A dashboard poll from the outgoing overview can be reported during navigation.
  // Check the document that initiated the request, including the first render.
  const journalRequests = (path) =>
    requests
      .slice(first)
      .filter(
        (r) => new URL(r.documentURL).pathname === '/research' && new URL(r.url).pathname === path,
      );
  await open();
  await wait("!!document.querySelector('.journal-actions button:enabled')", 'journal ready');
  assert.equal(
    journalRequests('/api/dashboard').length,
    0,
    'journal mount must not fetch dashboard data',
  );
  await until(
    () => journalRequests('/api/research/notes').length > 0,
    'initial journal list request',
  );
  await click('选择当前证据');
  await wait(`!!document.querySelector('.journal-candidates input')`, 'journal candidates');
  assert.equal(journalRequests('/api/dashboard').length, 1, 'only one explicit market read');
  await evaluate(
    `[...document.querySelectorAll('.journal-candidates label')].find(l=>l.innerText.includes('12345.6789')).querySelector('input').click()`,
  );
  await click('固定证据并撰写笔记');
  await wait(`!!document.querySelector('form textarea:not(:disabled)')`, 'draft ready');
  await type('textarea', '固定观测与复盘记录', 'long_term_facts');
  for (const title of ['   ', '　　', '', '供给变化与价格']) {
    await type('input[required]', title, 'title');
    await open();
    await wait(
      `document.querySelector('form textarea')?.value==='固定观测与复盘记录'`,
      'restored text',
    );

    assert.equal(await evaluate("document.querySelector('form input[required]').value"), title);
    if (title && !title.trim()) {
      await click('保存笔记版本');
      await wait(
        "document.querySelector('.journal-message').innerText.includes('正文已保留')",
        'reject whitespace without discarding the draft',
      );
      assert.equal(await evaluate(`JSON.parse(${stored}).long_term_facts`), '固定观测与复盘记录');
      assert.equal(
        requests
          .slice(first)
          .filter((r) => r.method === 'POST' && new URL(r.url).pathname === '/api/research/notes')
          .length,
        0,
      );
    }
  }
  await screenshot('journal-draft.png', false);
  checks.push(
    'empty, whitespace, full-width spaces and named drafts retain title and body across reload',
  );
  await evaluate(
    `(()=>{const original=window.fetch;window.fetch=(url,opts)=>{if(String(url).startsWith('/api/datasets/')){window.fetch=original;return Promise.resolve(Response.json({error:{message:'unavailable'}},{status:503}))}return original.call(window,url,opts)}})()`,
  );
  const saves = () =>
    requests.filter((r) => r.method === 'POST' && new URL(r.url).pathname === '/api/research/notes')
      .length;
  const before = saves();
  await click('保存笔记版本');
  await wait(
    `document.querySelector('.journal-message').innerText.includes('已保存第 1 版，固定证据暂不可读')`,
    'save independently committed',
  );
  assert.equal(await evaluate(stored), null);
  assert.equal(await evaluate("!!document.querySelector('form')"), false);
  await click('重新读取固定证据');
  await wait("!!document.querySelector('.journal-evidence')", 'restored evidence');
  assert.equal(saves(), before + 1);

  await screenshot('journal-saved.png', false);
  await click('基于最新版本编辑');
  await wait("!!document.querySelector('form textarea:not(:disabled)')", 'edit next note version');
  await type('textarea', '第二版固定观测与复盘记录', 'long_term_facts');
  await evaluate(`(()=>{const original=window.fetch;window.fetch=async(url,opts)=>{
    const response=await original.call(window,url,opts);
    if(String(url)==='/api/research/notes'&&opts?.method==='POST'&&response.ok){
      window.fetch=original;
      throw new TypeError('lost acknowledgement');
    }
    return response;
  }})()`);
  await click('保存笔记版本');
  await wait(
    "document.querySelector('.journal-message').innerText.includes('未能确认保存结果')",
    'post committed but response lost',
  );
  const retryId = await evaluate(`JSON.parse(${stored}).pending_request_id`);
  assert.match(retryId, /^[a-f0-9-]{36}$/);
  await open();
  await wait(
    "document.querySelector('.journal-message').innerText.includes('上次保存结果待确认')",
    'restored retry state',
  );
  assert.equal(await evaluate(`JSON.parse(${stored}).pending_request_id`), retryId);
  await click('保存笔记版本');
  await wait(
    "document.querySelector('.journal-message').innerText.includes('已保存第 2 版')",
    'replay one version after reload',
  );
  assert.equal(await evaluate(stored), null);
  await wait("!!document.querySelector('.journal-note:not(:disabled)')", 'saved second version');
  assert.equal(await evaluate("document.querySelectorAll('.journal-note').length"), 1);
  assert.ok(
    await evaluate("document.querySelector('.journal-note').innerText.includes('第 2 版')"),
  );
  checks.push(
    'a lost acknowledgement followed by a reload and retry returns the same second revision without a duplicate note',
  );

  await click('用新证据复盘');
  await wait("!!document.querySelector('.journal-candidates input:enabled')", 'review candidates');
  await evaluate(
    `[...document.querySelectorAll('.journal-candidates label')].find(l=>l.innerText.includes('12345.6789')).querySelector('input').click()`,
  );
  await click('固定证据并撰写笔记');
  await wait("!!document.querySelector('form textarea:enabled')", 'new snapshot for same note');
  assert.equal(await evaluate(`JSON.parse(${stored}).expected_revision`), 2);
  await evaluate("document.querySelector('.previous-judgment summary').click()", true);
  assert.ok(
    await evaluate(`(() => {
    const panel = document.querySelector('.previous-judgment');
    return panel.open && panel.innerText.includes('第 2 版') &&
      panel.querySelector('a').hash === '#saved-version' &&
      document.querySelector('#saved-version').innerText.includes('第二版固定观测与复盘记录');
  })()`),
  );
  await type('textarea', '复盘第三版', 'long_term_facts');
  await evaluate(
    `(()=>{const d=document.querySelector('input[type=date]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(d,'2025-01-02');d.dispatchEvent(new Event('input',{bubbles:true}))})()`,
    true,
  );
  await wait(`!!JSON.parse(${stored}).next_review_at`, 'review date set');
  const delaySave = async (conflict) => {
    await evaluate(`(()=>{
      const original=window.fetch;
      window.releaseNote=null;
      window.fetch=async(url,opts)=>{
        if(String(url)!=='/api/research/notes'||opts?.method!=='POST')return original.call(window,url,opts);
        window.fetch=original;
        const response=${conflict} ? Response.json({error:{message:'模拟版本冲突'}},{status:409}) : await original.call(window,url,opts);
        return new Promise(resolve=>{window.releaseNote=()=>resolve(response)});
      };
    })()`);
    await click('保存笔记版本');
    await wait('typeof window.releaseNote==="function"', 'server acknowledgement paused');
    await evaluate('document.querySelector(\'.primary-nav a[href="/assets"]\').click()', true);
    await wait(
      "location.pathname==='/assets'&&!!document.querySelector('a.session-notice')",
      'global draft banner',
    );
    assert.equal(
      await evaluate("!window.dispatchEvent(new Event('beforeunload',{cancelable:true}))"),
      true,
    );
    await evaluate("document.querySelector('a.session-notice').click()", true);
    await wait(
      "!!document.querySelector('form textarea:enabled')",
      'editable after soft navigation',
    );
  };
  await delaySave(false);
  await type('textarea', '第三版后未提交的正文', 'long_term_facts');
  await evaluate('window.releaseNote()');
  await wait(
    "document.querySelector('.journal-message').innerText.includes('之前的内容已保存')",
    'late success',
  );
  assert.equal(await evaluate(`JSON.parse(${stored}).long_term_facts`), '第三版后未提交的正文');
  await open();
  await wait(
    "document.querySelector('textarea')?.value==='第三版后未提交的正文'",
    'newer draft survives reload',
  );
  await delaySave(true);
  await type('textarea', '冲突后仍可恢复', 'long_term_facts');
  await evaluate('window.releaseNote()');
  await wait(
    "document.querySelector('.journal-message').innerText.includes('之前的保存未确认')",
    'late rejection',
  );
  await open();
  await wait(
    "document.querySelector('textarea')?.value==='冲突后仍可恢复'",
    'newer draft survives conflict',
  );
  await click('核对已保存版本');
  await wait(
    "document.querySelector('.saved-detail')?.innerText.includes('复盘第三版')",
    'compare saved third revision',
  );
  await evaluate('window.confirm=()=>true', true);
  await click('接续第 3 版');
  await wait(`JSON.parse(${stored}).expected_revision===3`, 'confirmed continuation');
  await click('放弃草稿');
  await wait(`${stored}===null`, 'discard retained draft');
  await click('基于最新版本编辑');
  await wait("!!document.querySelector('form textarea:enabled')", 'edit before discard');
  await delaySave(true);
  await click('放弃草稿');
  await wait(`${stored}===null`, 'discard during delayed conflict');
  await click('刷新列表');
  await wait("!!document.querySelector('.journal-note:enabled')", 'saved notes after discard');
  await evaluate("document.querySelector('.journal-note').click()");
  await click('基于最新版本编辑');
  await wait(
    "!!document.querySelector('form textarea:enabled')",
    'start different editing session',
  );
  await type('textarea', '重新开始的草稿', 'long_term_facts');
  await evaluate('window.releaseNote()');
  await evaluate('new Promise(resolve=>setTimeout(resolve,100))');
  assert.equal(await evaluate(`JSON.parse(${stored}).long_term_facts`), '重新开始的草稿');
  await evaluate(
    `window.originalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===${key})throw new Error('quota');return window.originalSet.call(this,k,v)}`,
  );
  await evaluate(
    `(()=>{const el=document.querySelector('form textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(el,'仅内存');el.dispatchEvent(new Event('input',{bubbles:true}))})()`,
    true,
  );
  await wait("!!document.querySelector('.journal-workspace [role=alert]')", 'quota warning');
  await evaluate('document.querySelector(\'.primary-nav a[href="/assets"]\').click()');
  await wait(
    "document.querySelector('a.session-notice')?.innerText.includes('暂存不可用')",
    'blocked storage banner',
  );
  await evaluate("document.querySelector('a.session-notice').click()");
  await wait(
    "document.querySelector('form textarea')?.value==='仅内存'",
    'blocked draft restored in memory',
  );
  await evaluate('Storage.prototype.setItem=window.originalSet');
  await click('放弃草稿');
  await wait(`${stored}===null`, 'clean memory draft');
  checks.push(
    'discarding and restarting isolates late conflicts, blocked session storage preserves in-memory draft across navigation',
  );
  await navigate('/overview', '.summary-grid');
  await wait(
    "document.querySelector('.review-link')?.innerText.includes('待复盘 1 篇')",
    'due count on overview',
  );
  await evaluate("document.querySelector('.review-link').click()");
  await wait(
    "document.querySelector('.journal-filters select:last-child')?.value==='due'&&document.querySelectorAll('.journal-note').length===1",
    'open due list',
  );
  assert.match(
    await evaluate("document.querySelector('.journal-note small').innerText.trim()"),
    /复盘 2025-01-02$/,
  );
  await evaluate("document.querySelector('.journal-note').click()", true);
  await wait(
    "document.querySelector('.saved-detail')?.innerText.includes('下次复盘 2025-01-02')",
    'date-only review deadline',
  );
  checks.push(
    'review editor links to the original version and due dates display as Beijing calendar days',
  );
  checks.push(
    'new evidence preserves old revisions, late success and 409 never erase subsequent edits, cross-page warnings and due filters',
  );
  await evaluate(`sessionStorage.setItem(${key},'旧格式正文')`, true);
  await open();
  await wait(
    `document.querySelector('textarea[readonly]')?.value==='旧格式正文'`,
    'manual draft recovery',
  );
  assert.equal(await evaluate(stored), '旧格式正文');
  await evaluate('window.confirm=()=>true', true);
  await click('放弃无法识别的草稿');
  await wait(`${stored}===null`, 'discard malformed draft');
  assert.equal(
    journalRequests('/api/data/refresh').length,
    0,
    'journal must never register a market refresh',
  );
  checks.push('journal reads the market cache on demand without registering a market refresh');
  checks.push(
    'committed note survives failed evidence GET without repost, malformed draft remains copyable',
  );
  await navigate('/assets', '.asset-grid');
  await wait(
    "document.querySelector('.directory-prices strong').textContent.startsWith('$')",
    'valid directory price',
  );
  await evaluate(
    `(()=>{const now=Date.now();Date.now=()=>now+901000;window.fetch=()=>new Promise(()=>{});document.dispatchEvent(new Event('visibilitychange'))})()`,
  );
  await wait(
    "document.querySelector('.directory-prices strong').textContent==='—'",
    'directory expiration without HTTP response',
  );
  checks.push('directory prices age locally on visibility change while requests hang');
  await navigate('/assets/btc', '.guide-card');
}
