/* RigRoute Dispatch carrier intake.
   Saves to the same portfolio_leads table as the Ace Apps contact form.
   If that save fails, the prefilled email link and the phone number stay on screen. */
(function () {
  const form = document.getElementById('carrier');
  if (!form) return;

  const SB = 'https://czjwiudbasqwlwvezmaz.supabase.co';
  const KEY = 'sb_publishable_I9N8lydmQ1h6NQD6JT-jDQ_PQkjsBAK';
  const DESK = 'adjrodriguez94@gmail.com';
  const PHONE = '917-573-4181';

  const fields = document.getElementById('carrier-fields');
  const done = document.getElementById('carrier-done');
  const doneCopy = document.getElementById('carrier-done-copy');
  const doneMail = document.getElementById('carrier-done-mail');
  const status = document.getElementById('carrier-status');
  const fallback = document.getElementById('carrier-fallback');
  const fallbackMail = document.getElementById('carrier-fallback-mail');
  const alwaysMail = document.getElementById('carrier-mail-always');
  const again = document.getElementById('carrier-again');
  const otherWrap = document.getElementById('otherWrap');
  const equipment = form.elements.equipment;
  const otherInput = form.elements.equipmentOther;
  const submitBtn = form.querySelector('[type="submit"]');

  const val = (name) => (form.elements[name] && form.elements[name].value || '').trim();

  function equipmentLabel() {
    const kind = val('equipment');
    const other = val('equipmentOther');
    if (kind === 'Other' && other) return 'Other — ' + other;
    return kind;
  }

  function intakeText() {
    const factor = val('factoring') || 'None given';
    return [
      'RigRoute Dispatch carrier intake',
      '',
      'Name: ' + (val('name') || '(not filled in)'),
      'Phone: ' + (val('phone') || '(not filled in)'),
      'Email: ' + (val('email') || '(not filled in)'),
      'MC/DOT: ' + (val('authority') || '(not filled in)'),
      'Equipment: ' + (equipmentLabel() || '(not filled in)'),
      'Home base: ' + (val('base') || '(not filled in)'),
      'Preferred lanes: ' + (val('lanes') || '(not filled in)'),
      'Factoring company: ' + factor,
      '',
      'Terms shown: 5% of linehaul only. No forced dispatch. No upfront fees. No lock-in contract. Carrier approves every load before booking.'
    ].join('\n');
  }

  function mailtoHref(text, name) {
    const who = name || val('name') || 'new carrier';
    return 'mailto:' + DESK
      + '?subject=' + encodeURIComponent('RigRoute Dispatch intake — ' + who)
      + '&body=' + encodeURIComponent(text);
  }

  function refreshMailLinks(text, name) {
    const href = mailtoHref(text || intakeText(), name);
    if (alwaysMail) alwaysMail.href = href;
    if (fallbackMail) fallbackMail.href = href;
    if (doneMail) doneMail.href = href;
  }

  function setStatus(message, bad) {
    if (!status) return;
    status.textContent = message || '';
    status.classList.toggle('bad', !!bad);
  }

  function showOther() {
    const on = equipment && equipment.value === 'Other';
    if (!otherWrap || !otherInput) return;
    otherWrap.hidden = !on;
    otherInput.required = !!on;
    if (!on) otherInput.value = '';
  }

  if (equipment) equipment.addEventListener('change', showOther);

  function digits(phone) {
    return (phone || '').replace(/\D/g, '');
  }

  function validate() {
    showOther();
    const name = val('name');
    const email = val('email');
    const phone = val('phone');
    const authority = val('authority');
    const base = val('base');
    const lanes = val('lanes');
    const kind = val('equipment');
    if (!name) return { ok: false, el: form.elements.name, message: 'Add the driver or owner name.' };
    if (digits(phone).length < 10) return { ok: false, el: form.elements.phone, message: 'Add a phone number we can call or text, including area code.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, el: form.elements.email, message: 'Add a real email so we can send rate cons.' };
    if (authority.length < 4 || !/\d/.test(authority)) return { ok: false, el: form.elements.authority, message: 'Add your MC or DOT number.' };
    if (!kind) return { ok: false, el: equipment, message: 'Choose the truck or equipment you run.' };
    if (kind === 'Other' && !val('equipmentOther')) return { ok: false, el: otherInput, message: 'Tell us what you run.' };
    if (base.length < 2) return { ok: false, el: form.elements.base, message: 'Add your home base or state.' };
    if (lanes.length < 2) return { ok: false, el: form.elements.lanes, message: 'Add the lanes you want to run.' };
    return { ok: true };
  }

  function showFallback(message) {
    refreshMailLinks();
    if (fallback) {
      fallback.hidden = false;
      fallback.scrollIntoView({ block: 'nearest' });
    }
    setStatus(message, true);
    const link = fallbackMail || alwaysMail;
    if (link) link.focus();
  }

  function showDone(snapshot, name, phone) {
    refreshMailLinks(snapshot, name);
    if (fields) fields.hidden = true;
    if (fallback) fallback.hidden = true;
    if (done) {
      done.hidden = false;
      done.scrollIntoView({ block: 'center' });
    }
    if (doneCopy) {
      doneCopy.textContent = 'RigRoute Dispatch has your truck and lanes. We will call or text ' + (phone || 'you') + '. You can also call ' + PHONE + ' now, or email a copy of this intake.';
    }
    const heading = done && done.querySelector('h3');
    if (heading) heading.focus();
    form.reset();
    showOther();
  }

  if (alwaysMail) {
    alwaysMail.addEventListener('pointerdown', function () { refreshMailLinks(); });
    alwaysMail.addEventListener('focus', function () { refreshMailLinks(); });
  }
  if (fallbackMail) {
    fallbackMail.addEventListener('pointerdown', function () { refreshMailLinks(); });
  }

  if (again) {
    again.addEventListener('click', function () {
      if (done) done.hidden = true;
      if (fields) fields.hidden = false;
      if (fallback) fallback.hidden = true;
      setStatus('');
      const first = form.elements.name;
      if (first) first.focus();
    });
  }

  const doneHeading = done && done.querySelector('h3');
  if (doneHeading) doneHeading.tabIndex = -1;

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (val('website')) {
      showDone(intakeText(), val('name'), val('phone'));
      return;
    }
    const check = validate();
    if (!check.ok) {
      setStatus(check.message, true);
      if (check.el) {
        check.el.focus();
        if (check.el.reportValidity) check.el.reportValidity();
      }
      return;
    }

    const snapshot = intakeText();
    const name = val('name');
    const phone = val('phone');
    const body = {
      name: name,
      email: val('email'),
      project: 'RigRoute Dispatch',
      message: snapshot
    };
    refreshMailLinks(snapshot, name);
    if (fallback) fallback.hidden = true;
    setStatus('Sending…');
    if (submitBtn) submitBtn.disabled = true;

    try {
      const response = await fetch(SB + '/rest/v1/portfolio_leads', {
        method: 'POST',
        headers: {
          apikey: KEY,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal'
        },
        body: JSON.stringify(body)
      });
      if (!response.ok) {
        const detail = await response.text().catch(function () { return ''; });
        if (response.status === 429 || /rate limited/i.test(detail)) {
          showFallback('We already have a note from this email in the last hour. Call ' + PHONE + ' and we will pick it up, or email this intake.');
        } else {
          showFallback('We could not save that from this browser. Email this intake or call ' + PHONE + '. Nothing you typed was cleared.');
        }
        return;
      }
      showDone(snapshot, name, phone);
    } catch (err) {
      showFallback('We could not save that from this browser. Email this intake or call ' + PHONE + '. Nothing you typed was cleared.');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  refreshMailLinks();
})();
