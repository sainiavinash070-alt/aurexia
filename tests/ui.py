"""Browser check of sign-up, login, dashboard and admin gating against a STUB Supabase (not a real project).
Build with VITE_SUPABASE_URL=https://stub.supabase.co VITE_SUPABASE_ANON_KEY=stub, serve at /aurexia/, then run."""
import base64, json, sys, time
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4174/aurexia/'
state = {'aal': 'aal1', 'roles': [], 'factor': False}
def b64(d): return base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip('=')
def user():
    f = [{'id': 'f1', 'factor_type': 'totp', 'status': 'verified'}] if state['factor'] else []
    return {'id': 'u1', 'aud': 'authenticated', 'email': 't@example.test', 'factors': f, 'user_metadata': {}, 'app_metadata': {}}
def session():
    exp = int(time.time()) + 3600
    return {'access_token': f"{b64({'alg':'HS256','typ':'JWT'})}.{b64({'sub':'u1','exp':exp,'aal':state['aal']})}.c2ln", 'refresh_token': 'r', 'token_type': 'bearer', 'expires_in': 3600, 'expires_at': exp, 'user': user()}
def practice():
    return {'enabled': True, 'max_order': None, 'balance': 10000 - 1000 * len(state.get('orders', [])), 'orders': state.get('orders', []), 'stakes': state.get('stakes', []),
            'plans': [{'id': 'pp1', 'name': 'Practice 7 days', 'lock_days': 7, 'reward_rate': None, 'min_grams': 0.000001, 'max_grams': 1000, 'enabled': True}]}
