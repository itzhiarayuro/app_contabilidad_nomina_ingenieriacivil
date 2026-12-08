import { initializeApp, getApps } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { onRequest } from 'firebase-functions/v2/https'
import { handleApiRequest } from './_bundle/server/api-handler.mjs'

const app = getApps()[0] ?? initializeApp()
const db = getFirestore(app)

export const api = onRequest({ region: 'us-central1', cors: true, maxInstances: 10 }, async (req, res) => {
  try {
    const result = await handleApiRequest({
      db,
      method: req.method,
      path: req.path,
      headers: req.headers,
      body: req.body,
    })
    res.status(200).json(result)
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Solicitud rechazada' })
  }
})
