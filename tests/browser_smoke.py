from playwright.sync_api import sync_playwright
from pathlib import Path
import json, os
root=Path(__file__).resolve().parents[1]
html=(root.parent/'theory-trainer-demo.html').read_text()
# Navigation to local addresses is blocked in the execution sandbox. Inject a storage double.
shim='<script>window.__testStore={};Object.defineProperty(window,"localStorage",{configurable:true,value:{getItem:k=>window.__testStore[k]??null,setItem:(k,v)=>window.__testStore[k]=v,removeItem:k=>delete window.__testStore[k]}});</script>'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or ('/usr/bin/chromium' if Path('/usr/bin/chromium').exists() else None),headless=True,args=['--no-sandbox'])
 ctx=b.new_context(viewport={'width':1365,'height':900},accept_downloads=True)
 page=ctx.new_page(); errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content(html.replace('<head>','<head>'+shim,1));page.get_by_role('heading',name='Алгебра и геометрия').wait_for(timeout=10000)
 def single(topic,typ):
  page.locator('[data-topic="'+topic+'"]').click();page.get_by_text('Типы вопросов',exact=True).click()
  for q in page.locator('[data-filter="types"]').all():
   if q.get_attribute('value')!=typ:q.uncheck()
  page.locator('#start-config').click()
 single('matrices','definition');page.locator('#answer').fill('Тестовый ответ');page.locator('[data-reveal]').click();page.locator('.rating-grid').wait_for();page.locator('mjx-container').first.wait_for(timeout=10000);page.wait_for_timeout(150)
 page.evaluate('window.scrollTo(0,0)')
 page.locator('[data-grade="2"]').click();page.get_by_role('heading',name='Занятие завершено').wait_for();assert page.evaluate("JSON.parse(localStorage.getItem('theory-trainer.progress.v1')).attempts.length")==1
 page.locator('[data-nav="home"]').first.click();single('structures','truefalse');page.locator('input[name=choice][value="1"]').check();page.locator('[data-reveal]').click();page.locator('.result-badge.ok').wait_for();page.locator('[data-grade="3"]').click()
 page.locator('[data-nav="home"]').first.click();single('sums','multi');page.locator('input[name=choice][value="1"]').check();page.locator('input[name=choice][value="4"]').check();page.locator('[data-reveal]').click();page.locator('.result-badge.ok').wait_for();page.locator('[data-grade="3"]').click()
 page.locator('[data-nav="settings"]').first.click()
 with page.expect_download() as dl:page.locator('[data-export="progress"]').click()
 backup=json.loads(Path(dl.value.path()).read_text());assert len(backup['attempts'])==3
 page.locator('#progress-file').set_input_files({'name':'backup.json','mimeType':'application/json','buffer':json.dumps(backup).encode()});page.get_by_text('Добавлено попыток: 0').wait_for()
 page.locator('#theme-select').select_option('dark');page.locator('[data-nav="home"]').first.click();page.set_viewport_size({'width':390,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
 single('maps','relation');page.locator('[data-reveal]').click();page.wait_for_timeout(500);assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
 errors_math=page.evaluate('''async () => {await MathJax.startup.promise; const div=document.createElement('div');div.style.position='absolute';div.style.left='-10000px';document.body.append(div);div.textContent=TRAINER_COURSES[0].questions.flatMap(x=>[x.prompt,x.answer,...(x.criteria||[]),...(x.options||[]).flatMap(o=>[o.text,o.explanation])]).join('\\n');await MathJax.typesetPromise([div]);const es=[...div.querySelectorAll('mjx-merror,[data-mml-node="merror"]')].map(x=>x.getAttribute('data-mjx-error')||x.textContent);div.remove();return es;}''')
 assert not errors_math,errors_math
 assert not errors,errors
 print('PASS: DOM UI, all three question flows, storage writes (test double), backup roundtrip, mobile layout, math rendering; no JS errors.')
 b.close()
