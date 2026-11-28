const { getEnv } = require('./_push-helper');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Alleen GET toegestaan.' });
  }
  const { vapidPublicKey, vapidPrivateKey } = getEnv();
  return res.status(200).json({
    configured: Boolean(vapidPublicKey && vapidPrivateKey),
    publicKey: vapidPublicKey || ''
  });
};
