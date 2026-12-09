import { useCallback, useEffect, useState } from 'react'

type TenantRow = {
  id: string
  name: string
  slug: string
  status: string
  notes?: string
  hasMetadata?: boolean
  memberCount?: number
}

type MigrationPreview = {
  sourceCompanyId: string
  targetCompanyId: string
  targetExists: boolean
  totalDocs: number
  totalCollisions?: number
  canProceedWithoutOverwrite: boolean
  collections: { area: string; sourceCount: number; targetCount: number; collisions: number }[]
}

type Props = {
  activeCompanyId: string
  platform: (command: string, payload: Record<string, unknown>) => Promise<unknown>
  onSwitchCompany?: (companyId: string) => Promise<void>
}

export default function TenantAdmin({ activeCompanyId, platform, onSwitchCompany }: Props) {
  const [tenants, setTenants] = useState<TenantRow[]>([])
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  const [newId, setNewId] = useState('')
  const [newName, setNewName] = useState('')
  const [newNotes, setNewNotes] = useState('')

  const [editing, setEditing] = useState<TenantRow | null>(null)
  const [editName, setEditName] = useState('')
  const [editSlug, setEditSlug] = useState('')
  const [editStatus, setEditStatus] = useState('active')
  const [editNotes, setEditNotes] = useState('')
  const [syncBrandName, setSyncBrandName] = useState(true)

  const [sourceCompanyId, setSourceCompanyId] = useState('alpha')
  const [targetCompanyId, setTargetCompanyId] = useState('')
  const [targetName, setTargetName] = useState('')
  const [mode, setMode] = useState<'copy' | 'move'>('copy')
  const [conflictStrategy, setConflictStrategy] = useState<'fail' | 'skip' | 'overwrite'>('fail')
  const [migrationReason, setMigrationReason] = useState('')
  const [preview, setPreview] = useState<MigrationPreview | null>(null)

  const [deleting, setDeleting] = useState<TenantRow | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState('')
  const [deleteReason, setDeleteReason] = useState('')

  const loadTenants = useCallback(async () => {
    try {
      const res = (await platform('listTenants', { eventId: crypto.randomUUID() })) as { tenants?: TenantRow[] }
      const list = res.tenants ?? []
      setTenants(list)
      if (list.length && !list.some(t => t.id === sourceCompanyId)) {
        setSourceCompanyId(list[0].id)
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'No fue posible consultar las empresas.')
    }
  }, [platform, sourceCompanyId])

  useEffect(() => {
    void loadTenants()
  }, [loadTenants])

  const suggestId = (label: string) =>
    label
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40)

  return (
    <div className="tenant-admin">
      <div className="context-note">
        <strong>Administración global de empresas (SaaS)</strong>
        <p>
          Módulo exclusivo de Superadministrador de plataforma. Permite crear, editar, renombrar y eliminar empresas (tenants), además de migrar los datos de <code>alpha</code> de forma segura.
        </p>
      </div>

      {status && (
        <p className="alert" role="status">
          {status}
        </p>
      )}

      <section className="surface">
        <div className="toolbar">
          <h2>Empresas registradas ({tenants.length})</h2>
          <button type="button" disabled={busy} onClick={() => void loadTenants()}>
            Actualizar lista
          </button>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Nombre visible</th>
                <th>Slug</th>
                <th>Estado</th>
                <th>Miembros</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {tenants.map(row => (
                <tr key={row.id}>
                  <td>
                    <code>{row.id}</code>
                    {row.hasMetadata === false && <small> (sin metadatos)</small>}
                  </td>
                  <td>{row.name}</td>
                  <td>{row.slug}</td>
                  <td>{row.status}</td>
                  <td>{row.memberCount ?? 0}</td>
                  <td>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {onSwitchCompany && row.id !== activeCompanyId && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true)
                            try {
                              await onSwitchCompany(row.id)
                            } catch (error) {
                              setStatus(error instanceof Error ? error.message : 'No fue posible cambiar de empresa.')
                            } finally {
                              setBusy(false)
                            }
                          }}
                        >
                          Entrar a {row.id}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setEditing(row)
                          setEditName(row.name)
                          setEditSlug(row.slug)
                          setEditStatus(row.status || 'active')
                          setEditNotes(row.notes ?? '')
                        }}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        disabled={busy || row.id === activeCompanyId}
                        title={row.id === activeCompanyId ? 'No puedes eliminar la empresa de tu sesión activa' : undefined}
                        onClick={() => {
                          setDeleting(row)
                          setConfirmDeleteId('')
                          setDeleteReason('')
                        }}
                      >
                        Eliminar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {editing && (
        <section className="surface">
          <h3>Editar / renombrar empresa: {editing.id}</h3>
          <form
            className="form-grid"
            onSubmit={async event => {
              event.preventDefault()
              setBusy(true)
              try {
                await platform('updateTenant', {
                  eventId: crypto.randomUUID(),
                  companyId: editing.id,
                  name: editName,
                  slug: editSlug,
                  status: editStatus,
                  notes: editNotes,
                  syncBrandName,
                })
                setStatus(`Empresa ${editing.id} actualizada.`)
                setEditing(null)
                await loadTenants()
              } catch (error) {
                setStatus(error instanceof Error ? error.message : 'No fue posible actualizar la empresa.')
              } finally {
                setBusy(false)
              }
            }}
          >
            <label>
              Nombre visible
              <input required value={editName} onChange={e => setEditName(e.target.value)} />
            </label>
            <label>
              Slug
              <input required pattern="^[a-z0-9-]{2,40}$" value={editSlug} onChange={e => setEditSlug(e.target.value)} />
            </label>
            <label>
              Estado
              <select value={editStatus} onChange={e => setEditStatus(e.target.value)}>
                <option value="active">Activa</option>
                <option value="archived">Archivada</option>
              </select>
            </label>
            <label>
              Notas
              <input value={editNotes} onChange={e => setEditNotes(e.target.value)} />
            </label>
            <label className="check-label wide">
              <input type="checkbox" checked={syncBrandName} onChange={e => setSyncBrandName(e.target.checked)} />
              Sincronizar también el nombre de marca (settings/brand)
            </label>
            <button type="submit" disabled={busy}>
              Guardar cambios
            </button>
            <button type="button" onClick={() => setEditing(null)}>
              Cancelar
            </button>
          </form>
        </section>
      )}

      {deleting && (
        <section className="surface">
          <h3>Eliminar empresa: {deleting.id}</h3>
          <p className="alert">
            Acción irreversible: eliminará todos los documentos y subcolecciones de <code>{deleting.id}</code>.
          </p>
          <form
            className="form-grid"
            onSubmit={async event => {
              event.preventDefault()
              setBusy(true)
              try {
                await platform('deleteTenant', {
                  eventId: crypto.randomUUID(),
                  companyId: deleting.id,
                  activeCompanyId,
                  confirmCompanyId: confirmDeleteId,
                  reason: deleteReason,
                })
                setStatus(`Empresa ${deleting.id} eliminada.`)
                setDeleting(null)
                await loadTenants()
              } catch (error) {
                setStatus(error instanceof Error ? error.message : 'No fue posible eliminar la empresa.')
              } finally {
                setBusy(false)
              }
            }}
          >
            <label>
              Escribe exactamente «{deleting.id}» para confirmar
              <input required value={confirmDeleteId} onChange={e => setConfirmDeleteId(e.target.value)} />
            </label>
            <label>
              Motivo de eliminación
              <input required value={deleteReason} onChange={e => setDeleteReason(e.target.value)} />
            </label>
            <button type="submit" disabled={busy || confirmDeleteId !== deleting.id}>
              Confirmar eliminación
            </button>
            <button type="button" onClick={() => setDeleting(null)}>
              Cancelar
            </button>
          </form>
        </section>
      )}

      <section className="surface">
        <h3>Crear nueva empresa (tenant)</h3>
        <form
          className="form-grid"
          onSubmit={async event => {
            event.preventDefault()
            setBusy(true)
            try {
              await platform('createTenant', {
                eventId: crypto.randomUUID(),
                companyId: newId,
                name: newName,
                slug: newId,
                notes: newNotes,
              })
              setStatus(`Empresa ${newId} creada correctamente.`)
              setNewId('')
              setNewName('')
              setNewNotes('')
              await loadTenants()
            } catch (error) {
              setStatus(error instanceof Error ? error.message : 'No fue posible crear la empresa.')
            } finally {
              setBusy(false)
            }
          }}
        >
          <label>
            Nombre visible
            <input
              required
              value={newName}
              onChange={e => {
                const value = e.target.value
                setNewName(value)
                if (!newId) setNewId(suggestId(value))
              }}
              placeholder="Ej. Constructora Norte SAS"
            />
          </label>
          <label>
            ID de empresa (slug)
            <input
              required
              pattern="^[a-z0-9-]{2,40}$"
              value={newId}
              onChange={e => setNewId(e.target.value.toLowerCase())}
              placeholder="constructora-norte"
            />
          </label>
          <label className="wide">
            Notas internas (opcional)
            <input value={newNotes} onChange={e => setNewNotes(e.target.value)} />
          </label>
          <button type="submit" disabled={busy}>
            Crear empresa
          </button>
        </form>
      </section>

      <section className="surface">
        <h3>Migrar o mover datos (ej. desde alpha)</h3>
        <p>Previsualiza primero los conteos por colección y posibles colisiones antes de copiar o mover documentos.</p>
        <div className="form-grid">
          <label>
            Empresa origen
            <select
              value={sourceCompanyId}
              onChange={e => {
                setSourceCompanyId(e.target.value)
                setPreview(null)
              }}
            >
              {tenants.map(t => (
                <option key={t.id} value={t.id}>
                  {t.id} · {t.name}
                </option>
              ))}
              {!tenants.some(t => t.id === 'alpha') && <option value="alpha">alpha</option>}
            </select>
          </label>
          <label>
            Empresa destino
            <input
              required
              pattern="^[a-z0-9-]{2,40}$"
              value={targetCompanyId}
              onChange={e => {
                setTargetCompanyId(e.target.value.toLowerCase())
                setPreview(null)
              }}
              placeholder="ID nueva o existente"
            />
          </label>
          <label>
            Nombre visible destino (si es nueva)
            <input value={targetName} onChange={e => setTargetName(e.target.value)} placeholder="Opcional" />
          </label>
          <label>
            Modo de migración
            <select value={mode} onChange={e => setMode(e.target.value as 'copy' | 'move')}>
              <option value="copy">Copiar (conservar origen intacto)</option>
              <option value="move">Mover (verificar y limpiar origen)</option>
            </select>
          </label>
          <label>
            Si existen IDs repetidos en destino
            <select value={conflictStrategy} onChange={e => setConflictStrategy(e.target.value as 'fail' | 'skip' | 'overwrite')}>
              <option value="fail">Detener y advertir</option>
              <option value="skip">Omitir existentes en destino</option>
              <option value="overwrite">Sobrescribir destino</option>
            </select>
          </label>
          <label>
            Motivo de migración
            <input value={migrationReason} onChange={e => setMigrationReason(e.target.value)} placeholder="Ej. Separación de cliente piloto" />
          </label>
          <button
            type="button"
            disabled={busy || !sourceCompanyId || !targetCompanyId}
            onClick={async () => {
              setBusy(true)
              try {
                const res = (await platform('previewTenantMigration', {
                  eventId: crypto.randomUUID(),
                  sourceCompanyId,
                  targetCompanyId,
                })) as MigrationPreview
                setPreview(res)
              } catch (error) {
                setStatus(error instanceof Error ? error.message : 'No fue posible previsualizar la migración.')
              } finally {
                setBusy(false)
              }
            }}
          >
            Previsualizar migración
          </button>
          <button
            type="button"
            className="primary-action"
            disabled={busy || !preview || !migrationReason.trim()}
            onClick={async () => {
              setBusy(true)
              try {
                const res = (await platform('migrateTenant', {
                  eventId: crypto.randomUUID(),
                  sourceCompanyId,
                  targetCompanyId,
                  targetName: targetName || undefined,
                  mode,
                  conflictStrategy,
                  reason: migrationReason,
                })) as { migratedCount: number; nextCompanyId?: string }
                setStatus(`Migración completada (${res.migratedCount} documentos procesados hacia ${targetCompanyId}).`)
                setPreview(null)
                await loadTenants()
                if (mode === 'move' && res.nextCompanyId && res.nextCompanyId !== activeCompanyId && onSwitchCompany) {
                  await onSwitchCompany(res.nextCompanyId)
                }
              } catch (error) {
                setStatus(error instanceof Error ? error.message : 'No fue posible ejecutar la migración.')
              } finally {
                setBusy(false)
              }
            }}
          >
            Ejecutar migración segura
          </button>
        </div>

        {preview && (
          <div style={{ marginTop: '16px' }}>
            <p>
              Resumen: <strong>{preview.totalDocs} documentos</strong> en <code>{preview.sourceCompanyId}</code> →{' '}
              <code>{preview.targetCompanyId}</code> ({preview.targetExists ? 'destino existente' : 'empresa nueva'}). Colisiones:{' '}
              <strong>{preview.totalCollisions ?? 0}</strong>.
            </p>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Colección</th>
                    <th>Origen</th>
                    <th>Destino</th>
                    <th>Colisiones</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.collections.map(c => (
                    <tr key={c.area}>
                      <td>{c.area}</td>
                      <td>{c.sourceCount}</td>
                      <td>{c.targetCount}</td>
                      <td>{c.collisions}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
