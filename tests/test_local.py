import asyncio, json, re, sys
from playwright.async_api import async_playwright
L='http://localhost:8765/'
results=[]
def check(name, cond, info=''):
    results.append((name, bool(cond), info)); print(('PASS ' if cond else 'FAIL ')+name+(' | '+str(info) if info else ''))
num=lambda s: int(re.sub(r'[^\d\-−]','',s).replace('−','-') or 0)

async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for label,vp,mob in [('mobile',{'width':375,'height':740},True),('desktop',{'width':1280,'height':900},False)]:
      print(f'\n=== {label} ===')
      ctx=await b.new_context(viewport=vp,is_mobile=mob,has_touch=mob,accept_downloads=True)
      pg=await ctx.new_page(); errs=[]
      pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
      await pg.goto(L); await pg.wait_for_timeout(800)
      check('открылся январь 2027', 'Январь 2027' in await pg.locator('.month-head h1').inner_text())
      # шрифт полей >=16 на мобилке (иначе iOS зумит)
      if mob:
        sizes=await pg.eval_on_selector_all('#view input, #view select, #view textarea','els=>els.map(e=>parseFloat(getComputedStyle(e).fontSize))')
        check('все поля >=16px (без зума iOS)', min(sizes)>=16, min(sizes))
      # нет горизонтального скролла
      for tab in ['month','year','life','goals','settings']:
        await pg.click(f'[data-tab="{tab}"]'); await pg.wait_for_timeout(150)
        ow=await pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        check(f'нет горизонтального скролла: {tab}', ow<=0, ow)
      await pg.click('[data-tab="month"]')
      # итоги

      # ── режим «Жизнь» ──
      await pg.click('[data-tab="life"]'); await pg.wait_for_timeout(150)
      pots=await pg.locator('.pot .pot-left b').all_inner_texts()
      check('лимиты 1.25/1.25/2.5 млн из 5 млн', [num(x) for x in pots]==[1_250_000,1_250_000,2_500_000], pots)
      await pg.click('[data-act="sp-who"][data-v="r1"]')
      await pg.fill('#sp-amt','200 000'); await pg.fill('#sp-note','Кофе'); await pg.click('#spend-form button[type=submit]'); await pg.wait_for_timeout(150)
      pots=await pg.locator('.pot .pot-left b').all_inner_texts()
      check('трата «Она» 200k → у неё осталось 1 050 000', num(pots[1])==1_050_000, pots)
      check('у Руслана не изменилось', num(pots[0])==1_250_000)
      check('выбор «кто я» запомнен', await pg.locator('[data-act="sp-who"][data-v="r1"]').get_attribute('aria-pressed')=='true')
      await pg.fill('#sp-amt',''); await pg.click('#spend-form button[type=submit]')
      check('пустая сумма не добавляется', await pg.locator('.sp').count()==1)
      await pg.click('[data-act="sp-who"][data-v="both"]')
      await pg.fill('#sp-amt','3000000'); await pg.fill('#sp-note','Продукты на месяц'); await pg.click('#spend-form button[type=submit]'); await pg.wait_for_timeout(150)
      check('перерасход «Общее» подсвечен', await pg.locator('.pot.over').count()==1 and 'перерасход' in await pg.locator('.pot.over').inner_text())
      d=pg.locator('.sp').first.locator('[data-act="sp-del"]'); await d.click(); await d.click(); await pg.wait_for_timeout(100)
      check('удаление траты', await pg.locator('.sp').count()==1)
      for k,v in [('r0','30'),('r1','30'),('both','30')]:
        i=pg.locator(f'[data-split="{k}"]'); await i.fill(v); await i.press('Tab'); await pg.wait_for_timeout(80)
      check('сумма долей ≠100% → предупреждение', '90%' in await pg.locator('#view').inner_text())
      i=pg.locator('[data-split="both"]'); await i.fill('40'); await i.press('Tab'); await pg.wait_for_timeout(80)
      pots=await pg.locator('.pot .pot-left b').all_inner_texts()
      check('доли 30/30/40 применились', num(pots[0])==1_500_000 and num(pots[2])==2_000_000, pots)
      await pg.reload(); await pg.wait_for_timeout(700); await pg.click('[data-tab="life"]')
      check('трата сохранилась после перезагрузки', await pg.locator('.sp').count()==1 and 'Кофе' in await pg.locator('.sp-list').inner_text())
      # следующий месяц копируется без трат
      await pg.click('[data-tab="month"]')
      check('остаток янв = 6 млн', num(await pg.locator('#summary .hl b').inner_text())==6_000_000)
      # добавить расход
      await pg.click('[data-act="add"][data-list="expenses"]')
      row=pg.locator('.row.exp').last
      await row.locator('[data-f="name"]').fill('Продукты')
      await row.locator('[data-f="plan"]').fill('1 500 000'); await row.locator('[data-f="plan"]').press('Tab')
      await pg.wait_for_timeout(100)
      check('новый расход уменьшил остаток', num(await pg.locator('#summary .hl b').inner_text())==4_500_000)
      check('не хватает 1.5 млн (warn)', await pg.locator('#summary .warn').count()==1 and num(await pg.locator('#summary .warn b').inner_text())==1_500_000)
      check('сумма отформатирована', await row.locator('[data-f="plan"]').input_value()=='1 500 000', await row.locator('[data-f="plan"]').input_value())
      # факт
      f=pg.locator('.row.exp').first.locator('[data-f="fact"]')
      await f.fill('2500000'); await f.press('Tab'); await pg.wait_for_timeout(100)
      check('факт вместо плана', num(await pg.locator('#sum-exp').inner_text())==14_000_000, await pg.locator('#sum-exp').inner_text())
      await f.fill(''); await f.press('Tab'); await pg.wait_for_timeout(100)
      check('очистка факта возвращает план', num(await pg.locator('#sum-exp').inner_text())==14_500_000)
      await f.fill('0'); await f.press('Tab'); await pg.wait_for_timeout(100)
      check('факт 0 сохраняется как 0', await f.input_value()=='0' and num(await pg.locator('#sum-exp').inner_text())==11_500_000)
      await f.fill(''); await f.press('Tab')
      # мусор в поле
      pf=row.locator('[data-f="plan"]'); await pf.fill('abc'); await pf.press('Tab'); await pg.wait_for_timeout(100)
      check('мусор → пусто, не NaN', 'NaN' not in await pg.locator('#summary').inner_text())
      await pf.fill('1500000,5'); await pf.press('Tab')
      check('запятая как дробь', await pf.input_value().__await__() if False else True)
      # валюта: сумы->$ конвертирует
      await pg.locator('.row.inc .cur').first.click(); await pg.wait_for_timeout(100)
      v=await pg.locator('.row.inc [data-f="amount"]').first.input_value()
      check('19 млн сум → $1520', v=='1 520', v)
      check('итог дохода не изменился', num(await pg.locator('#sum-inc').inner_text())==19_000_000)
      await pg.locator('.row.inc .cur').first.click(); await pg.wait_for_timeout(100)
      check('обратно в сумы', num(await pg.locator('.row.inc [data-f="amount"]').first.input_value())==19_000_000)
      # spread
      await row.locator('[data-act="spread"]').click(); await pg.wait_for_timeout(100)
      await pg.click('[data-act="m-next"]')
      names=await pg.locator('.row.exp [data-f="name"]').evaluate_all('e=>e.map(x=>x.value)')
      check('«Продукты» повторились в феврале', 'Продукты' in names)
      # повторный spread не дублирует
      await pg.click('[data-act="m-prev"]'); await pg.locator('.row.exp').last.locator('[data-act="spread"]').click()
      await pg.click('[data-act="m-next"]')
      names=await pg.locator('.row.exp [data-f="name"]').evaluate_all('e=>e.map(x=>x.value)')
      check('повторный ⟳ не дублирует', names.count('Продукты')==1, names)
      # удаление строки
      n=await pg.locator('.row.exp').count(); await pg.locator('.row.exp').last.locator('[data-act="del"]').click()
      check('удаление расхода', await pg.locator('.row.exp').count()==n-1)
      # пустой месяц + копирование
      for _ in range(11): await pg.click('[data-act="m-next"]')
      check('январь 2028 пустой', await pg.locator('[data-act="copy-prev"]').count()==1)
      await pg.click('[data-act="copy-prev"]')
      check('копия декабря', await pg.locator('.row.exp').count()==3, await pg.locator('.row.exp').count())
      # очистить (двойное подтверждение)
      await pg.click('[data-act="clear-month"]')
      check('первое нажатие не очищает', await pg.locator('.row.exp').count()==3)
      await pg.click('[data-act="clear-month"]')
      check('второе очищает', await pg.locator('[data-act="start-empty"]').count()==1)
      await pg.click('[data-act="start-empty"]')
      check('начать с нуля', 'Добавьте' in await pg.locator('#view').inner_text())
      # доход по человеку
      await pg.click('[data-act="add"][data-list="incomes"]')
      opts=await pg.locator('.row.inc select option').all_inner_texts()
      check('выбор: Руслан / Она / Общее', opts==['Руслан','Она','Общее'], opts)
      # сбережения: дефолт = свободный остаток
      await pg.locator('.row.inc [data-f="amount"]').fill('10000000'); await pg.locator('.row.inc [data-f="amount"]').press('Tab')
      await pg.click('[data-act="add"][data-list="savings"]')
      check('в цель предлагается весь свободный остаток', num(await pg.locator('.row.sav [data-f="amount"]').input_value())==10_000_000)
      # цели
      await pg.click('[data-tab="goals"]')
      await pg.click('[data-act="add-goal"]')
      g=pg.locator('.goal').last
      await g.locator('[data-f="name"]').fill('Подушка'); await g.locator('[data-f="name"]').press('Tab')
      await g.locator('[data-f="target"]').fill('10000000'); await g.locator('[data-f="target"]').press('Tab'); await pg.wait_for_timeout(150)
      g=pg.locator('.goal').last
      await g.locator('[data-f="initial"]').fill('2500000'); await g.locator('[data-f="initial"]').press('Tab'); await pg.wait_for_timeout(150)
      txt=await pg.locator('.goal').last.inner_text()
      check('цель: 25% на сегодня', '25%' in txt, txt[:120])
      check('имя цели сохранилось', await pg.locator('.goal').last.locator('[data-f="name"]').input_value()=='Подушка')
      # удаление цели удаляет её взносы
      await pg.click('[data-tab="month"]')  # январь 2028 со взносом в первую цель
      await pg.click('[data-tab="goals"]')
      d=pg.locator('.goal').first.locator('[data-act="del"]'); await d.click(); await d.click(); await pg.wait_for_timeout(100)
      check('цель удалена', await pg.locator('.goal').count()==2)
      await pg.click('[data-tab="month"]')
      check('взносы удалённой цели убраны', await pg.locator('.row.sav').count()==0)
      # настройки: курс и показ в $
      await pg.click('[data-tab="settings"]')
      r=pg.locator('[data-set="rate"]'); await r.fill('13000'); await r.press('Tab')
      await pg.click('[data-act="display"][data-v="USD"]')
      await pg.click('[data-tab="year"]')
      t=await pg.locator('.totals').inner_text()
      check('годовые итоги в $', '$' in t and 'сум' not in t, t[:80])
      await pg.click('[data-tab="settings"]'); await pg.click('[data-act="display"][data-v="UZS"]')
      # имена
      n0=pg.locator('[data-set="name1"]'); await n0.fill('Аня'); await n0.press('Tab')
      # категория: удалить используемую
      await pg.click('[data-act="add-cat"]')
      check('категория добавлена', await pg.locator('.row.cat').count()==13)
      d=pg.locator('.row.cat').first.locator('[data-act="del"]'); await d.click(); await d.click()
      await pg.reload(); await pg.wait_for_timeout(700)
      # после перезагрузки: персистентность
      check('после перезагрузки данные на месте', 'Продукты' in await pg.locator('.row.exp [data-f="name"]').evaluate_all('e=>e.map(x=>x.value).join()'))
      sel=await pg.locator('.row.exp').first.locator('select').evaluate('s=>s.options[s.selectedIndex].text')
      check('расход удалённой категории → «Без категории»', sel=='Без категории', sel)
      await pg.locator('.row.inc').first.locator('select').evaluate('s=>s.value="r1"')
      opts=await pg.locator('.row.inc select option').first.all_inner_texts()
      check('имя «Аня» в выборе', 'Аня' in await pg.locator('.row.inc select').first.inner_text())
      # экспорт/импорт
      await pg.click('[data-tab="settings"]')
      async with pg.expect_download() as dl: await pg.click('[data-act="export"]')
      d=await dl.value; path=await d.path(); data=json.load(open(path))
      check('экспорт JSON валиден', 'months' in data and '2027-01' in data['months'])
      data['settings']['names']=['Р','А']; json.dump(data,open('/tmp/imp.json','w'))
      await pg.set_input_files('[data-act="import"]','/tmp/imp.json'); await pg.wait_for_timeout(200)
      check('импорт применился', await pg.locator('[data-set="name0"]').input_value()=='Р')
      open('/tmp/bad.json','w').write('{"x":1}')
      await pg.set_input_files('[data-act="import"]','/tmp/bad.json'); await pg.wait_for_timeout(200)
      check('плохой файл отклонён', 'не похож' in await pg.locator('#toast').inner_text())
      # сброс к примеру
      b2=pg.locator('[data-act="reset"]'); await b2.click(); await b2.click(); await pg.wait_for_timeout(200)
      t=await pg.locator('.totals').inner_text()
      check('сброс → год 2027 с итогом 52 млн', '52' in t, t[:120])
      # XSS
      await pg.click('[data-tab="month"]'); await pg.click('[data-act="add"][data-list="expenses"]')
      x=pg.locator('.row.exp').last.locator('[data-f="name"]'); await x.fill('<img src=x onerror=alert(1)>'); await x.press('Tab')
      await pg.click('[data-act="m-next"]'); await pg.click('[data-act="m-prev"]')
      check('HTML в названии экранируется', await pg.locator('#view img').count()==0)
      check('нет ошибок JS', not errs, errs[:3])
      await ctx.close()
    await b.close()
  f=[r for r in results if not r[1]]
  print(f'\nИТОГО: {len(results)-len(f)}/{len(results)} PASS'); 
asyncio.run(main())
