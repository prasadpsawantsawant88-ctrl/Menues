import { createClient } from '@supabase/supabase-js'

export function createCloudStore(env = process.env) {
  const url = env.SUPABASE_URL
  const key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY
  if (!url && !key) return null
  if (!url || !key) throw new Error('Both SUPABASE_URL and a server-only Supabase key are required')
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const restaurant = env.MENUES_RESTAURANT_ID || 'demo'
  let revision = -1
  return {
    async load() {
      const { data, error } = await client.from('menues_state').select('revision,snapshot').eq('restaurant_id', restaurant).maybeSingle()
      if (error) throw new Error('Cloud state read failed: ' + error.message)
      revision = data ? Number(data.revision) : -1
      return data?.snapshot ?? null
    },
    async save(snapshot) {
      const { data, error } = await client.rpc('menues_save_state', {
        p_restaurant_id: restaurant, p_expected_revision: revision, p_snapshot: snapshot
      })
      if (error) throw new Error('Cloud state write failed: ' + error.message)
      revision = Number(data)
    }
  }
}
