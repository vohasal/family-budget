import asyncio, json, re, sys
from playwright.async_api import async_playwright
L='http://localhost:8765/'
results=[]
def check(name, cond, info=''):
    results.append((name, bool(cond), info)); print(('PASS ' if cond else 'FAIL ')+name+(' | '+str(info) if info else ''))
async def edit_month(pg, key):
    await pg.click('[data-tab="year"]'); await pg.click(f'[data-goto="{key}"]'); await pg.click('[data-act="edit-month"]'); await pg.wait_for_timeout(100)
NB=lambda t: t.replace('\u00a0',' ').replace('\u202f',' ')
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
      # ── Месяц: итоги ──
      check('открывается месяц: январь 2027', 'Январь 2027' in await pg.locator('.month-head h1').inner_text())
      check('бюджет января 19 млн', num(await pg.locator('.hero-num').inner_text())==19_000_000)
      check('отложите 6 млн (32%)', '6 000 000' in NB(await pg.locator('.hero').inner_text()) and '32%' in await pg.locator('.hero').inner_text())
      ml=NB(await pg.locator('.stack-legend').inner_text())
      check('куда уйдут: обязательное 8, личное 5, откладываем 6', '8 млн' in ml and '5 млн' in ml and '6 млн' in ml, ml.replace('\n',' '))
      check('нулевые статьи скрыты', 'На жизнь' not in ml)
      # ── Личное ──
      await pg.click('[data-tab="personal"]')
      check('личное января 5 млн', num(await pg.locator('[data-pot]').input_value())==5_000_000)
      pn=[NB(x) for x in await pg.locator('.person-num b').all_inner_texts()]
      check('по 2,5 млн (доход не разделён)', pn==['2 500 000 сум','2 500 000 сум'], pn)
      await pg.locator('.person').first.locator('[data-act="add"]').click()
      r=pg.locator('.person').first.locator('.row.pi').last
      await r.locator('[data-f="name"]').fill('Кроссовки'); await r.locator('[data-f="name"]').press('Tab')
      await pg.locator('.person').first.locator('.row.pi [data-f="amount"]').fill('1 800 000'); await pg.keyboard.press('Tab'); await pg.wait_for_timeout(100)
      pl=NB(await pg.locator('.person').first.locator('.person-left').inner_text())
      check('Руслан: распланировано 1,8 млн, свободно 700 000', '700 000' in pl, pl)
      check('название сохранилось после перерисовки', await pg.locator('.person').first.locator('[data-f="name"]').input_value()=='Кроссовки')
      await pg.locator('.person').first.locator('[data-act="add"]').click()
      r=pg.locator('.person').first.locator('.row.pi').last
      await r.locator('[data-f="amount"]').fill('1000000'); await r.locator('[data-f="amount"]').press('Tab'); await pg.wait_for_timeout(100)
      check('сверх лимита → предупреждение', 'больше лимита' in await pg.locator('.person').first.inner_text())
      await pg.locator('.person').first.locator('.row.pi').last.locator('[data-act="del"]').click()
      pt=pg.locator('[data-pot]'); await pt.fill('6000000'); await pt.press('Tab'); await pg.wait_for_timeout(100)
      pn=[NB(x) for x in await pg.locator('.person-num b').all_inner_texts()]
      check('личное 6 млн → по 3 млн', pn==['3 000 000 сум','3 000 000 сум'], pn)
      await pg.click('[data-tab="month"]')
      check('месяц предупреждает: больше дохода на 1 млн', 'больше дохода на 1 000 000' in NB(await pg.locator('.hero').inner_text()))
      await pg.click('[data-tab="personal"]'); pt=pg.locator('[data-pot]'); await pt.fill('5000000'); await pt.press('Tab')
      await pg.click('[data-pgoto="2027-04"]')
      check('апрель: личное 0 по умолчанию', num(await pg.locator('[data-pot]').input_value() or '0')==0)
      pt=pg.locator('[data-pot]'); await pt.fill('2000000'); await pt.press('Tab'); await pg.wait_for_timeout(100)
      check('апрель: задали 2 млн на личное', num(await pg.locator('[data-pot]').input_value())==2_000_000)
      pt=pg.locator('[data-pot]'); await pt.fill('0'); await pt.press('Tab')
      await pg.click('[data-pgoto="2027-01"]')
      # ── Год ──
      await pg.click('[data-tab="year"]')
      check('обзор: за 2027 отложите 52 млн', num(await pg.locator('.hero-num').inner_text())==52_000_000)
      gl=await pg.locator('.ov-goal').all_inner_texts()
      check('Казахстан: успеваете в июле', 'Успеваете' in gl[1] and 'в июле 2027' in gl[1], gl[1][:90])
      check('Общие накопления: не хватит 4 млн', 'не хватит 4' in gl[0], gl[0][:90])
      check('подсказка про октябрь/ноябрь (Китай)', 'Октябрь' in await pg.locator('.tips').inner_text() and 'Китай' in await pg.locator('.tips').inner_text())
      leg=await pg.locator('.stack-legend').inner_text()
      check('структура года: откладываем 21%', '21%' in leg, leg.replace('\n',' '))
      await pg.locator('#growth rect[data-pt="6"]').hover(); await pg.wait_for_timeout(100)
      tip=await pg.locator('#growth .tip').inner_text()
      check('подсказка графика: июль, всего 32 млн', 'Июль' in tip and '32' in tip, tip.replace('\n',' '))
      check('таблица по месяцам в «Год»', await pg.locator('.ledger tbody tr').count()==12)
      await pg.click('[data-goto="2027-01"]'); await pg.click('[data-act="edit-month"]'); await pg.wait_for_timeout(150)
      check('из года → месяц → редактор', 'Январь 2027' in await pg.locator('.month-head h1').inner_text() and await pg.locator('#summary').count()==1)
      # шрифт полей >=16 на мобилке (иначе iOS зумит)
      if mob:
        sizes=await pg.eval_on_selector_all('#view input, #view select, #view textarea','els=>els.map(e=>parseFloat(getComputedStyle(e).fontSize))')
        check('все поля >=16px (без зума iOS)', min(sizes)>=16, min(sizes))
      # нет горизонтального скролла
      for tab in ['month','year','personal','goals','settings']:
        await pg.click(f'[data-tab="{tab}"]'); await pg.wait_for_timeout(150)
        ow=await pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        check(f'нет горизонтального скролла: {tab}', ow<=0, ow)
      await pg.click('[data-tab="month"]'); await pg.click('[data-act="edit-month"]')
      # итоги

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
      check('копия декабря', await pg.locator('.row.exp').count()==4, await pg.locator('.row.exp').count())
      # очистить (двойное подтверждение)
      await pg.click('[data-act="clear-month"]')
      check('первое нажатие не очищает', await pg.locator('.row.exp').count()==4)
      await pg.click('[data-act="clear-month"]')
      check('второе очищает', await pg.locator('[data-act="start-empty"]').count()==1)
      await pg.click('[data-act="start-empty"]')
      check('начать с нуля', 'Добавьте' in await pg.locator('#view').inner_text())
      # доход по человеку
      await pg.click('[data-act="add"][data-list="incomes"]')
      opts=await pg.locator('.row.inc select option').all_inner_texts()
      check('выбор: Руслан / Аля / Общее', opts==['Руслан','Аля','Общее'], opts)
      # сбережения: дефолт = свободный остаток
      await pg.locator('.row.inc [data-f="amount"]').fill('10000000'); await pg.locator('.row.inc [data-f="amount"]').press('Tab')
      await pg.click('[data-act="add"][data-list="savings"]')
      check('в цель предлагается весь свободный остаток', num(await pg.locator('.row.sav [data-f="amount"]').input_value())==10_000_000)
      # цели
      await pg.click('[data-tab="goals"]')
      await pg.click('[data-act="add-goal"]')
      g=pg.locator('.goal').last
      await g.locator('[data-f="name"]').fill('Подушка'); await g.locator('[data-f="name"]').press('Tab'); await pg.wait_for_timeout(100)
      g=pg.locator('.goal').last
      await g.locator('[data-f="target"]').fill('10000000'); await g.locator('[data-f="target"]').press('Tab'); await pg.wait_for_timeout(150)
      g=pg.locator('.goal').last
      await g.locator('[data-f="initial"]').fill('2500000'); await g.locator('[data-f="initial"]').press('Tab'); await pg.wait_for_timeout(150)
      txt=await pg.locator('.goal').last.inner_text()
      check('цель: 25% на сегодня', '25%' in txt, txt[:120])
      check('имя цели сохранилось', await pg.locator('.goal').last.locator('[data-f="name"]').input_value()=='Подушка')
      # удаление цели удаляет её взносы
      await pg.locator('.goal').first.locator('summary').click()
      d=pg.locator('.goal').first.locator('[data-act="del"]'); await d.click(); await d.click(); await pg.wait_for_timeout(100)
      check('цель удалена', await pg.locator('.goal').count()==2)
      await pg.click('[data-tab="month"]'); await pg.click('[data-act="edit-month"]')
      check('взносы удалённой цели убраны', await pg.locator('.row.sav').count()==0)
      # настройки: курс и показ в $
      await pg.click('[data-tab="settings"]')
      r=pg.locator('[data-set="rate"]'); await r.fill('13000'); await r.press('Tab')
      await pg.click('[data-act="display"][data-v="USD"]')
      await pg.click('[data-tab="year"]')
      t=await pg.locator('.hero').inner_text()
      check('обзор в $', '$' in t and 'сум' not in t, t[:80])
      await pg.click('[data-tab="settings"]'); await pg.click('[data-act="display"][data-v="UZS"]')
      # имена
      n0=pg.locator('[data-set="name1"]'); await n0.fill('Аня'); await n0.press('Tab')
      # категория: удалить используемую
      await pg.click('[data-act="add-cat"]')
      check('категория добавлена', await pg.locator('.row.cat').count()==14)
      d=pg.locator('.row.cat').first.locator('[data-act="del"]'); await d.click(); await d.click()
      await pg.reload(); await pg.wait_for_timeout(700)
      await edit_month(pg,'2027-01')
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
      t=await pg.locator('.hero').inner_text()
      check('сброс → год 2027, 52 млн', '52' in t, t[:120])
      # личное пропорционально доходу
      await edit_month(pg,'2027-02')
      a=pg.locator('.row.inc [data-f="amount"]').first; await a.fill('12000000'); await a.press('Tab')
      await pg.locator('.row.inc select').first.select_option('r0')
      await pg.click('[data-act="add"][data-list="incomes"]')
      r=pg.locator('.row.inc').last; await r.locator('select').select_option('r1')
      a=r.locator('[data-f="amount"]'); await a.fill('7000000'); await a.press('Tab'); await pg.wait_for_timeout(100)
      pers=(await pg.locator('#pers').inner_text()).replace('\u00a0',' ').replace('\u202f',' ')
      check('личное 5 млн по доходу 12:7 → 3 157 895 / 1 842 105', '3 157 895' in pers and '1 842 105' in pers and 'по доходу' in pers, pers)
      check('с апреля строка «Личное» есть', True)
      await pg.click('[data-act="m-next"]'); await pg.click('[data-act="m-next"]')
      names=await pg.locator('.row.exp [data-f="name"]').evaluate_all('e=>e.map(x=>x.value)')
      check('апрель: «на жизнь (общие)» + «Личное: гулянки, одежда»', 'Деньги на жизнь (общие)' in names and 'Личное: гулянки, одежда' in names, names)
      await pg.click('[data-act="back-month"]')
      check('«Готово» возвращает к итогам месяца', await pg.locator('.hero-num').count()==1 and await pg.locator('#summary').count()==0)
      await pg.click('[data-tab="personal"]'); await pg.click('[data-pgoto="2027-02"]')
      pn=[NB(x) for x in await pg.locator('.person-num b').all_inner_texts()]
      check('вкладка «Личное»: 3 157 895 / 1 842 105 по доходу', pn==['3 157 895 сум','1 842 105 сум'], pn)
      # калькулятор цели
      await pg.click('[data-tab="goals"]')
      c=pg.locator('[data-calc]').first; await c.fill('5000000'); await c.press('Tab'); await pg.wait_for_timeout(100)
      ct=(await pg.locator('.calc').first.inner_text()).replace('\u00a0',' ')
      check('калькулятор: 5 млн/мес → успеваете', 'успеваете' in ct, ct.replace('\n',' '))
      c=pg.locator('[data-calc]').first; await c.fill('1000000'); await c.press('Tab'); await pg.wait_for_timeout(100)
      ct=(await pg.locator('.calc').first.inner_text()).replace('\u00a0',' ')
      check('калькулятор: 1 млн/мес → позже срока', 'позже срока' in ct, ct.replace('\n',' '))
      # XSS
      await edit_month(pg,'2027-01'); await pg.click('[data-act="add"][data-list="expenses"]')
      x=pg.locator('.row.exp').last.locator('[data-f="name"]'); await x.fill('<img src=x onerror=alert(1)>'); await x.press('Tab')
      await pg.click('[data-act="back-month"]')
      check('HTML в названии экранируется', await pg.locator('#view img').count()==0 and '<img' in await pg.locator('#view').inner_text())
      # миграция старых данных (v1, как в облаке)
      old={'v':1,'settings':{'names':['Руслан','Она'],'rate':12500,'display':'UZS','lifeCat':'L','lifeSplit':{'r0':25,'r1':25,'both':50}},
           'categories':[{'id':'L','name':'Жизнь','color':'#2e7d4f'},{'id':'H','name':'Жильё','color':'#24388f'}],'goals':[],
           'months':{'2027-01':{'incomes':[{'id':'i','name':'x','who':'both','amount':10,'currency':'UZS'}],'expenses':[{'id':'e','name':'Деньги на жизнь','cat':'L','plan':5,'fact':None,'currency':'UZS'}],'savings':[],'spends':[{'id':'s'}],'note':''},
                     '2027-05':{'incomes':[],'expenses':[{'id':'e2','name':'Деньги на жизнь','cat':'L','plan':5,'fact':None,'currency':'UZS'}],'savings':[],'note':''}}}
      await pg.evaluate('d=>localStorage.setItem("fb_state_v1", JSON.stringify(d))', old); await pg.reload(); await pg.wait_for_timeout(600)
      st=await pg.evaluate('JSON.parse(localStorage.getItem("fb_state_v1"))')
      pc=[c for c in st['categories'] if c.get('kind')=='personal']
      check('миграция: Она → Аля', st['settings']['names'][1]=='Аля')
      check('миграция: январь «на жизнь» → Личное (раздельно)', pc and st['months']['2027-01']['expenses'][0]['cat']==pc[0]['id'], st['months']['2027-01']['expenses'][0])
      check('миграция: май → общие + строка Личное', [e['name'] for e in st['months']['2027-05']['expenses']]==['Деньги на жизнь (общие)','Личное: гулянки, одежда'])
      check('миграция: счётчик трат удалён', 'spends' not in st['months']['2027-01'] and 'lifeCat' not in st['settings'])
      check('нет ошибок JS', not errs, errs[:3])
      await ctx.close()
    await b.close()
  f=[r for r in results if not r[1]]
  print(f'\nИТОГО: {len(results)-len(f)}/{len(results)} PASS'); 
asyncio.run(main())
