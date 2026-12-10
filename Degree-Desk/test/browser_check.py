"""Run two real engines against the built site, with optional axe and captures."""
import argparse
from contextlib import contextmanager
import json
import os
from pathlib import Path
import subprocess

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HISTORY_KEY = 'degree-desk:v1:history'


@contextmanager
def preview():
    subprocess.run(['node', 'scripts/build.mjs'], cwd=ROOT, check=True)
    with subprocess.Popen(
        ['node', 'scripts/serve.mjs'], cwd=ROOT,
        env={**os.environ, 'HOST': '127.0.0.1', 'PORT': '0'},
        stdout=subprocess.PIPE, text=True,
    ) as server:
        try:
            line = server.stdout.readline().strip()
            assert line.startswith('Degree Desk: http://127.0.0.1:'), line
            yield line.removeprefix('Degree Desk: ')
        finally:
            server.terminate()
            server.wait(timeout=5)


def by_id(page, element_id):
    return page.locator(f'#{element_id}')


def config(page, value, source='C', target='F', mode='reading', places=2):
    if not by_id(page, mode).is_checked():
        page.locator(f'label[for="{mode}"]').click()
    by_id(page, 'from-scale').select_option(source)
    by_id(page, 'to-scale').select_option(target)
    by_id(page, 'precision').select_option(str(places))
    by_id(page, 'temperature').fill(value)


def result(page, value, unit):
    expect(by_id(page, 'result-value')).to_have_text(value)
    expect(by_id(page, 'result-unit')).to_have_text(unit)
    expect(by_id(page, 'input-error')).to_be_empty()
    expect(by_id(page, 'copy')).to_be_enabled()


def save(page):
    page.get_by_role('button', name='Convert', exact=True).click()
    expect(by_id(page, 'copy-status')).to_have_text('Saved to recent conversions.')


