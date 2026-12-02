import type { User } from '@supabase/supabase-js';
import type { AuthUser } from '../types/trading';

export function toAuthUser(u: User): AuthUser {
  const meta = u.user_metadata as Record<string, unknown>;
  const roblox = typeof meta['roblox_username'] === 'string' ? meta['roblox_username'] : '';
  return {
    id: u.id,
    email: u.email ?? '',
    robloxUsername: roblox || (u.email ?? 'jogador').split('@')[0] || 'jogador',
    createdAt: new Date(u.created_at).getTime(),
  } as AuthUser;
}
