/**
 * Guardado en la nube (Supabase, proyecto "aquatech-presupuestos").
 * La clave es pública a propósito: la seguridad está en la base. Solo puede existir el usuario de Martín
 * (un trigger rechaza cualquier otro registro) y las políticas RLS dejan ver y editar únicamente lo propio.
 */
import { createClient, type Session } from '@supabase/supabase-js';
import config from './supabase.json' with { type: 'json' };
import { DEFAULT_ISSUER, defaultCatalog, normalizeUnit, type Budget, type CatalogItem, type Issuer } from './model';

export const supabase = createClient(config.url, config.publishableKey, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'aquatech.sesion' },
});

export type { Session };

/** Mensaje cuando la base no responde (p. ej. Supabase pausó el proyecto): no es la conexión del usuario. */
export const BASE_CAIDA = 'El servidor de presupuestos no responde (no es tu conexión). Avisale a Sebastián para que lo reactive; tus presupuestos no se pierden.';

/** ¿Responde Supabase? Distingue "sin internet" de "base pausada o caída". */
export async function baseDisponible(): Promise<boolean> {
  try {
    const res = await fetch(`${config.url}/auth/v1/health`, { headers: { apikey: config.publishableKey }, cache: 'no-store' });
    return res.ok;
  } catch {
    return false;
  }
}

/** Mensaje para un error de red: sin internet, o con internet pero la base caída. */
export async function motivoSinConexion(): Promise<string> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 'No hay conexión a internet. Revisá el wifi o los datos e intentá de nuevo.';
  return (await baseDisponible()) ? 'No se pudo conectar. Intentá de nuevo en un momento.' : BASE_CAIDA;
}

export async function signIn(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (!error) return null;
  if (error.status === 400) return 'El mail o la contraseña no son correctos.';
  return motivoSinConexion();
}

export const signOut = () => supabase.auth.signOut();

export async function changePassword(password: string) {
  const { error } = await supabase.auth.updateUser({ password });
  return error ? (error.code === 'same_password' ? 'Es la misma contraseña que ya tenías.' : 'No se pudo cambiar la contraseña.') : null;
}

export async function fetchAll(): Promise<{ budgets: Budget[]; issuer: Issuer; catalog: CatalogItem[] }> {
  const [budgets, issuer, catalog] = await Promise.all([
    supabase.from('presupuestos').select('data').order('updated_at', { ascending: false }),
    supabase.from('emisor').select('data').maybeSingle(),
    supabase.from('catalogo').select('data').maybeSingle(),
  ]);
  if (budgets.error) throw budgets.error;
  if (issuer.error) throw issuer.error;
  if (catalog.error) throw catalog.error;
  const items = (catalog.data?.data as { materials?: CatalogItem[] } | undefined)?.materials;
  return {
    budgets: budgets.data.map(row => row.data as Budget).filter(b => b && b.id && Array.isArray(b.lines)),
    issuer: { ...DEFAULT_ISSUER, ...(issuer.data?.data as Partial<Issuer> | undefined) },
    catalog: Array.isArray(items) ? items.filter(i => i && i.id).map(i => ({ ...i, unit: normalizeUnit(String(i.unit ?? '')) })) : defaultCatalog(),
  };
}

export async function saveBudgetsRemote(budgets: Budget[]) {
  if (!budgets.length) return;
  const { error } = await supabase.from('presupuestos').upsert(budgets.map(b => ({ id: b.id, data: b, updated_at: new Date(b.updatedAt).toISOString() })));
  if (error) throw error;
}

export async function deleteBudgetRemote(id: string) {
  const { error } = await supabase.from('presupuestos').delete().eq('id', id);
  if (error) throw error;
}

export async function saveIssuerRemote(issuer: Issuer) {
  const { error } = await supabase.from('emisor').upsert({ data: issuer, updated_at: new Date().toISOString() });
  if (error) throw error;
}

export async function saveCatalogRemote(materials: CatalogItem[]) {
  const { error } = await supabase.from('catalogo').upsert({ data: { materials }, updated_at: new Date().toISOString() });
  if (error) throw error;
}