def validate(browser, url, *, clipboard_permissions=False):
    context = browser.new_context(viewport={'width': 1440, 'height': 960},
                                  permissions=['clipboard-read', 'clipboard-write'] if clipboard_permissions else [])
    page = context.new_page()
    errors = []
    external = []
    failed = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.on('response', lambda response: failed.append(response.url) if response.status >= 400 else None)

    def local_only(route):
        if route.request.url.startswith(url):
            route.continue_()
        else:
            external.append(route.request.url)
            route.abort()

    context.route('**/*', local_only)
    page.goto(url)
    expect(by_id(page, 'script-note')).to_be_hidden()
    result(page, '96.80', '°F')
    expect(by_id(page, 'empty-history')).to_be_visible()
    assert page.evaluate('(key) => localStorage.getItem(key)', HISTORY_KEY) is None

    # Keyboard-only path: skip link, native radio behavior, field order, and submit.
    page.keyboard.press('Tab')
    expect(page.get_by_role('link', name='Skip to the converter')).to_be_focused()
    page.keyboard.press('Enter')
    expect(by_id(page, 'main-content')).to_be_focused()
    page.keyboard.press('Tab')
    expect(by_id(page, 'reading')).to_be_focused()
    page.keyboard.press('ArrowRight')
    expect(by_id(page, 'difference')).to_be_checked()
    result(page, '64.80', 'Δ°F')
    page.keyboard.press('ArrowLeft')
    expect(by_id(page, 'reading')).to_be_checked()
    for field_id in ('temperature', 'precision', 'from-scale', 'swap', 'to-scale'):
        page.keyboard.press('Tab')
        expect(by_id(page, field_id)).to_be_focused()
    page.keyboard.press('Tab')
    expect(page.get_by_role('button', name='Convert', exact=True)).to_be_focused()
    page.keyboard.press('Enter')
    expect(by_id(page, 'history-list').locator('li')).to_have_count(1)
    by_id(page, 'temperature').fill('100')
    result(page, '212.00', '°F')
    expect(by_id(page, 'history-list').locator('li')).to_have_count(1)
    by_id(page, 'temperature').press('Enter')
    expect(by_id(page, 'history-list').locator('li')).to_have_count(2)
    assert page.url.split('#')[0] == url

    cases = [
        ('0', 'C', 'F', 'reading', 2, '32.00', '°F'),
        ('98.6', 'F', 'C', 'reading', 2, '37.00', '°C'),
        ('−40', 'C', 'F', 'reading', 2, '−40.00', '°F'),
        ('1e2', 'C', 'K', 'reading', 3, '373.150', 'K'),
        ('0', 'K', 'F', 'reading', 2, '−459.67', '°F'),
        ('-459.67', 'F', 'K', 'reading', 2, '0.00', 'K'),
        ('-273.15', 'C', 'K', 'reading', 4, '0.0000', 'K'),
        ('8e307', 'C', 'F', 'reading', 2, '1.44e+308', '°F'),
        ('1e−8', 'K', 'K', 'reading', 2, '1.00e−8', 'K'),
        ('18', 'F', 'K', 'difference', 0, '10', 'ΔK'),
        ('−12.5', 'K', 'F', 'difference', 3, '−22.500', 'Δ°F'),
        ('−1e−3', 'C', 'K', 'difference', 6, '−0.001000', 'ΔK'),
    ]
    for value, source, target, mode, places, number, unit in cases:
        config(page, value, source, target, mode, places)
        result(page, number, unit)
        expect(by_id(page, f'{mode}-context')).to_be_visible()
    expect(by_id(page, 'rule')).to_have_text('ΔK = ΔC')
    expect(by_id(page, 'history-list').locator('li')).to_have_count(2)

    invalid = [
        ('12abc', 'C', 'Enter a number'), ('1,5', 'C', 'Enter a number'),
        ('1e309', 'C', 'input is outside'), ('1e-400', 'C', 'input is outside'),
        ('1e308', 'C', 'result is outside'), ('0' * 65, 'C', 'at most 64'),
        ('-273.16', 'C', '−273.15 °C'), ('-460', 'F', '−459.67 °F'), ('−0.1', 'K', '0 K'),
    ]
    for value, source, message in invalid:
        config(page, value, source)
        expect(by_id(page, 'input-error')).to_contain_text(message)
        expect(by_id(page, 'temperature')).to_have_attribute('aria-invalid', 'true')
        expect(by_id(page, 'result-value')).to_have_text('—')
        expect(by_id(page, 'copy')).to_be_disabled()
    by_id(page, 'temperature').fill('  ')
    expect(by_id(page, 'input-error')).to_be_empty()
    page.get_by_role('button', name='Convert', exact=True).click()
    expect(by_id(page, 'input-error')).to_have_text('Enter a temperature first.')
    expect(by_id(page, 'temperature')).to_be_focused()
    expect(by_id(page, 'history-list').locator('li')).to_have_count(2)

    config(page, '100', 'F', 'C', places=0)
    result(page, '38', '°C')
    by_id(page, 'swap').click()
    expect(by_id(page, 'from-scale')).to_have_value('C')
    expect(by_id(page, 'to-scale')).to_have_value('F')
    assert 37.77 < float(by_id(page, 'temperature').input_value()) < 37.79
    result(page, '100', '°F')
    config(page, 'bad-number')
    by_id(page, 'swap').click()
    expect(by_id(page, 'temperature')).to_have_value('bad-number')
    expect(by_id(page, 'copy')).to_be_disabled()

    config(page, '-12.5', 'K', 'F', 'difference', places=3)
    save(page)
    save(page)
    expect(by_id(page, 'history-list').locator('li')).to_have_count(3)
    page.reload()
    result(page, '96.80', '°F')
    page.get_by_role('button', name='Restore −12.5 ΔK → −22.500 Δ°F').click()
    expect(by_id(page, 'temperature')).to_be_focused()
    expect(by_id(page, 'precision')).to_have_value('3')
    expect(by_id(page, 'difference')).to_be_checked()
    result(page, '−22.500', 'Δ°F')
    page.get_by_role('button', name='Water freezes* 0 °C', exact=True).click()
    expect(by_id(page, 'reading')).to_be_checked()
    expect(by_id(page, 'temperature')).to_have_value('0')
    expect(by_id(page, 'temperature')).to_be_focused()
    result(page, '32.000', '°F')
    expect(by_id(page, 'rail-marker')).to_have_attribute('visibility', 'visible')
    by_id(page, 'temperature').fill('111')
    expect(by_id(page, 'rail-marker')).to_have_attribute('visibility', 'hidden')
    expect(by_id(page, 'rail-label')).to_have_text('Above the shown range')
    by_id(page, 'temperature').fill('−51')
    expect(by_id(page, 'rail-label')).to_have_text('Below the shown range')
    expect(by_id(page, 'history-list').locator('li')).to_have_count(3)

    for i in range(12):
        by_id(page, 'temperature').fill(str(i))
        save(page)
    expect(by_id(page, 'history-list').locator('li')).to_have_count(8)
    expect(by_id(page, 'history-list').locator('li').first).to_contain_text('11 °C')
    expect(by_id(page, 'history-list').locator('li').last).to_contain_text('4 °C')
    by_id(page, 'clear-history').click()
    expect(by_id(page, 'recent-heading')).to_be_focused()
    expect(by_id(page, 'empty-history')).to_be_visible()
    page.reload()
    expect(by_id(page, 'empty-history')).to_be_visible()
    assert page.evaluate('(key) => localStorage.getItem(key)', HISTORY_KEY) is None
    if clipboard_permissions:
        by_id(page, 'copy').click()
        expect(by_id(page, 'copy-status')).to_have_text('Copied 96.80 °F.')
        assert page.evaluate('navigator.clipboard.readText()') == '96.80 °F'

    widths = [320, 390, 768, 1024, 1440]
    for width in widths:
        page.set_viewport_size({'width': width, 'height': 900})
        config(page, '−9.8765e300', 'C', 'F', 'difference', places=6)
        result(page, '−1.777770e+301', 'Δ°F')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        expect(by_id(page, 'result-value')).to_be_visible()
        for node in (by_id(page, 'temperature'), by_id(page, 'swap'), by_id(page, 'copy')):
            rect = node.bounding_box()
            assert rect and rect['width'] >= 24 and rect['height'] >= 24, rect
    assert not (errors or external or failed), (errors, external, failed)
    context.close()

    context = browser.new_context()
    context.add_init_script('''
      Object.defineProperty(window, 'localStorage', {get() { throw new DOMException('Blocked', 'SecurityError'); }});
      Object.defineProperty(navigator, 'clipboard', {value: {writeText: () => Promise.reject(new Error('Blocked'))}});
    ''')
    page = context.new_page()
    page.goto(url)
    result(page, '96.80', '°F')
    expect(by_id(page, 'history-note')).to_contain_text('storage is unavailable')
    by_id(page, 'copy').click()
    expect(by_id(page, 'copy-status')).to_contain_text('Clipboard access is blocked')
    selection = page.evaluate('getSelection().toString()')
    assert '96.80' in selection and '°F' in selection, repr(selection)
    save(page)
    expect(by_id(page, 'history-list').locator('li')).to_have_count(1)
    by_id(page, 'clear-history').click()
    expect(by_id(page, 'history-status')).to_contain_text('could not be confirmed')
    expect(by_id(page, 'empty-history')).to_be_visible()
    save(page)
    page.reload()
    expect(by_id(page, 'empty-history')).to_be_visible()
    context.close()

    context = browser.new_context(java_script_enabled=False)
    page = context.new_page()
    page.goto(url)
    expect(by_id(page, 'script-note')).to_be_visible()
    expect(by_id(page, 'temperature')).to_be_disabled()
    expect(by_id(page, 'rule')).to_be_visible()
    expect(page.get_by_role('button', name='Room reference 20 °C')).to_be_disabled()
    context.close()
    return {
        'engineVersion': browser.version, 'knownAnswerCases': len(cases),
        'invalidCases': len(invalid) + 1, 'viewportWidths': widths,
        'keyboardSubmit': 'pass', 'swapUsesUnroundedValue': 'pass',
        'historyAndPresets': 'pass', 'historyWithoutStorage': 'pass',
        'clipboardPermissionGranted': 'pass' if clipboard_permissions else 'not tested',
        'clipboardPermissionDenied': 'pass', 'javascriptDisabled': 'pass',
        'mainBrowserPageErrors': errors, 'mainBrowserExternalRequests': external,
    }


