const slugPattern = /^[a-z0-9-]{2,40}$/
const hexColorPattern = /^#[0-9a-f]{6}$/i
const httpsUrlPattern = /^https:\/\/[^\s<>"']{4,500}$/i
const dataImagePattern = /^data:image\/(png|jpeg|webp|svg\+xml);base64,[a-z0-9+/=]+$/i
const domainPattern = /^[a-z0-9.-]{3,120}$/i

export function validateBrandValue(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Configuración de marca inválida')
  }
  if (typeof value.name !== 'string' || !value.name.trim() || value.name.length > 120) {
    throw new Error('Nombre de marca obligatorio')
  }
  for (const key of ['primary', 'accent']) {
    if (value[key] && !hexColorPattern.test(value[key])) {
      throw new Error('Color inválido')
    }
  }
  if (value.logoUrl) {
    const url = String(value.logoUrl).trim()
    if (url.length > 200000 || (!httpsUrlPattern.test(url) && !dataImagePattern.test(url))) {
      throw new Error('URL o imagen de logo inválida (usa https:// o data:image/* ≤ 200 KB)')
    }
  }
  if (value.customDomain && !domainPattern.test(String(value.customDomain).trim())) {
    throw new Error('Dominio personalizado inválido')
  }
}

export async function resolvePublicBrand({ db, empresa, domain }) {
  const cleanSlug = String(empresa ?? '').trim().toLowerCase()
  if (slugPattern.test(cleanSlug)) {
    const snap = await db.doc(`tenants/${cleanSlug}/settings/brand`).get()
    if (snap.exists) {
      return { companyId: cleanSlug, brand: snap.data().value ?? null }
    }
    const tenantSnap = await db.doc(`tenants/${cleanSlug}`).get()
    if (tenantSnap.exists) {
      return { companyId: cleanSlug, brand: { name: tenantSnap.data().name ?? cleanSlug } }
    }
    return { companyId: cleanSlug, brand: null }
  }

  const cleanDomain = String(domain ?? '').trim().toLowerCase()
  if (cleanDomain && cleanDomain !== 'localhost' && cleanDomain !== '127.0.0.1') {
    const tenantRefs = await db.collection('tenants').listDocuments()
    for (const ref of tenantRefs) {
      const snap = await ref.collection('settings').doc('brand').get()
      if (snap.exists && String(snap.data().value?.customDomain ?? '').trim().toLowerCase() === cleanDomain) {
        return { companyId: ref.id, brand: snap.data().value }
      }
    }
  }

  return { companyId: null, brand: null }
}
