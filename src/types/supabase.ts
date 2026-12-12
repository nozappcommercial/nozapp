export type Json =
    | string
    | number
    | boolean
    | null
    | { [key: string]: Json | undefined }
    | Json[]

export interface Database {
    public: {
        Tables: {
            films: {
                // Schema da 20260304000001_dataset_schema.sql + onboarding + 20261126000100
                Row: {
                    id: number
                    title: string
                    year: number | null
                    tagline: string | null
                    description: string | null
                    minute: number | null
                    rating: number | null
                    director: string | null
                    poster_url: string | null
                    streaming_providers: Json | null
                    is_onboarding_probe: boolean | null
                    onboarding_group: number | null
                    color_primary: string | null
                    color_accent: string | null
                    mood: string | null
                    created_at: string
                }
                Insert: {
                    id: number
                    title: string
                    year?: number | null
                    tagline?: string | null
                    description?: string | null
                    minute?: number | null
                    rating?: number | null
                    director?: string | null
                    poster_url?: string | null
                    streaming_providers?: Json | null
                    is_onboarding_probe?: boolean | null
                    onboarding_group?: number | null
                    color_primary?: string | null
                    color_accent?: string | null
                    mood?: string | null
                    created_at?: string
                }
                Update: {
                    id?: number
                    title?: string
                    year?: number | null
                    tagline?: string | null
                    description?: string | null
                    minute?: number | null
                    rating?: number | null
                    director?: string | null
                    poster_url?: string | null
                    streaming_providers?: Json | null
                    is_onboarding_probe?: boolean | null
                    onboarding_group?: number | null
                    color_primary?: string | null
                    color_accent?: string | null
                    mood?: string | null
                    created_at?: string
                }
            }
            editorial_edges: {
                Row: {
                    id: string
                    from_film_id: number
                    to_film_id: number
                    type: 'thematic' | 'stylistic' | 'contrast'
                    label: string | null
                    weight: number
                    created_at: string
                }
                Insert: {
                    id?: string
                    from_film_id: number
                    to_film_id: number
                    type: 'thematic' | 'stylistic' | 'contrast'
                    label?: string | null
                    weight?: number
                    created_at?: string
                }
                Update: {
                    id?: string
                    from_film_id?: number
                    to_film_id?: number
                    type?: 'thematic' | 'stylistic' | 'contrast'
                    label?: string | null
                    weight?: number
                    created_at?: string
                }
            }
            articles: {
                Row: {
                    id: string
                    title: string
                    slug: string
                    content: string
                    excerpt: string | null
                    cover_image: string | null
                    author_id: string | null
                    status: 'draft' | 'published'
                    published_at: string | null
                    expires_at: string | null
                    created_at: string
                    updated_at: string
                }
                Insert: {
                    id?: string
                    title: string
                    slug: string
                    content: string
                    excerpt?: string | null
                    cover_image?: string | null
                    author_id?: string | null
                    status?: 'draft' | 'published'
                    published_at?: string | null
                    expires_at?: string | null
                    created_at?: string
                    updated_at?: string
                }
                Update: {
                    id?: string
                    title?: string
                    slug?: string
                    content?: string
                    excerpt?: string | null
                    cover_image?: string | null
                    author_id?: string | null
                    status?: 'draft' | 'published'
                    published_at?: string | null
                    expires_at?: string | null
                    created_at?: string
                    updated_at?: string
                }
            }
            users: {
                Row: {
                    id: string
                    display_name: string | null
                    onboarding_complete: boolean
                    admin_verified_at: string | null
                    created_at: string
                    role: 'base' | 'redattore' | 'analista' | 'admin'
                    streaming_subscriptions: string[] | null
                    birth_date: string | null
                    country: string | null
                    gender: string | null
                }
                Insert: {
                    id: string
                    display_name?: string | null
                    onboarding_complete?: boolean
                    admin_verified_at?: string | null
                    created_at?: string
                    role?: 'base' | 'redattore' | 'analista' | 'admin'
                    streaming_subscriptions?: string[] | null
                    birth_date?: string | null
                    country?: string | null
                    gender?: string | null
                }
                Update: {
                    id?: string
                    display_name?: string | null
                    onboarding_complete?: boolean
                    admin_verified_at?: string | null
                    created_at?: string
                    role?: 'base' | 'redattore' | 'analista' | 'admin'
                    streaming_subscriptions?: string[] | null
                    birth_date?: string | null
                    country?: string | null
                    gender?: string | null
                }
            }
            security_logs: {
                Row: {
                    id: string
                    event_type: string
                    level: 'info' | 'warn' | 'error' | 'critical'
                    ip_address: string | null
                    user_id: string | null
                    path: string | null
                    user_agent: string | null
                    metadata: Json
                    created_at: string
                }
                Insert: {
                    id?: string
                    event_type: string
                    level?: 'info' | 'warn' | 'error' | 'critical'
                    ip_address?: string | null
                    user_id?: string | null
                    path?: string | null
                    user_agent?: string | null
                    metadata?: Json
                    created_at?: string
                }
                Update: {
                    id?: string
                    event_type?: string
                    level?: 'info' | 'warn' | 'error' | 'critical'
                    ip_address?: string | null
                    user_id?: string | null
                    path?: string | null
                    user_agent?: string | null
                    metadata?: Json
                    created_at?: string
                }
            }
            cinema_movies: {
                Row: {
                    id: string
                    title: string
                    director: string
                    year: number
                    poster_url: string | null
                    themes: string[]
                    expires_at: string
                    tmdb_id: number | null
                    created_at: string
                    updated_at: string
                }
                Insert: {
                    id?: string
                    title: string
                    director: string
                    year: number
                    poster_url?: string | null
                    themes?: string[]
                    expires_at: string
                    tmdb_id?: number | null
                    created_at?: string
                    updated_at?: string
                }
                Update: {
                    id?: string
                    title?: string
                    director?: string
                    year?: number
                    poster_url?: string | null
                    themes?: string[]
                    expires_at?: string
                    tmdb_id?: number | null
                    created_at?: string
                    updated_at?: string
                }
            }
            cinemas: {
                // Da 20261202000000_cinemas.sql
                Row: {
                    id: string
                    name: string
                    lat: number
                    lng: number
                    address: string | null
                    city: string | null
                    province: string | null
                    postcode: string | null
                    website: string | null
                    screens: number | null
                    source: string
                    provider_ids: Json
                    active: boolean
                    last_seen_at: string
                    created_at: string
                    updated_at: string
                }
                Insert: {
                    id: string
                    name: string
                    lat: number
                    lng: number
                    address?: string | null
                    city?: string | null
                    province?: string | null
                    postcode?: string | null
                    website?: string | null
                    screens?: number | null
                    source?: string
                    provider_ids?: Json
                    active?: boolean
                    last_seen_at?: string
                    created_at?: string
                    updated_at?: string
                }
                Update: {
                    id?: string
                    name?: string
                    lat?: number
                    lng?: number
                    address?: string | null
                    city?: string | null
                    province?: string | null
                    postcode?: string | null
                    website?: string | null
                    screens?: number | null
                    source?: string
                    provider_ids?: Json
                    active?: boolean
                    last_seen_at?: string
                    created_at?: string
                    updated_at?: string
                }
            }
            edge_proposals: {
                // 20261205000000_edge_proposals.sql: collegamenti automatici da approvare
                Row: {
                    id: string
                    from_film_id: number
                    to_film_id: number
                    type: 'thematic' | 'stylistic' | 'contrast'
                    weight: number
                    label: string | null
                    similarity: number | null
                    status: 'pending' | 'approved' | 'rejected'
                    created_at: string
                    reviewed_at: string | null
                    reviewed_by: string | null
                }
                Insert: {
                    id?: string
                    from_film_id: number
                    to_film_id: number
                    type: 'thematic' | 'stylistic' | 'contrast'
                    weight?: number
                    label?: string | null
                    similarity?: number | null
                    status?: 'pending' | 'approved' | 'rejected'
                    created_at?: string
                    reviewed_at?: string | null
                    reviewed_by?: string | null
                }
                Update: {
                    status?: 'pending' | 'approved' | 'rejected'
                    label?: string | null
                    reviewed_at?: string | null
                    reviewed_by?: string | null
                }
            }
            article_films: {
                // 20261205000100_article_films.sql: film citati in un articolo
                Row: {
                    article_id: string
                    film_id: number
                    position: number
                    created_at: string
                }
                Insert: {
                    article_id: string
                    film_id: number
                    position?: number
                    created_at?: string
                }
                Update: {
                    position?: number
                }
            }
            theme_translations: {
                // 20261204000000_theme_translations.sql: tema originale (film_themes.theme) → italiano
                Row: {
                    theme: string
                    theme_it: string
                    updated_at: string
                }
                Insert: {
                    theme: string
                    theme_it: string
                    updated_at?: string
                }
                Update: {
                    theme?: string
                    theme_it?: string
                    updated_at?: string
                }
            }
            user_pillars: {
                Row: {
                    id: string
                    user_id: string
                    film_id: number
                    rank: number
                    created_at: string
                }
                Insert: {
                    id?: string
                    user_id: string
                    film_id: number
                    rank: number
                    created_at?: string
                }
                Update: {
                    id?: string
                    user_id?: string
                    film_id?: number
                    rank?: number
                    created_at?: string
                }
            }
            user_film_interactions: {
                Row: {
                    id: string
                    user_id: string
                    film_id: number
                    interaction_type: 'seen' | 'liked' | 'ignored'
                    created_at: string
                    updated_at: string
                }
                Insert: {
                    id?: string
                    user_id: string
                    film_id: number
                    interaction_type: 'seen' | 'liked' | 'ignored'
                    created_at?: string
                    updated_at?: string
                }
                Update: {
                    id?: string
                    user_id?: string
                    film_id?: number
                    interaction_type?: 'seen' | 'liked' | 'ignored'
                    created_at?: string
                    updated_at?: string
                }
            }
            article_analytics: {
                Row: {
                    id: string
                    article_id: string
                    user_id: string | null
                    viewed_on: string
                    created_at: string
                }
                Insert: {
                    id?: string
                    article_id: string
                    user_id?: string | null
                    viewed_on?: string
                    created_at?: string
                }
                Update: {
                    id?: string
                    article_id?: string
                    user_id?: string | null
                    viewed_on?: string
                    created_at?: string
                }
            }
        }
        Views: {
            [_ in never]: never
        }
        Functions: {
            /** supabase/migrations/20261212000300_complete_onboarding_streaming_jsonb.sql */
            complete_onboarding: {
                Args: {
                    p_pillars: Json
                    p_interactions: Json
                    p_result: Json
                    /** Array di id dei servizi (jsonb) */
                    p_streaming: Json
                    p_birth_date: string | null
                    p_country: string | null
                    p_gender: string | null
                }
                Returns: undefined
            }
            reorder_pillars: {
                Args: { p_film_ids: number[] }
                Returns: undefined
            }
        }
        Enums: {
            [_ in never]: never
        }
        CompositeTypes: {
            [_ in never]: never
        }
    }
}
