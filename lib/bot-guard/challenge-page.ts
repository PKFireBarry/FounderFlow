// The human check page. It's self-contained (inline CSS and script, which
// the site's Content Security Policy already allows) so it costs no extra
// requests and needs no third-party captcha service.
//
// The visitor presses a button, the browser does a short proof-of-work
// (about 65k SHA-256 hashes), and the answer goes to /api/human-check, which
// sets a pass cookie and reloads the page they asked for.

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export function renderChallengePage(challenge: string): string {
  const safeChallenge = escapeHtml(challenge);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Quick check | FounderFlow</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: #0b0b0f; color: #f4f4f5; }
  main { max-width: 26rem; padding: 2rem; text-align: center; }
  h1 { font-size: 1.4rem; margin: 0 0 .75rem; }
  p { color: #a1a1aa; line-height: 1.5; margin: 0 0 1.5rem; }
  button { font: inherit; font-weight: 600; padding: .8rem 1.6rem; border-radius: .6rem; border: 0; background: #f4f4f5; color: #0b0b0f; cursor: pointer; }
  button[disabled] { opacity: .6; cursor: progress; }
  #status { margin-top: 1rem; min-height: 1.5rem; font-size: .9rem; color: #a1a1aa; }
</style>
</head>
<body>
<main>
  <h1>Quick check before you continue</h1>
  <p>You've opened a lot of pages very quickly, which is what scrapers do. Press the button and your browser will confirm you're a person. It takes a second or two.</p>
  <button id="go" type="button">I'm a person, continue</button>
  <div id="status" role="status" aria-live="polite"></div>
  <noscript><p>Please turn on JavaScript to continue.</p></noscript>
</main>
<script>
(function () {
  var challenge = "${safeChallenge}";
  var button = document.getElementById('go');
  var status = document.getElementById('status');
  var enc = new TextEncoder();

  function zeroBits(bytes) {
    var bits = 0;
    for (var i = 0; i < bytes.length; i++) {
      if (bytes[i] === 0) { bits += 8; continue; }
      bits += Math.clz32(bytes[i]) - 24;
      break;
    }
    return bits;
  }

  async function solve(difficulty) {
    var counter = 0;
    while (true) {
      var batch = [];
      for (var j = 0; j < 256; j++) {
        batch.push(crypto.subtle.digest('SHA-256', enc.encode(challenge + ':' + (counter + j))));
      }
      var results = await Promise.all(batch);
      for (var k = 0; k < results.length; k++) {
        if (zeroBits(new Uint8Array(results[k])) >= difficulty) return String(counter + k);
      }
      counter += 256;
    }
  }

  function difficultyOf(token) {
    try {
      var body = token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(atob(body + '==='.slice((body.length + 3) % 4))).d || 16;
    } catch (e) { return 16; }
  }

  button.addEventListener('click', async function () {
    button.disabled = true;
    status.textContent = 'Checking…';
    try {
      var solution = await solve(difficultyOf(challenge));
      var res = await fetch('/api/human-check', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ challenge: challenge, solution: solution })
      });
      if (res.ok) { status.textContent = 'Thanks, loading your page…'; location.reload(); return; }
      status.textContent = res.status === 429 ? 'Too many tries. Please wait a few minutes.' : 'That didn\\'t work. Reloading to try again…';
      if (res.status !== 429) setTimeout(function () { location.reload(); }, 1500);
    } catch (e) {
      status.textContent = 'Something went wrong. Please reload the page.';
      button.disabled = false;
    }
  });
})();
</script>
</body>
</html>`;
}