def axe_sample(browser, url, script_path):
    reports = {}
    context = browser.new_context(bypass_csp=True)
    page = context.new_page()
    for state, width in [('reading', 1440), ('difference', 390), ('invalid', 320)]:
        page.set_viewport_size({'width': width, 'height': 950})
        page.goto(url)
        expect(by_id(page, 'script-note')).to_be_hidden()
        if state == 'difference':
            config(page, '-12.5', 'K', 'F', 'difference', places=3)
            save(page)
        elif state == 'invalid':
            config(page, '12abc')
        page.add_script_tag(path=script_path)
        report = page.evaluate('''async () => {
          const a = await axe.run({ runOnly: { type: 'tag',
            values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
          return { version: a.testEngine.version,
            violations: a.violations.map((x) => x.id), incomplete: a.incomplete.map((x) => x.id) };
        }''')
        reports[state] = report
        assert not report['violations'], reports
    context.close()
    return reports


def capture(browser, url, dest):
    dest.mkdir(parents=True, exist_ok=True)
    context = browser.new_context(viewport={'width': 1440, 'height': 925}, device_scale_factor=1)
    page = context.new_page()
    page.goto(url)
    config(page, '98.6', 'F', 'C'); save(page)
    config(page, '10', 'C', 'F', 'difference', places=1); save(page)
    config(page, '36', 'C', 'F'); save(page)
    by_id(page, 'temperature').fill('36')
    by_id(page, 'temperature').blur()
    page.evaluate('window.scrollTo(0, 0)')
    page.mouse.move(1, 1)
    page.screenshot(path=dest / 'workbench-desktop.png', full_page=True)
    context.close()

    context = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=1, has_touch=True)
    page = context.new_page()
    page.goto(url)
    config(page, '-12.5', 'K', 'F', 'difference', places=3)
    by_id(page, 'temperature').blur()
    page.evaluate('window.scrollTo(0, 0)')
    page.screenshot(path=dest / 'workbench-mobile.png', full_page=True)
    context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, default=ROOT / 'test-results' / 'browser')
    parser.add_argument('--axe', type=Path, help='Path to an optional local axe.min.js file')
    parser.add_argument('--screenshots', type=Path, help='Optional destination for release PNGs')
    args = parser.parse_args()
    report = {}
    with preview() as url, sync_playwright() as playwright:
        for engine in (playwright.chromium, playwright.firefox):
            with engine.launch() as browser:
                print(f'Checking {engine.name} {browser.version}', flush=True)
                report[engine.name] = validate(browser, url, clipboard_permissions=engine.name == 'chromium')
                if args.axe:
                    report[engine.name]['axe'] = axe_sample(browser, url, args.axe)
                if args.screenshots and engine.name == 'chromium':
                    capture(browser, url, args.screenshots)
    args.out.mkdir(parents=True, exist_ok=True)
    (args.out / 'browser-results.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    print('Browser checks passed. Evidence:', args.out / 'browser-results.json')


if __name__ == '__main__':
    main()
