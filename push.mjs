/*
 * Web Push 发送器：只用 Node 自带的 crypto / fetch，没有第三方依赖。
 *
 *   node push.mjs keygen         → 生成 VAPID 密钥，输出 { publicKey, privateJwk }
 *   node push.mjs send '<json>'  → 发一条推送
 *       { "sub": { endpoint, keys: { p256dh, auth } }, "title": "...", "body": "...", "url": "/" }
 *
 * 协议：aes128gcm（RFC 8291）+ VAPID（RFC 8292）
 */
import crypto from 'node:crypto'

const b64u = buf => Buffer.from(buf).toString('base64url')
const unb64u = s => Buffer.from(s, 'base64url')

function hkdf(salt, ikm, info, length) {
  const prk = crypto.createHmac('sha256', salt).update(ikm).digest()
  const infoBuf = Buffer.from(info, 'utf8')
  let t = Buffer.alloc(0)
  const chunks = []
  let filled = 0
  for (let counter = 1; filled < length; counter++) {
    t = crypto.createHmac('sha256', prk)
      .update(Buffer.concat([t, infoBuf, Buffer.from([counter])]))
      .digest()
    chunks.push(t)
    filled += t.length
  }
  return Buffer.concat(chunks).subarray(0, length)
}

function keygen() {
  const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  const jwk = privateKey.export({ format: 'jwk' })
  const publicKey = Buffer.concat([Buffer.from([4]), unb64u(jwk.x), unb64u(jwk.y)])
  return {
    publicKey: b64u(publicKey),
    privateJwk: { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, d: jwk.d },
  }
}

function vapidAuth(endpoint, vapid) {
  const audience = new URL(endpoint).origin
  const header = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))
  const payload = b64u(JSON.stringify({
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: process.env.PUSH_SUB || 'mailto:youji@local',
  }))
  const key = crypto.createPrivateKey({ key: vapid.privateJwk, format: 'jwk' })
  const signature = crypto.sign('sha256', Buffer.from(`${header}.${payload}`), {
    key,
    dsaEncoding: 'ieee-p1363',
  })
  return `vapid t=${header}.${payload}.${b64u(signature)}, k=${vapid.publicKey}`
}

async function send({ sub, title, body, url, tag }) {
  const vapid = JSON.parse(process.env.VAPID_KEYS || '{}')
  if (!vapid.privateJwk || !vapid.publicKey) throw new Error('缺少 VAPID 密钥')

  const uaPublic = unb64u(sub.keys.p256dh)
  const authSecret = unb64u(sub.keys.auth)

  // 本次发送用的临时密钥对
  const asKeys = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  const asJwk = asKeys.publicKey.export({ format: 'jwk' })
  const asPublic = Buffer.concat([Buffer.from([4]), unb64u(asJwk.x), unb64u(asJwk.y)])

  const uaKey = crypto.createPublicKey({
    key: {
      kty: 'EC',
      crv: 'P-256',
      x: b64u(uaPublic.subarray(1, 33)),
      y: b64u(uaPublic.subarray(33, 65)),
    },
    format: 'jwk',
  })
  const ecdh = crypto.diffieHellman({ privateKey: asKeys.privateKey, publicKey: uaKey })

  // IKM = HKDF(auth_secret, ecdh_secret, "WebPush: info\0" || ua_public || as_public, 32)
  const prk = crypto.createHmac('sha256', authSecret).update(ecdh).digest()
  const infoBuf = Buffer.concat([Buffer.from('WebPush: info\0', 'utf8'), uaPublic, asPublic])
  let t = Buffer.alloc(0)
  const chunks = []
  let filled = 0
  for (let counter = 1; filled < 32; counter++) {
    t = crypto.createHmac('sha256', prk).update(Buffer.concat([t, infoBuf, Buffer.from([counter])])).digest()
    chunks.push(t)
    filled += t.length
  }
  const ikm = Buffer.concat(chunks).subarray(0, 32)

  const salt = crypto.randomBytes(16)
  const cek = hkdf(salt, ikm, 'Content-Encoding: aes128gcm\0', 16)
  const nonce = hkdf(salt, ikm, 'Content-Encoding: nonce\0', 12)

  const payload = Buffer.from(
    JSON.stringify({ title, body, url: url || '/', tag: tag || 'youji' }),
    'utf8',
  )
  const plaintext = Buffer.concat([payload, Buffer.from([2])])

  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce)
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()])

  const header = Buffer.alloc(16 + 4 + 1 + 65)
  salt.copy(header, 0)
  header.writeUInt32BE(4096, 16)
  header.writeUInt8(65, 20)
  asPublic.copy(header, 21)

  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      TTL: '86400',
      Urgency: 'high',
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      Authorization: vapidAuth(sub.endpoint, vapid),
    },
    body: Buffer.concat([header, encrypted]),
  })

  if (!res.ok) {
    const text = await res.text().catch(() => '')
    const err = new Error(`push failed ${res.status} ${text.slice(0, 200)}`)
    err.status = res.status
    throw err
  }
  return { ok: true, status: res.status }
}

const [cmd, arg] = process.argv.slice(2)

try {
  if (cmd === 'keygen') {
    process.stdout.write(JSON.stringify(keygen()))
  } else if (cmd === 'send') {
    process.stdout.write(JSON.stringify(await send(JSON.parse(arg))))
  } else {
    process.stderr.write('用法: node push.mjs keygen|send <json>\n')
    process.exit(2)
  }
} catch (e) {
  process.stderr.write(String((e && e.message) || e) + '\n')
  process.exit(1)
}