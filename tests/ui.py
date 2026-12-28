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
def handle(route):
    req, url = route.request, route.request.url
    h = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'content-range'}
    def send(body, status=200, extra={}): route.fulfill(status=status, headers={**h, **extra}, content_type='application/json', body=json.dumps(body))
    if req.method == 'OPTIONS': return send({})
    if '/auth/v1/signup' in url: return send(user())
    if '/auth/v1/token' in url:
        if req.post_data_json.get('password') != 'correct-password': return send({'code': 'invalid_credentials', 'msg': 'Invalid login credentials'}, 400)
        return send(session())
    if '/auth/v1/user' in url: return send(user())
    if '/verify' in url: state['aal'] = 'aal2'; return send(session())
    if '/challenge' in url: return send({'id': 'c1', 'type': 'totp', 'expires_at': int(time.time()) + 300})
    if '/rest/v1/buy_orders' in url and 'status=eq.settled' in url and state.get('holding'): return send([{'id': 'o1', 'created_at': '2026-01-05T10:00:00Z', 'grams': 5, 'price_aed_per_gram': 400}])
    if '/rest/v1/' in url and '/rpc/' not in url and any(t in url for t in ('buy_orders', 'sell_orders', 'token_transactions', 'staking_positions', 'support_tickets')) and req.method == 'GET': state.setdefault('urls', []).append(url)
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
    go('register'); fill(full_name='Stub User', email='t@example.test', password='correct-password'); pg.check('input[type=checkbox]'); pg.click('button[type=submit]'); ok('sign-up asks for email verification', 'Check your email')
    go('forgot-password'); fill(email='t@example.test'); pg.click('button[type=submit]'); ok('password reset request', 'a reset link has been sent')
    go('login'); fill(email='t@example.test', password='wrong-password'); pg.click('button[type=submit]'); ok('wrong password is refused', 'Invalid login credentials')
    fill(password='correct-password'); pg.click('button[type=submit]'); ok('login opens dashboard', 'Welcome, Stub User'); ok('empty data shows no records', 'No purchases yet.')
    for name, confirm in [('Buy Gold', 'Confirm buy'), ('Sell Gold', 'Confirm sell'), ('Deposit', 'Confirm deposit'), ('Withdraw', 'Confirm withdraw')]:
        pg.get_by_role('button', name=name, exact=True).click(); d = pg.locator('dialog[open]'); d.wait_for()
        assert d.get_by_role('button', name=confirm).is_disabled(); d.get_by_role('button', name='Close').click()
    print('PASS popups open and cannot confirm', flush=True)
    ok('empty investment graph', 'starts with your first completed purchase')
    ok('nothing to stake without a purchase', 'You do not own any gold yet')
    assert pg.get_by_role('button', name='Stake', exact=True).count() == 0; print('PASS no stake button without a holding')
    assert all('user_id=eq.u1' in u for u in state['urls']); print('PASS every dashboard record query is limited to the signed-in user')
    state['holding'] = True; pg.reload(); pg.locator('.pair svg').first.wait_for(); ok('investment graph draws from purchases', 'Value at today')
    ok('staking graph empty state', 'starts with your first stake'); ok('holding shows its purchase price', 'at AED 400.00 per gram')
    pg.get_by_role('button', name='Stake', exact=True).click(); d = pg.locator('dialog[open]'); d.get_by_text('Price recorded at purchase').wait_for()
    assert 'Locked for 90 days' in d.inner_text() and d.locator('input').count() == 0 and d.get_by_role('button', name='Confirm stake').is_disabled()
    pg.screenshot(path='/tmp/shots/stake.png'); d.get_by_role('button', name='Close').click(); print('PASS stake popup uses the purchase, no free amount', flush=True)
    pg.screenshot(path='/tmp/shots/dash.png', full_page=True); state['holding'] = False
    state['fees'] = True; pg.get_by_role('button', name='Buy Gold').click(); d = pg.locator('dialog[open]'); d.locator('input').fill('1000'); d.get_by_text('Gold you would get').wait_for(); assert 'Tax (5%)' in d.inner_text(); d.get_by_role('button', name='Close').click(); print('PASS popup shows fee breakdown', flush=True); state['fees'] = False
    go('master-admin'); ok('customer is refused admin', 'Access denied'); assert pg.locator('footer').count() == 0 and pg.locator('.links').count() == 0; print('PASS admin has no public menu')
    pg.get_by_role('button', name='Sign out').click(); ok('admin has its own sign-in', 'Staff accounts only'); fill(email='t@example.test', password='correct-password'); pg.click('button[type=submit]'); ok('signing in stays on admin', 'Access denied'); assert pg.url.rstrip('/').endswith('master-admin')
    state['roles'] = ['customer_support']; pg.reload(); ok('staff without second factor is stopped', 'requires two-step verification')
    state['factor'] = True; pg.evaluate('localStorage.clear()'); go('login'); fill(email='t@example.test', password='correct-password'); pg.click('button[type=submit]'); ok('enrolled user must enter code', '6-digit code from your authenticator')
    fill(code='123456'); pg.click('button[type=submit]'); ok('code accepted', 'Welcome, Stub User')
    go('master-admin'); ok('staff sees admin', 'Registered accounts')
    assert pg.get_by_role('button', name='Support Tickets').count() == 1 and pg.get_by_role('button', name='Audit Logs').count() == 0; print('PASS menu limited by role')
    state['roles'] = ['super_admin']; pg.reload(); pg.get_by_role('button', name='Staking Plans').click(); ok('super admin gets the plan editor', 'Reward percentage'); pg.get_by_role('button', name='Fees & Deductions').click(); ok('super admin gets the fee editor', 'Nothing is set until you save it')
    pg.screenshot(path='/tmp/shots/admin.png', full_page=True)
    assert not errs, errs
    b.close()