def handle(route):
    req, url = route.request, route.request.url
    h = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'content-range'}
    def send(body, status=200, extra={}): route.fulfill(status=status, headers={**h, **extra}, content_type='application/json', body=json.dumps(body))
    if req.method == 'OPTIONS': return send({})
    if '/auth/v1/signup' in url: return send(user())
    if '/auth/v1/otp' in url: state['otp'] = req.post_data_json; return send({})
    if '/auth/v1/resend' in url: return send({})
    if '/auth/v1/verify' in url:
        if req.post_data_json.get('token') != '123456': return send({'code': 'otp_expired', 'msg': 'Token has expired or is invalid'}, 403)
        return send(session())
    if '/auth/v1/token' in url:
        if req.post_data_json.get('password') != 'correct-password': return send({'code': 'invalid_credentials', 'msg': 'Invalid login credentials'}, 400)
        return send(session())
    if '/auth/v1/user' in url: return send(user())
    if '/factors/' in url and '/verify' in url: state['aal'] = 'aal2'; return send(session())
    if '/challenge' in url: return send({'id': 'c1', 'type': 'totp', 'expires_at': int(time.time()) + 300})
    if '/rest/v1/buy_orders' in url and 'status=eq.settled' in url and state.get('holding'): return send([{'id': 'o1', 'created_at': '2026-01-05T10:00:00Z', 'grams': 5, 'price_aed_per_gram': 400}])
    if '/rest/v1/' in url and '/rpc/' not in url and any(t in url for t in ('buy_orders', 'sell_orders', 'token_transactions', 'staking_positions', 'support_tickets')) and req.method == 'GET': state.setdefault('urls', []).append(url)
    if '/rpc/practice_state' in url: return send(practice())
    if '/rpc/practice_buy' in url:
        o = {'id': 'lot00001-x', 'side': 'buy', 'grams': 2.5, 'left': 2.5, 'unit_price': 400, 'fee': 0, 'tax': 0, 'total': 1000, 'created_at': '2026-01-05T10:00:00Z'}; state['orders'] = [o]; return send(o)
    if '/rpc/practice_stake' in url:
        k = {'id': 'stake001-x', 'lot_id': 'lot00001-x', 'plan_name': 'Practice 7 days', 'grams': 2.5, 'lock_days': 7, 'reward_rate': None, 'created_at': '2026-01-06T10:00:00Z', 'unlocks_at': '2099-01-13T10:00:00Z', 'released_at': None, 'reward_grams': None}; state['stakes'] = [k]; return send(k)
    if '/rpc/admin_practice_record' in url: state['record'] = req.post_data_json; return send('r1')
    if '/rpc/practice_notifications' in url: return send([{'id': 'n1', 'title': 'Hello from admin', 'body': 'Practice message', 'created_at': '2026-01-05T10:00:00Z'}])
    if '/rpc/practice_release' in url: state['released'] = True; return send({})
    if '/rpc/practice_admin_overview' in url:
        if not state.get('overview'): return send({'message': 'Could not find the function public.practice_admin_overview in the schema cache'}, 404)
        t = '2026-01-05T10:00:00Z'
        return send({'price': {'price': 400, 'price_at': t}, 'totals': {'users': 1, 'balance': 9000, 'buys': 2, 'buy_aed': 1000, 'sells': 0, 'sell_aed': 0, 'fees': 0, 'grams': 2.5, 'stakes': 1, 'staked_grams': 2.5},
          'users': [{'user_id': 'u2', 'full_name': 'Asha Practice', 'balance_aed': 9000, 'grams': 2.5, 'orders': 2, 'stakes': 1, 'created_at': t}],
          'records': [], 'notes': [], 'rewards': 0, 'orders': [{'id': 'o', 'checked': False, 'can_undo': True, 'user_id': 'u2', 'full_name': 'Asha Practice', 'side': 'buy', 'grams': 2.5, 'unit_price': 400, 'total': 1000, 'created_at': t}],
          'stakes': [{'id': 'k', 'user_id': 'u2', 'full_name': '', 'plan_name': 'Practice 7 days', 'grams': 2.5, 'created_at': t, 'unlocks_at': t, 'released_at': None, 'reward_grams': None}]})
    if '/rpc/practice_admin' in url: return send({'settings': {'enabled': True, 'start_balance_aed': 10000, 'max_order_aed': None}, 'plans': practice()['plans']})
    if '/rpc/fee_quote' in url and state.get('fees'): return send({'unit_price': 404, 'spread_pct': 1, 'value': 970, 'fee': 28, 'tax': 2, 'tax_pct': 5, 'total': 1000, 'grams': 2.4})
    if '/rpc/fee_quote' in url: return send(None)
    if '/rpc/public_staking_plans' in url: return send([{'id': 'p1', 'name': 'Test plan', 'lock_days': 90, 'reward_rate': 5, 'min_grams': 1, 'max_grams': 100}])
    if '/rest/v1/user_roles' in url: return send([{'role': r, 'user_id': 'u1', 'created_at': 'x'} for r in state['roles']])
    if '/rest/v1/profiles' in url and 'full_name' in url and 'created_at' not in url: return send([{'full_name': 'Stub User', 'account_status': 'active'}])
    if '/rest/v1/' in url: return send([], extra={'content-range': '0-0/0'})
    return send({})
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.route('https://stub.supabase.co/**', handle)
    def ok(name, text):
        pg.get_by_text(text, exact=False).first.wait_for(timeout=6000); print('PASS', name, flush=True)
    def go(r): pg.goto(BASE + r + '/')
    def fill(**kw):
        for k, v in kw.items(): pg.fill(f'[name={k}]', v)
    go('dashboard'); ok('signed-out visitor is sent to login', 'Forgot password?')
    go('register'); fill(full_name='Stub User', email='t@example.test', password='correct-password'); pg.check('input[type=checkbox]'); pg.click('button[type=submit]'); d = pg.locator('dialog.otp[open]'); d.wait_for(); ok('sign-up opens the email code popup', 'Check your email'); assert d.get_by_role('button', name='Resend in').is_disabled()
    d.get_by_label('Email code').fill('000000'); d.get_by_role('button', name='Verify code').click(); ok('wrong code is refused', 'wrong or has expired'); pg.screenshot(path='/tmp/shots/otp.png')
    d.get_by_label('Email code').fill('123456'); d.get_by_role('button', name='Verify code').click(); ok('right code completes registration', 'Registration successful'); pg.wait_for_timeout(900); pg.screenshot(path='/tmp/shots/regpop.png'); pg.locator('dialog[open]').get_by_role('button', name='Done').click()
    pg.evaluate('localStorage.clear()'); go('login'); pg.get_by_role('button', name='Email code', exact=True).click(); fill(email='t@example.test'); pg.get_by_role('button', name='Email me a code').click(); d = pg.locator('dialog.otp[open]'); d.wait_for(); assert state['otp']['create_user'] is False; d.get_by_label('Email code').fill('123456'); d.get_by_role('button', name='Verify code').click(); ok('email code signs in', 'Login successful'); pg.locator('dialog[open]').get_by_role('button', name='Done').click()
    pg.evaluate('localStorage.clear()')
    go('forgot-password'); fill(email='t@example.test'); pg.click('button[type=submit]'); ok('password reset request', 'a reset link has been sent')
    go('login'); fill(email='t@example.test', password='wrong-password'); pg.click('button[type=submit]'); ok('wrong password is refused', 'Invalid login credentials')
    fill(password='correct-password'); pg.click('button[type=submit]'); ok('login opens dashboard', 'Welcome, Stub User'); ok('admin message reaches dashboard', 'Hello from admin'); ok('practice account is shown', '10,000.00 virtual')
    for name, confirm in [('Deposit', 'Confirm deposit'), ('Withdraw', 'Confirm withdraw')]:
        pg.get_by_role('button', name=name, exact=True).click(); d = pg.locator('dialog[open]'); d.wait_for()
        assert d.get_by_role('button', name=confirm).is_disabled(); d.get_by_role('button', name='Close').click()
    print('PASS deposit and withdraw cannot be confirmed', flush=True)
    ok('empty practice graph', 'starts with your first practice purchase'); ok('no practice gold yet', 'No practice gold yet')
    pg.get_by_role('button', name='Practice Buy', exact=True).click(); d = pg.locator('dialog[open]'); d.get_by_label('Amount (virtual AED)').fill('1000'); d.get_by_role('button', name='Confirm practice buy').click()
    d.get_by_text('Practice receipt').wait_for(); d.get_by_text('Practice buy successful').wait_for(); assert d.locator('.fireworks').count() == 1; assert pg.evaluate("document.querySelector('canvas.burst-rain').matches(':popover-open')"); print('PASS gold rain burst on practice buy'); pg.wait_for_timeout(900); assert 'No cash value' in d.inner_text(); pg.screenshot(path='/tmp/shots/receipt.png'); d.get_by_role('button', name='Close').click(); print('PASS practice buy gives a virtual receipt', flush=True)
    ok('portfolio shows the purchase', 'at AED 400.00 virtual per gram'); pg.locator('.pair svg').first.wait_for(); print('PASS practice investment graph')
    pg.get_by_role('button', name='Practice Stake', exact=True).first.click(); d = pg.locator('dialog[open]'); d.get_by_role('button', name='Confirm practice stake').click(); d.get_by_text('Practice receipt').wait_for(); assert d.locator('.fireworks').count() == 0; d.get_by_role('button', name='Close').click()
    ok('stake is locked', 'locked until'); assert pg.locator('.pair svg').count() == 2; print('PASS practice stake and staking graph')
    pg.screenshot(path='/tmp/shots/dash.png', full_page=True)
    pg.set_viewport_size({'width': 390, 'height': 844}); assert pg.evaluate('document.documentElement.scrollWidth-innerWidth') <= 0; pg.screenshot(path='/tmp/shots/mobdash.png', full_page=True); print('PASS practice dashboard fits mobile'); pg.set_viewport_size({'width': 1280, 'height': 720})
    for r, text in [('explorer', 'lot00001'), ('token', '2.5000 virtual'), ('tokenization', 'Using your practice gold'), ('vault', 'Your practice vault'), ('reserves', '100% (by definition)'), ('wallet', 'Practice history'), ('portfolio', 'Practice portfolio'), ('staking', 'Practice 7 days')]:
        go(r); ok('practice page ' + r, text)
    go('tokenization'); pg.get_by_role('button', name='Next step').click(); ok('walkthrough steps', 'Practice step 2 of 6')
    for _ in range(4): pg.get_by_role('button', name='Next step').click()
    pg.get_by_role('button', name='Finish walkthrough').click(); ok('tokenization success popup', 'Practice tokenization complete'); pg.wait_for_timeout(1400); pg.screenshot(path='/tmp/shots/pop.png'); pg.locator('dialog[open]').get_by_role('button', name='Done').click()
    go('wallet'); ok('wallet lists practice gold', 'sell, stake or unlock'); assert pg.locator('main').get_by_role('button', name='Practice Buy').count() == 1
    state['stakes'][0]['unlocks_at'] = '2020-01-01T00:00:00Z'; pg.reload(); pg.get_by_role('button', name='Unlock practice gold').click(); pg.wait_for_timeout(500); assert state.get('released'); print('PASS wallet releases an unlocked stake', flush=True)
    state['stakes'] = []; pg.reload(); pg.locator('.item').get_by_role('button', name='Practice Sell').wait_for(); pg.locator('.item').get_by_role('button', name='Practice Stake').wait_for(); print('PASS wallet offers sell and stake per purchase', flush=True)
    go('wallet'); assert pg.locator('main button', has_text='Deposit').count() == 0 and pg.locator('main button', has_text='Withdraw').count() == 0; go('dashboard'); pg.get_by_text('Practice account').first.wait_for()
    state['fees'] = True; pg.get_by_role('button', name='Practice Buy').click(); d = pg.locator('dialog[open]'); d.get_by_label('Amount (virtual AED)').fill('1000'); d.get_by_text('Gold you would get').wait_for(); assert 'Tax (5%)' in d.inner_text(); d.get_by_role('button', name='Close').click(); print('PASS popup shows fee breakdown', flush=True); state['fees'] = False
    go('master-admin'); ok('customer is refused admin', 'Access denied'); ok('admin says which role is missing', 'has no staff role'); ok('admin offers authenticator setup', 'Set up authenticator app'); pg.screenshot(path='/tmp/shots/adm.png', full_page=True); assert pg.locator('footer').count() == 0 and pg.locator('.links').count() == 0; print('PASS admin has no public menu')
    pg.locator('header').get_by_role('button', name='Sign out').click(); ok('admin has its own sign-in', 'Staff accounts only'); ok('admin says not signed in', 'You are not signed in'); fill(email='t@example.test', password='correct-password'); pg.click('button[type=submit]'); ok('signing in stays on admin', 'Access denied'); assert pg.url.rstrip('/').endswith('master-admin')
    state['roles'] = ['customer_support']; pg.reload(); ok('staff without second factor is stopped', 'requires two-step verification')
    state['factor'] = True; pg.evaluate('localStorage.clear()'); go('login'); fill(email='t@example.test', password='correct-password'); pg.click('button[type=submit]'); ok('enrolled user must enter code', '6-digit code from your authenticator')
    fill(code='123456'); pg.click('button[type=submit]'); ok('code accepted', 'Welcome, Stub User')
    go('master-admin'); ok('staff sees admin', 'PRACTICE MODE')
    nav = pg.locator('nav.side')
    def has(n): return nav.get_by_role('button', name=n, exact=True).count()
    assert has('Support messages') == 1 and has('Audit log') == 0 and has('Dashboard') == 0; print('PASS menu limited by role')
    state['roles'] = ['super_admin']; pg.reload(); ok('admin opens on the practice dashboard', 'Practice dashboard')
    for gone in ['KYC Management', 'Staking Plans']: assert has(gone) == 0, gone
    ok('dashboard without the new SQL says what to run', '20270103000000_practice_admin.sql')
    state['overview'] = True; pg.get_by_role('button', name='Refresh').click(); ok('dashboard shows totals', '2 · AED'); ok('price status', 'orders use this price')
    pg.screenshot(path='/tmp/shots/admin.png', full_page=True)
    for n, text in [('Users', 'Asha Practice'), ('Buy Orders', 'Undo and refund'), ('Sell Orders', 'practice sell order'), ('Wallet Management', 'Update virtual balance'), ('Reward Settlements', 'Settle (virtual)'), ('Gold Inventory', 'Add sample record'), ('Vault Management', 'Sample vault name'), ('Reserve Verification', 'Sample counts add up'), ('Token Management', 'Sample AURG quantity'), ('Reward Funding', 'Sample pool'), ('Payment Management', 'koi paisa'), ('Physical Redemption', 'Request name'), ('Notifications', 'Send in-app message'), ('Website CMS', 'Publish announcement'), ('Stakes', 'Ready to release'), ('Plans', 'Create practice plan'), ('Settings', 'Starting virtual balance'), ('Staff & roles', 'Give role'), ('Audit log', 'No changes recorded yet')]:
        nav.get_by_role('button', name=n, exact=True).click(); ok('admin section ' + n, text)
    nav.get_by_role('button', name='Gold Inventory').click(); pg.get_by_label('Sample bar name').fill('Bar 1'); pg.get_by_label('Weight (grams)').fill('100'); pg.get_by_role('button', name='Add sample record').click(); ok('sample record saves', 'Saved (practice)'); assert state.get('record'); pg.screenshot(path='/tmp/shots/module.png')
    nav.get_by_role('button', name='Settings').click(); ok('practice fees', 'Practice fees (optional)'); assert pg.get_by_text('Save withdrawal fees').count() == 0
    pg.set_viewport_size({'width': 390, 'height': 844}); nav.get_by_role('button', name='Dashboard').click(); pg.evaluate('scrollTo(0,0)'); pg.wait_for_timeout(900); assert pg.evaluate('document.documentElement.scrollWidth-innerWidth') <= 0; pg.screenshot(path='/tmp/shots/madmin.png'); print('PASS admin fits mobile')
    pg.set_viewport_size({'width': 390, 'height': 844}); go(''); pg.locator('.scene').wait_for(); P = "parseFloat(document.querySelector('.scene').style.getPropertyValue('--p'))"
    pg.locator('.stage').scroll_into_view_if_needed(); pg.wait_for_timeout(900); first = pg.evaluate(P); pg.screenshot(path='/tmp/shots/mobhome.png'); pg.mouse.wheel(0, 250); pg.wait_for_timeout(900); assert pg.evaluate(P) > first; pg.screenshot(path='/tmp/shots/mob3d.png'); print('PASS 3D scene turns with scroll', flush=True); pg.evaluate('scrollTo(0,0)')
    for y in range(0, 9000, 500): pg.mouse.wheel(0, 500); pg.wait_for_timeout(120)
    pg.wait_for_timeout(900); hidden = pg.evaluate("[...document.querySelectorAll('.reveal:not(.in)')].filter(e=>e.getBoundingClientRect().top<innerHeight).length"); assert hidden == 0, hidden
    assert pg.evaluate('document.documentElement.scrollWidth-innerWidth') <= 0; print('PASS scroll reveal shows everything on phone', flush=True)
    pg.set_viewport_size({'width': 1280, 'height': 720}); go(''); pg.locator('.stage').scroll_into_view_if_needed(); pg.wait_for_timeout(900); pg.screenshot(path='/tmp/shots/home.png')
    assert not errs, errs
    b.close()
