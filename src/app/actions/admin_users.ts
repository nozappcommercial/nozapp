"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export interface DashboardUser {
    id: string;
    display_name: string | null;
    email: string | null;
    role: 'base' | 'redattore' | 'analista' | 'admin';
    birth_date: string | null;
    country: string | null;
    gender: string | null;
    onboarding_complete: boolean;
    created_at: string;
}

/**
 * Fetch all users with their auth email (requires admin client or service role)
 */
export async function getDashboardUsers(): Promise<DashboardUser[]> {
    const supabase = await createClient();
    const { data: { user: adminUser } } = await supabase.auth.getUser();
    
    // Safety check: only admins can fetch this
    const { data: adminCheck } = await supabase
        .from('users')
        .select('role')
        .eq('id', adminUser?.id)
        .single();

    if (adminCheck?.role !== 'admin') throw new Error("Unauthorized");

    const adminSupabase = createAdminClient();
    
    // We fetch from public.users and then join with auth.users for emails
    // Note: In Supabase, merging auth.users and public.users on a large scale
    // is often done via a view or by fetching auth.users if using Service Role.
    
    const { data: publicUsers, error: publicError } = await adminSupabase
        .from('users')
        .select('id, display_name, role, birth_date, country, gender, onboarding_complete, created_at')
        .order('created_at', { ascending: false });

    if (publicError) throw publicError;

    // Fetch auth emails (using admin client to access auth schema)
    const { data: authData, error: authError } = await adminSupabase.auth.admin.listUsers();
    
    if (authError) {
        console.warn("[Admin] Could not fetch auth emails:", authError.message);
    }

    const authUsers = authData?.users || [];
    const authMap = new Map(authUsers.map(u => [u.id, u.email]) || []);

    return publicUsers.map(u => ({
        id: u.id,
        display_name: u.display_name,
        email: authMap.get(u.id) || 'N/A',
        role: u.role || 'base',
        birth_date: u.birth_date,
        country: u.country,
        gender: u.gender,
        onboarding_complete: u.onboarding_complete || false,
        created_at: u.created_at
    })) as DashboardUser[];
}

import { verifyAdminOTP } from './admin_auth';

type Role = 'base' | 'redattore' | 'analista' | 'admin';

/**
 * Impedisce di lasciare la piattaforma senza amministratori:
 * errore se `targetUserId` è admin ed è l'unico rimasto.
 */
async function assertNotLastAdmin(adminSupabase: ReturnType<typeof createAdminClient>, targetUserId: string, action: string) {
    const { data: target, error: targetError } = await adminSupabase
        .from('users')
        .select('role')
        .eq('id', targetUserId)
        .single();
    if (targetError) throw new Error("Utente non trovato");
    if (target?.role !== 'admin') return;

    const { count, error } = await adminSupabase
        .from('users')
        .select('*', { count: 'exact', head: true })
        .eq('role', 'admin');
    if (error) throw new Error("Impossibile verificare il numero di amministratori");
    if ((count || 0) <= 1) {
        throw new Error(`Impossibile ${action} l'ultimo amministratore: assegna prima il ruolo a un altro utente.`);
    }
}

/**
 * Update user role (with OTP validation)
 */
export async function updateUserRole(userId: string, newRole: Role, otpCode: string): Promise<void> {
    const ROLES: Role[] = ['base', 'redattore', 'analista', 'admin'];
    if (!ROLES.includes(newRole)) throw new Error("Ruolo non valido");

    const supabase = await createClient();
    const { data: { user: adminUser } } = await supabase.auth.getUser();

    // Safety check: only admins can update roles
    const { data: adminCheck } = await supabase
        .from('users')
        .select('role')
        .eq('id', adminUser?.id)
        .single();
    if (adminCheck?.role !== 'admin') throw new Error("Unauthorized");

    // Verify OTP first
    const verification = await verifyAdminOTP(otpCode);
    if (!verification.success) {
        throw new Error(verification.error || "Codice amministratore non valido");
    }

    const adminSupabase = createAdminClient();

    // Declassamento di un admin: mai l'ultimo
    if (newRole !== 'admin') {
        await assertNotLastAdmin(adminSupabase, userId, 'declassare');
    }

    const { error } = await adminSupabase
        .from('users')
        .update({ role: newRole })
        .eq('id', userId);

    if (error) throw error;
}


/**
 * Delete a user from both auth and public schema (with OTP validation, like role changes)
 */
export async function deleteUser(userId: string, otpCode: string): Promise<void> {
    const supabase = await createClient();
    const { data: { user: adminUser } } = await supabase.auth.getUser();
    
    // Safety check: only admins can delete
    const { data: adminCheck } = await supabase
        .from('users')
        .select('role')
        .eq('id', adminUser?.id)
        .single();
    if (adminCheck?.role !== 'admin') throw new Error("Unauthorized");

    // Niente auto-eliminazione dal pannello
    if (adminUser && userId === adminUser.id) {
        throw new Error("Non puoi eliminare il tuo stesso account dal pannello.");
    }

    // Verifica OTP, come per il cambio ruolo
    const verification = await verifyAdminOTP(otpCode);
    if (!verification.success) {
        throw new Error(verification.error || "Codice amministratore non valido");
    }

    const adminSupabase = createAdminClient();

    // Mai eliminare l'ultimo amministratore
    await assertNotLastAdmin(adminSupabase, userId, 'eliminare');
    
    // 1. Delete from auth.users
    const { error: authError } = await adminSupabase.auth.admin.deleteUser(userId);
    if (authError) throw authError;

    // 2. Explicitly remove from public.users
    const { error: publicError } = await adminSupabase
        .from('users')
        .delete()
        .eq('id', userId);
    if (publicError) throw publicError;
}
