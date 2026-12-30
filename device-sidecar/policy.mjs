const SENSITIVE = /password|passcode|pin|one.?time|otp|verification|security code|recovery|seed phrase|credit card|cvv/i;

export function assertAndroidPackageId(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_.]{3,240}$/.test(value)) {
    throw Object.assign(new Error('A valid Android package id is required.'), { status: 400 });
  }
  return value;
}

export function validateDeviceAction(body, sessionId, lastNodes) {
  if (!body || typeof body !== 'object' || body.sessionId !== sessionId) {
    throw Object.assign(new Error('Session binding mismatch'), { status: 400 });
  }
  if (body.action === 'press' || body.action === 'fill') {
    if (typeof body.ref !== 'string' || !/^@e\\d{1,6}$/.test(body.ref)) {
      throw Object.assign(new Error('A current accessibility ref is required.'), { status: 400 });
    }
    const node = lastNodes.find(item => item.ref === body.ref);
    if (!node) throw Object.assign(new Error('Reference is stale; capture a new snapshot.'), { status: 409 });
    if (node.disabled) throw Object.assign(new Error('Disabled elements cannot be activated.'), { status: 403 });
    if (body.action === 'press') return { action: 'press', ref: body.ref };
    if (!/text|input|search|edit/i.test(node.role || '') || SENSITIVE.test((node.label || '') + ' ' + (node.role || ''))) {
      throw Object.assign(new Error('Only non-sensitive text fields may be filled.'), { status: 403 });
    }
    if (typeof body.text !== 'string' || body.text.length > 1000) {
      throw Object.assign(new Error('Text must be at most 1000 characters.'), { status: 400 });
    }
    return { action: 'fill', ref: body.ref, text: body.text };
  }
  if (body.action === 'back') return { action: 'back' };
  if (body.action === 'scroll' && (body.direction === 'up' || body.direction === 'down')) {
    return { action: 'scroll', direction: body.direction };
  }
  throw Object.assign(new Error('Operation is not allowlisted.'), { status: 400 });
}
