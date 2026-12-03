"""Run against the static app with real origin storage and service worker."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from urllib.parse import urlparse, parse_qs

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

server = ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=root))
Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    ctx = browser.new_context(viewport={'width': 1365, 'height': 900})
    page = ctx.new_page()
    page.on('dialog', lambda dialog: dialog.accept())
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda m: print(m.type,m.text,flush=True) if m.type in ('error','warning') else None)
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.wait_for_function('navigator.serviceWorker.controller || navigator.serviceWorker.getRegistration().then(r=>r?.active)', timeout=15000)
    page.wait_for_function('!!navigator.serviceWorker.controller')
    page.locator('[data-studied="maps"]').check()
    page.reload()
    assert page.locator('[data-studied="maps"]').is_checked()
    page.locator('[data-nav="graph"]').click()
    page.locator('#concept-search').fill('двойственный')
    page.locator('#matches button').click()
    page.get_by_role('heading', name='Двойственный базис', exact=True).wait_for()
    edge = page.locator('.relation a').first
    fields = parse_qs(urlparse(edge.get_attribute('href')).query)
    assert fields['entry.604720526'] == ['0.2.0']
    assert fields['entry.1701221619'] == ['Ошибка в связи понятий']
    assert 'to=alg-dualbasis' in fields['entry.2078326549'][0]
    page.locator('.relation [data-node]').first.click()
    assert page.locator('#node-card h2').inner_text() != 'Двойственный базис'
    page.locator('#zoom-in').click()
    page.locator('#graph-reset').click()
    assert not page.locator('#node-card article').count()
    page.set_viewport_size({'width': 390, 'height': 844})
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    ctx.set_offline(True)
    page.reload()
    page.locator('[data-nav="graph"]').click()
    page.locator('#concept-search').fill('ядро')
    page.locator('#matches button').click()
    page.locator('#node-card .report').first.click()
    assert 'интернет' in page.locator('#toast').inner_text()
    page.locator('[data-nav="home"]').first.click()
    page.locator('#course-picker').select_option('cpp20')
    assert not page.locator('[data-nav="graph"]').count()
    assert '357 вопросов' in page.locator('main').inner_text()
    page.locator('#track').select_option('official_examples')
    assert '15 вопросов' in page.locator('main').inner_text()
    page.locator('[data-topic="4"]').click()
    page.get_by_text('Типы вопросов',exact=True).click()
    for box in page.locator('[data-filter=types]').all():
        if box.get_attribute('value') != 'counterexample':
            box.uncheck()
    page.locator('[data-start]').click()
    page.locator('[data-reveal]').click()
    assert page.locator('.answer-box code').count()
    assert page.locator('.answer-box .source').inner_text().find('PDF') == -1
    page.locator('[data-grade="2"]').click()
    page.locator('[data-nav="home"]').first.click()
    page.locator('#track').select_option('BigInteger')
    page.locator('[data-config="review"]').click()
    assert page.locator('#start-config').is_disabled()
    page.locator('[data-nav="home"]').first.click()
    page.locator('[data-quick="blitz"]').click()
    page.locator('[data-skip]').click()
    assert page.evaluate("JSON.parse(localStorage.getItem('theory-trainer.progress.v1')).attempts.length") == 1
    assert not errors, errors
    print('PASS: HTTP, offline reload, graph, real persisted mark, feedback URL, mobile width, C++ tracks and grading.')
    browser.close()
server.shutdown()
