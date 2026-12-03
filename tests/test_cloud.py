import asyncio, json, time
from playwright.async_api import async_playwright
C='http://localhost:8766/'
SB='https://eybpjuqsvupljxvhzpao.supabase.co'
server={'row':None,'posts':[],'fail_get':False}
results=[]
def check(n,c,i=''): results.append(c); print(('PASS ' if c else 'FAIL ')+n+(' | '+str(i) if i else ''))

async def handler(route):
    req=route.request; url=req.url
    if '/auth/v1/token' in url:
        body=json.loads(req.post_data or '{}')
        if body.get('password')=='good':
            now=int(time.time())
            return await route.fulfill(status=200,content_type='application/json',body=json.dumps({'access_token':'tok','token_type':'bearer','expires_in':3600,'expires_at':now+3600,'refresh_token':'r','user':{'id':'u1','aud':'authenticated','role':'authenticated','email':'us@x.uz'}}))
        return await route.fulfill(status=400,content_type='application/json',body=json.dumps({'code':400,'error_code':'invalid_credentials','msg':'Invalid login credentials'}))
    if '/auth/v1/logout' in url: return await route.fulfill(status=204,body='')
    if '/rest/v1/budget' in url:
        if req.method=='GET':
            if server['fail_get']: return await route.fulfill(status=503,content_type='application/json',body='{"message":"down"}')
            obj='vnd.pgrst.object' in (req.headers.get('accept') or '')
            r=server['row']
            if obj:
                if r is None: return await route.fulfill(status=406,content_type='application/json',body=json.dumps({'code':'PGRST116','details':'0 rows','message':'none'}))
                return await route.fulfill(status=200,content_type='application/json',body=json.dumps(r))
            return await route.fulfill(status=200,content_type='application/json',body=json.dumps([r] if r else []))
        if req.method=='POST':
            body=json.loads(req.post_data); body=body[0] if isinstance(body,list) else body
            server['posts'].append(body); server['row']={'data':body['data'],'updated_at':body['updated_at']}
            return await route.fulfill(status=201,content_type='application/json',body='[]')
    return await route.continue_()

async def newpage(b):
    ctx=await b.new_context(viewport={'width':390,'height':800},is_mobile=True,has_touch=True)
    await ctx.route(SB+'/**',handler)
    pg=await ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)))
    return ctx,pg,errs

async def login(pg,pw='good'):
    await pg.fill('[name=email]','us@x.uz'); await pg.fill('[name=password]',pw); await pg.click('#login button'); await pg.wait_for_timeout(1500)

async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    ctx,pg,errs=await newpage(b)
    await pg.goto(C); await pg.wait_for_timeout(2500)
    check('без сессии показан вход', await pg.locator('#login').count()==1)
    await login(pg,'bad')
    check('неверный пароль → понятная ошибка', 'Неверный email или пароль' in await pg.locator('#login').inner_text())
    await login(pg,'good')
    check('после входа открыт бюджет', await pg.locator('.month-head').count()==1)
    check('пустой сервер → записан пример с листка', len(server['posts'])==1 and '2027-07' in server['posts'][0]['data']['months'])
    check('id = main, updated_by задан', server['posts'][0]['id']=='main' and server['posts'][0]['updated_by'])
    a=pg.locator('.row.inc [data-f="amount"]').first; await a.fill('25000000'); await a.press('Tab')
    await pg.wait_for_timeout(1200)
    last=server['posts'][-1]['data']['months']['2027-01']['incomes'][0]['amount']
    check('правка ушла на сервер (debounce)', last==25000000, last)
    check('статус «Синхронизировано»', 'Синхронизировано' in await pg.locator('#sync').inner_text())
    # второй «телефон» видит данные сервера
    server['row']['data']['settings']['names']=['Руслан','Аня']
    ctx2,pg2,errs2=await newpage(b)
    await pg2.goto(C); await pg2.wait_for_timeout(2500); await login(pg2)
    check('второй телефон загрузил данные с сервера', num if False else 'Аня' in await pg2.locator('.row.inc select').first.inner_text())
    inc=await pg2.locator('.row.inc [data-f="amount"]').first.input_value()
    check('второй телефон видит 25 млн', inc.replace(' ','')=='25000000', inc)
    # сессия сохраняется после перезагрузки
    await pg2.reload(); await pg2.wait_for_timeout(2500)
    check('после перезагрузки не просит войти', await pg2.locator('.month-head').count()==1)
    await ctx2.close()
    # сбой сети при первой загрузке: нельзя затирать серверные данные
    ctx3,pg3,errs3=await newpage(b)
    server['fail_get']=True; n_before=len(server['posts'])
    await pg3.goto(C); await pg3.wait_for_timeout(2500); await login(pg3)
    check('при сбое показан статус ошибки', 'Нет связи' in await pg3.locator('#sync').inner_text())
    if await pg3.locator('.row.inc [data-f="amount"]').count():
        a=pg3.locator('.row.inc [data-f="amount"]').first; await a.fill('1'); await a.press('Tab'); await pg3.wait_for_timeout(1500)
    check('при сбое ничего не записано поверх сервера', len(server['posts'])==n_before, len(server['posts'])-n_before)
    server['fail_get']=False; await pg3.wait_for_timeout(6000)
    inc=await pg3.locator('.row.inc [data-f="amount"]').first.input_value()
    check('после восстановления подтянулись данные сервера', inc.replace(' ','')=='25000000', inc)
    check('сервер не затёрт', server['row']['data']['months']['2027-01']['incomes'][0]['amount']==25000000)

    # ── одновременные траты с двух телефонов не теряются ──
    ctxA,pa,_=await newpage(b); ctxB,pb,_=await newpage(b)
    for pg_ in (pa,pb):
        await pg_.goto(C); await pg_.wait_for_timeout(2000)
        if await pg_.locator('#login').count(): await login(pg_)
        await pg_.click('[data-tab="life"]'); await pg_.wait_for_timeout(200)
    await pa.fill('#sp-amt','100000'); await pa.fill('#sp-note','A'); await pa.click('#spend-form button[type=submit]')
    await pa.wait_for_timeout(1500)
    await pb.fill('#sp-amt','50000'); await pb.fill('#sp-note','B'); await pb.click('#spend-form button[type=submit]')
    await pb.wait_for_timeout(1500)
    notes=sorted(x['note'] for x in server['row']['data']['months']['2027-01']['spends'])
    check('траты A и B обе на сервере', notes==['A','B'], notes)
    # удаление на B не воскрешается от A
    d=pb.locator('.sp', has_text='A').locator('[data-act="sp-del"]'); await d.click(); await d.click(); await pb.wait_for_timeout(1500)
    await pa.fill('#sp-amt','1'); await pa.fill('#sp-note','C'); await pa.click('#spend-form button[type=submit]'); await pa.wait_for_timeout(1500)
    notes=sorted(x['note'] for x in server['row']['data']['months']['2027-01']['spends'])
    check('удалённая трата не вернулась', notes==['B','C'], notes)
    await ctxA.close(); await ctxB.close()
    # выход
    await pg3.click('[data-tab="settings"]'); await pg3.click('[data-act="logout"]'); await pg3.wait_for_timeout(2500)
    check('выход → экран входа', await pg3.locator('#login').count()==1)
    check('нет ошибок JS', not (errs+errs2+errs3), (errs+errs2+errs3)[:3])
    await b.close()
  print(f'\nИТОГО: {sum(bool(x) for x in results)}/{len(results)} PASS')
asyncio.run(main())
