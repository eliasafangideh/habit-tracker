// Accountability partners: invite codes, requests, and partner lists.
// All the rules (who can accept, read-only access, expiry) are enforced in
// the database (supabase/phase4_partners.sql). The app just calls it.
import { currentUserId, supabase } from './supabase';

export type Partnership = {
  id: string;
  requesterId: string; // made the code
  addresseeId: string | null; // entered the code
  code: string;
  status: 'pending' | 'accepted';
  expiresAt: string;
};

// One row as the Partners screen needs it, from MY point of view.
export type PartnerItem = Partnership & {
  kind: 'partner' | 'incoming' | 'outgoing' | 'code';
  otherId: string | null; // the other person's user id
  otherName: string; // their display name (or a placeholder)
};

type Row = {
  id: string;
  requester_id: string;
  addressee_id: string | null;
  code: string;
  status: 'pending' | 'accepted';
  expires_at: string;
};

function fromRow(r: Row): Partnership {
  return { id: r.id, requesterId: r.requester_id, addresseeId: r.addressee_id, code: r.code, status: r.status, expiresAt: r.expires_at };
}

// ---- Your display name (what partners see) ----
export const DISPLAY_NAME_MAX = 30;

export async function getMyName(): Promise<string | null> {
  const { data, error } = await supabase.from('profiles').select('display_name').eq('user_id', await currentUserId()).maybeSingle();
  if (error) throw error;
  return data?.display_name ?? null;
}

export async function setMyName(name: string): Promise<void> {
  const clean = name.trim();
  if (clean.length < 1 || clean.length > DISPLAY_NAME_MAX) throw new Error(`Use 1 to ${DISPLAY_NAME_MAX} characters.`);
  // "upsert" = insert my profile, or update it if it already exists.
  const { error } = await supabase.from('profiles').upsert({ user_id: await currentUserId(), display_name: clean, updated_at: new Date().toISOString() });
  if (error) throw error;
}

// ---- Partnerships ----
export async function loadPartnerItems(): Promise<PartnerItem[]> {
  const me = await currentUserId();
  const { data, error } = await supabase
    .from('partnerships')
    .select('id, requester_id, addressee_id, code, status, expires_at')
    .order('created_at');
  if (error) throw error;
  const rows = (data as Row[]).map(fromRow);

  // Names of everyone I'm linked with (the database only shows names of accepted partners).
  const otherIds = rows.map((p) => (p.requesterId === me ? p.addresseeId : p.requesterId)).filter((x): x is string => !!x);
  const names = new Map<string, string>();
  if (otherIds.length > 0) {
    const { data: profiles } = await supabase.from('profiles').select('user_id, display_name').in('user_id', otherIds);
    for (const p of profiles ?? []) names.set(p.user_id, p.display_name);
  }

  return rows
    .filter((p) => p.addresseeId !== null || new Date(p.expiresAt) > new Date()) // hide expired codes
    .map((p) => {
      const otherId = p.requesterId === me ? p.addresseeId : p.requesterId;
      const kind: PartnerItem['kind'] =
        p.status === 'accepted' ? 'partner' : p.addresseeId === null ? 'code' : p.requesterId === me ? 'incoming' : 'outgoing';
      const otherName = (otherId && names.get(otherId)) ?? (kind === 'incoming' ? 'Someone with your code' : 'Your partner');
      return { ...p, kind, otherId, otherName };
    });
}

// RPC = "remote procedure call": run a database function by name.
export async function createInvite(): Promise<Partnership> {
  const { data, error } = await supabase.rpc('create_invite');
  if (error) throw error;
  return fromRow(data as Row);
}

export async function claimInvite(code: string): Promise<void> {
  const { error } = await supabase.rpc('claim_invite', { invite_code: code.trim().toUpperCase() });
  if (error) throw error;
}

export async function respondInvite(id: string, accept: boolean): Promise<void> {
  const { error } = await supabase.rpc('respond_invite', { partnership_id: id, accept });
  if (error) throw error;
}

// Ends a partnership, cancels your code, or withdraws your request.
export async function removePartnership(id: string): Promise<void> {
  const { error } = await supabase.from('partnerships').delete().eq('id', id);
  if (error) throw error;
}
